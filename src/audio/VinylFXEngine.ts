/** Frecuencia de corte de los clicks, en Hz. */
const CLICKS_CUTOFF = 3000;

export class VinylFXEngine {
  private ctx: AudioContext;
  private outputNode: GainNode;

  // Nodos de volumen para tus 3 barras
  public noiseGain: GainNode;
  public crackleGain: GainNode;
  public clicksGain: GainNode;
  private clicksFilter: BiquadFilterNode;

  // Fuentes y buffers
  private noiseBuffer: AudioBuffer | null = null;
  private noiseSource: AudioBufferSourceNode | null = null;
  private crackleBuffer: AudioBuffer | null = null;
  private currentCrackleSource: AudioBufferSourceNode | null = null;
  private clicksNode: AudioWorkletNode | null = null;

  // Estado del bucle de crackle
  private nextCrackleTime: number = 0;
  private isPlaying: boolean = false;
  private isInitialized: boolean = false;
  private crackleTimeoutId: number | null = null;

  constructor(audioContext: AudioContext, destination: AudioNode) {
    this.ctx = audioContext;

    // Nodo maestro de estos efectos (para no saturar)
    this.outputNode = this.ctx.createGain();
    this.outputNode.connect(destination);

    // 1. Canal de Noise
    this.noiseGain = this.ctx.createGain();
    this.noiseGain.gain.value = 0; // Empieza en silencio
    this.noiseGain.connect(this.outputNode);

    // 2. Canal de Crackle
    this.crackleGain = this.ctx.createGain();
    this.crackleGain.gain.value = 0;
    this.crackleGain.connect(this.outputNode);

    // 3. Canal de Clicks Digitales
    this.clicksGain = this.ctx.createGain();
    this.clicksGain.gain.value = 0;
    this.clicksGain.connect(this.outputNode);
    // Quita el filo agudo de los clicks sin tocar la música.
    this.clicksFilter = this.ctx.createBiquadFilter();
    this.clicksFilter.type = 'lowpass';
    this.clicksFilter.frequency.value = CLICKS_CUTOFF;
    this.clicksFilter.Q.value = -3; // en dB: corte suave, sin realce
    this.clicksFilter.connect(this.clicksGain);
  }

  public getContext(): AudioContext {
    return this.ctx;
  }

  public connectDestination(destination: AudioNode) {
    try {
      this.outputNode.disconnect();
    } catch (e) { }
    this.outputNode.connect(destination);
  }

  // --- INICIALIZACIÓN ---
  public async init(noiseUrl: string, crackleUrl: string, workletPath: string) {
    if (this.isInitialized) return;

    // Cargamos los dos ficheros WAV
    const [noiseRes, crackleRes] = await Promise.all([
      fetch(noiseUrl), fetch(crackleUrl)
    ]);
    const noiseArray = await noiseRes.arrayBuffer();
    const crackleArray = await crackleRes.arrayBuffer();

    this.noiseBuffer = await this.ctx.decodeAudioData(noiseArray);
    this.crackleBuffer = await this.ctx.decodeAudioData(crackleArray);

    // Cargamos y configuramos el Worklet de Clicks
    try {
      await this.ctx.audioWorklet.addModule(workletPath);
      // Si el motor de audio se rehízo mientras cargaba, ya hay otro efecto en marcha.
      if (this.ctx.state === 'closed') return;
      this.clicksNode = new AudioWorkletNode(this.ctx, 'vinyl-clicks-processor', {
        numberOfInputs: 0,
        numberOfOutputs: 1,
        outputChannelCount: [2],
        channelCount: 2,
        channelCountMode: 'explicit',
        channelInterpretation: 'speakers',
      });
      this.clicksNode.connect(this.clicksFilter);
    } catch (e) {
      console.error("[VinylFXEngine] Error loading AudioWorklet:", e);
    }

    this.isInitialized = true;

    if (this.isPlaying) {
      this.isPlaying = false;
      this.start();
    }
  }

  // --- REPRODUCCIÓN ---
  public start() {
    if (this.isPlaying) return;
    this.isPlaying = true;

    // 1. Enviamos el parámetro al Worklet para decirle que la música arrancó
    if (this.clicksNode) {
      try {
        const activeParam = this.clicksNode.parameters.get('isClickActive');
        if (activeParam) {
          activeParam.setValueAtTime(1, this.ctx.currentTime); // 1 = Activo
        }
      } catch (e) {}
    }

    // Arrancamos el loop del ruido base
    if (this.noiseBuffer) {
      try {
        this.noiseSource?.stop();
        this.noiseSource?.disconnect();
      } catch (e) {}
      
      this.noiseSource = this.ctx.createBufferSource();
      this.noiseSource.buffer = this.noiseBuffer;
      this.noiseSource.loop = true;
      this.noiseSource.connect(this.noiseGain);
      this.noiseSource.start();
    }

    // Arrancamos el algoritmo de Crackle troceado
    this.nextCrackleTime = this.ctx.currentTime;
    this.scheduleNextCrackleSegment();
  }

  private scheduleNextCrackleSegment() {
    if (!this.isPlaying || !this.crackleBuffer) return;

    const segmentLength = 3.5; // Trozos de 3.5 segundos
    const fadeDuration = 0.4;  // Subimos a 0.4s para un fundido suave y real
    const maxOffset = this.crackleBuffer.duration - segmentLength;
    const randomOffset = Math.random() * maxOffset;

    const source = this.ctx.createBufferSource();
    source.buffer = this.crackleBuffer;

    // Creamos el nodo de ganancia para la envolvente del trozo actual
    const envelope = this.ctx.createGain();
    
    // Usamos rampa LINEAL. Empezamos en 0 absoluto.
    envelope.gain.setValueAtTime(0, this.nextCrackleTime);
    envelope.gain.linearRampToValueAtTime(1, this.nextCrackleTime + fadeDuration);
    
    // Sostiene el volumen en 1 hasta que empieza el fade-out
    envelope.gain.setValueAtTime(1, this.nextCrackleTime + segmentLength - fadeDuration);
    envelope.gain.linearRampToValueAtTime(0, this.nextCrackleTime + segmentLength);

    source.connect(envelope);
    envelope.connect(this.crackleGain);

    try {
      source.start(this.nextCrackleTime, randomOffset, segmentLength);
    } catch (e) {
      console.warn("[VinylFXEngine] Failed to start crackle segment source:", e);
    }

    this.currentCrackleSource = source;

    // CRUCIAL: El siguiente trozo debe arrancar justo donde empieza el fade-out del actual
    this.nextCrackleTime += (segmentLength - fadeDuration);

    // Programar el siguiente trozo con setTimeout de forma segura
    const lookAhead = (this.nextCrackleTime - this.ctx.currentTime) * 1000 - 200;
    this.crackleTimeoutId = window.setTimeout(() => this.scheduleNextCrackleSegment(), Math.max(0, lookAhead));
  }

  
  public stop() {
    if (!this.isPlaying) return;
    this.isPlaying = false;

    if (this.crackleTimeoutId !== null) {
      clearTimeout(this.crackleTimeoutId);
      this.crackleTimeoutId = null;
    }
    
    // 2. Enviamos el parámetro al Worklet para decirle que la música se detuvo
    if (this.clicksNode) {
      try {
        const activeParam = this.clicksNode.parameters.get('isClickActive');
        if (activeParam) {
          activeParam.setValueAtTime(0, this.ctx.currentTime); // 0 = Inactivo/Silencio
        }
      } catch (e) {}
    }

    try {
      this.noiseSource?.stop();
      this.noiseSource?.disconnect();
    } catch (e) {}
    this.noiseSource = null;

    try {
      this.currentCrackleSource?.stop();
      this.currentCrackleSource?.disconnect();
    } catch (e) {}
    this.currentCrackleSource = null;
  }

  // --- CONTROLES PARA TUS BARRAS HORIZONTALES (0.0 a 1.0) ---
  public setNoiseVolume(vol: number) {
    if (!this.noiseGain) return;
    const clampedVol = Math.max(0, Math.min(1, vol));
    this.noiseGain.gain.linearRampToValueAtTime(clampedVol, this.ctx.currentTime + 0.1);
  }

  public setCrackleVolume(vol: number) {
    if (!this.crackleGain) return;
    const clampedVol = Math.max(0, Math.min(1, vol));
    this.crackleGain.gain.linearRampToValueAtTime(clampedVol, this.ctx.currentTime + 0.1);
  }

  public setClicksVolume(vol: number) {
    if (!this.clicksGain) return;
    const clampedVol = Math.max(0, Math.min(1, vol));
    this.clicksGain.gain.linearRampToValueAtTime(clampedVol, this.ctx.currentTime + 0.1);
  }

  // --- CAMBIO DINÁMICO DEL TIPO DE CRACKLE (MM / MC / DJ) ---
  public async setCrackleType(url: string) {
    if (this.crackleTimeoutId !== null) {
      clearTimeout(this.crackleTimeoutId);
      this.crackleTimeoutId = null;
    }
    try {
      this.currentCrackleSource?.stop();
      this.currentCrackleSource?.disconnect();
    } catch (e) {}
    try {
      const res = await fetch(url);
      const array = await res.arrayBuffer();
      this.crackleBuffer = await this.ctx.decodeAudioData(array);
    } catch (e) {
      console.error("[VinylFXEngine] Error loading crackle WAV:", e);
      return;
    }
    if (this.isPlaying) {
      this.nextCrackleTime = this.ctx.currentTime;
      this.scheduleNextCrackleSegment();
    }
  }

  // --- CONTROL DE PITCH PARA LOS CLICKS ---
  // Valor recomendado por defecto: 60. 
  // Podés usar un valor más alto como 120 para que suene más grave/gordo (Pop).
  public setClicksPitch(pitchValue: number) {
    if (this.clicksNode) {
      try {
        const pitchParam = this.clicksNode.parameters.get('clickPitch');
        if (pitchParam) {
          pitchParam.setValueAtTime(pitchValue, this.ctx.currentTime);
        }
      } catch (e) {
        console.warn("[VinylFXEngine] Could not set pitch param:", e);
      }
    }
  }
}
