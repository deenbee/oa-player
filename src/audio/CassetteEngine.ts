// CassetteEngine.ts - Módulo Independiente de Audio para emulación de casetes
export type CassetteId = 'type1' | 'type2' | 'type4' | 'worn';

export interface CassetteTape {
  name: string;
  hissLevel: number;      // Nivel de ruido de fondo
  saturation: number;     // Distorsión no lineal
  frequencyResponse: {
    lowShelfFreq: number;
    lowShelfGain: number;
    highShelfFreq: number;
    highShelfGain: number;
    highCutFreq: number;
  };
  wowFlutter: number;     // Inestabilidad
  preGain: number;        // Volumen de entrada a la cinta
  postGain: number;       // Volumen de compensación de salida
}

export class CassetteEngine {
  // --- CONSTANTES DE AJUSTE RÁPIDO ---
  private readonly MASTER_TAPE_DRIVE = 0.5;    // Reducida la entrada (50% menos distorsión)
  private readonly MASTER_TAPE_VOLUME = 1.15;  // Aumentada la salida (+15% de volumen)
  // ----------------------------------

  private ctx: AudioContext;
  private input: GainNode;
  private output: GainNode;
  private trueBypassGain: GainNode;
  private wetChainGain: GainNode;
  private isBypassed: boolean = true;

  // Procesamiento
  private driveGain: GainNode;
  private waveShaper: WaveShaperNode;
  private lowShelf: BiquadFilterNode;
  private highShelf: BiquadFilterNode;
  private lowPass: BiquadFilterNode;
  private compressor: DynamicsCompressorNode;
  private postGainNode: GainNode;

  // Wow & Flutter
  private wowDelay: DelayNode;
  private wowOsc: OscillatorNode;
  private wowGain: GainNode;

  // Ruido de fondo (Hiss)
  private hissBufferNode: AudioBufferSourceNode | null = null;
  private hissGain: GainNode;
  private currentHissLevel: number = 0;
  private hissReductionFactor: number = 0;
  private isPlaying: boolean = false;

  constructor(context: AudioContext) {
    this.ctx = context;
    this.input = this.ctx.createGain();
    this.output = this.ctx.createGain();

    // Ruteo de estado
    this.trueBypassGain = this.ctx.createGain();
    this.wetChainGain = this.ctx.createGain();

    // Inicialización por defecto en Bypass (limpio)
    this.trueBypassGain.gain.value = 1;
    this.wetChainGain.gain.value = 0;

    // Nodos de efecto
    this.driveGain = this.ctx.createGain();
    this.waveShaper = this.ctx.createWaveShaper();
    this.waveShaper.oversample = '2x';

    this.lowShelf = this.ctx.createBiquadFilter();
    this.lowShelf.type = 'lowshelf';

    this.highShelf = this.ctx.createBiquadFilter();
    this.highShelf.type = 'highshelf';

    this.lowPass = this.ctx.createBiquadFilter();
    this.lowPass.type = 'lowpass';

    this.compressor = this.ctx.createDynamicsCompressor();
    this.compressor.threshold.value = -12;
    this.compressor.ratio.value = 2;
    this.compressor.attack.value = 0.05;
    this.compressor.release.value = 0.2;

    this.postGainNode = this.ctx.createGain();

    // Wow & Flutter
    this.wowDelay = this.ctx.createDelay(1.0);
    this.wowDelay.delayTime.value = 0.005; // 5ms base

    this.wowOsc = this.ctx.createOscillator();
    this.wowOsc.type = 'sine';
    this.wowOsc.frequency.value = 1.2; // Frecuencia de inestabilidad de casete (más rápida que vinilo)

    this.wowGain = this.ctx.createGain();
    this.wowGain.gain.value = 0;

    this.wowOsc.connect(this.wowGain);
    this.wowGain.connect(this.wowDelay.delayTime);
    this.wowOsc.start();

    // Hiss (Ruido de cinta)
    this.hissGain = this.ctx.createGain();
    this.hissGain.gain.value = 0;
    this.createHissBuffer();

    // Conexiones: Input -> Bypass/Wet
    this.input.connect(this.trueBypassGain);
    this.trueBypassGain.connect(this.output);

    this.input.connect(this.wetChainGain);

    // Cadena de Cassette: Input -> Drive -> Shaper -> EQs -> Compressor -> Wow -> Output
    this.wetChainGain.connect(this.driveGain);
    this.driveGain.connect(this.waveShaper);
    this.waveShaper.connect(this.lowShelf);
    this.lowShelf.connect(this.highShelf);
    this.highShelf.connect(this.lowPass);
    this.lowPass.connect(this.compressor);
    this.compressor.connect(this.wowDelay);
    this.wowDelay.connect(this.postGainNode);
    this.postGainNode.connect(this.output);

    // El ruido de cinta se mezcla directo a la salida
    this.hissGain.connect(this.output);

    // Estado inicial
    this.setProfile('type1');
  }

  public getInputNode(): AudioNode {
    return this.input;
  }

  public connect(destination: AudioNode) {
    this.output.connect(destination);
  }

  public disconnect() {
    try { this.wowOsc.stop(); } catch (_) { }
    try { this.wowOsc.disconnect(); } catch (_) { }
    try { this.wowGain.disconnect(); } catch (_) { }
    if (this.hissBufferNode) {
      try { this.hissBufferNode.stop(); } catch (_) { }
      try { this.hissBufferNode.disconnect(); } catch (_) { }
      this.hissBufferNode = null;
    }
    try { this.input.disconnect(); } catch (_) { }
    try { this.trueBypassGain.disconnect(); } catch (_) { }
    try { this.wetChainGain.disconnect(); } catch (_) { }
    try { this.driveGain.disconnect(); } catch (_) { }
    try { this.waveShaper.disconnect(); } catch (_) { }
    try { this.lowShelf.disconnect(); } catch (_) { }
    try { this.highShelf.disconnect(); } catch (_) { }
    try { this.lowPass.disconnect(); } catch (_) { }
    try { this.compressor.disconnect(); } catch (_) { }
    try { this.wowDelay.disconnect(); } catch (_) { }
    try { this.postGainNode.disconnect(); } catch (_) { }
    try { this.hissGain.disconnect(); } catch (_) { }
    try { this.output.disconnect(); } catch (_) { }
  }

  private createHissBuffer() {
    const bufferSize = this.ctx.sampleRate * 2; // 2 segundos de ruido
    const buffer = this.ctx.createBuffer(1, bufferSize, this.ctx.sampleRate);
    const output = buffer.getChannelData(0);
    let lastOut = 0;
    for (let i = 0; i < bufferSize; i++) {
      const white = Math.random() * 2 - 1;
      // Filtro pasa-bajos simple para generar un ruido más marrón/rosa ("tape hiss")
      output[i] = (lastOut + (0.05 * white)) / 1.05;
      lastOut = output[i];
      output[i] *= 3.0; // Compensación de ganancia
    }

    this.hissBufferNode = this.ctx.createBufferSource();
    this.hissBufferNode.buffer = buffer;
    this.hissBufferNode.loop = true;
    this.hissBufferNode.connect(this.hissGain);
    this.hissBufferNode.start();
  }

  private makeTapeSaturationCurve(amount: number): Float32Array {
    const n_samples = 44100;
    const curve = new Float32Array(n_samples);
    // Un amount de 1.0 es suave, 4.0 es agresivo
    const drive = 1 + (amount * 0.5);

    for (let i = 0; i < n_samples; ++i) {
      const x = (i * 2) / n_samples - 1;
      // Clipping asimétrico musical sin romper el volumen a niveles bajos
      if (x < 0) {
        curve[i] = Math.tanh(x * (drive * 0.8)); // Lado negativo más suave
      } else {
        curve[i] = Math.tanh(x * drive); // Lado positivo más saturado
      }
    }
    return curve;
  }

  private getSettingsById(id: CassetteId): CassetteTape {
    switch (id) {
      case 'type1':
        return {
          name: 'Type I (Ferric)',
          hissLevel: 0.004,
          saturation: 0.8,
          frequencyResponse: { lowShelfFreq: 100, lowShelfGain: 1.0, highShelfFreq: 12000, highShelfGain: -3.0, highCutFreq: 14000 },
          wowFlutter: 0.001,
          preGain: 1.0, postGain: 1.0
        };
      case 'type2':
        return {
          name: 'Type II (Chrome)',
          hissLevel: 0.0015,
          saturation: 0.6,
          frequencyResponse: { lowShelfFreq: 100, lowShelfGain: 0.0, highShelfFreq: 15000, highShelfGain: 1.0, highCutFreq: 18000 },
          wowFlutter: 0.0005,
          preGain: 1.0, postGain: 1.0
        };
      case 'type4':
        return {
          name: 'Type IV (Metal)',
          hissLevel: 0.0007,
          saturation: 0.3,
          frequencyResponse: { lowShelfFreq: 80, lowShelfGain: 2.0, highShelfFreq: 16000, highShelfGain: 2.0, highCutFreq: 22000 },
          wowFlutter: 0.0002,
          preGain: 1.0, postGain: 1.0
        };
      case 'worn':
        return {
          name: 'Gastada',
          hissLevel: 0.0075,
          saturation: 2.0,
          frequencyResponse: { lowShelfFreq: 200, lowShelfGain: -2.0, highShelfFreq: 5000, highShelfGain: -6.0, highCutFreq: 8000 },
          wowFlutter: 0.003,
          preGain: 1.0, postGain: 1.0
        };
      default:
        return this.getSettingsById('type1');
    }
  }

  public setProfile(id: CassetteId) {
    const s = this.getSettingsById(id);
    const now = this.ctx.currentTime;
    const rampTime = 0.1;

    this.currentHissLevel = s.hissLevel;

    // Actualizar Drive, Shaper y PostGain con controles Maestros
    this.driveGain.gain.setTargetAtTime(s.preGain * this.MASTER_TAPE_DRIVE, now, rampTime);
    this.postGainNode.gain.setTargetAtTime(s.postGain * this.MASTER_TAPE_VOLUME, now, rampTime);
    this.waveShaper.curve = this.makeTapeSaturationCurve(s.saturation) as any;

    // Actualizar EQ
    this.lowShelf.frequency.setTargetAtTime(s.frequencyResponse.lowShelfFreq, now, rampTime);
    this.lowShelf.gain.setTargetAtTime(s.frequencyResponse.lowShelfGain, now, rampTime);

    this.highShelf.frequency.setTargetAtTime(s.frequencyResponse.highShelfFreq, now, rampTime);
    this.highShelf.gain.setTargetAtTime(s.frequencyResponse.highShelfGain, now, rampTime);

    this.lowPass.frequency.setTargetAtTime(s.frequencyResponse.highCutFreq, now, rampTime);

    // Actualizar Wow & Flutter
    this.wowGain.gain.setTargetAtTime(s.wowFlutter, now, rampTime);
    if (id === 'worn') {
      this.wowOsc.frequency.setTargetAtTime(0.8, now, rampTime); // Inestabilidad más lenta y errática
    } else {
      this.wowOsc.frequency.setTargetAtTime(1.2, now, rampTime); // Inestabilidad estándar
    }

    // Actualizar Hiss
    this.updateHiss();
  }

  private updateHiss() {
    const now = this.ctx.currentTime;
    const rampTime = 0.1;
    const targetGain = (this.isPlaying && !this.isBypassed)
      ? this.currentHissLevel * (1 - this.hissReductionFactor)
      : 0;
    this.hissGain.gain.setTargetAtTime(targetGain, now, rampTime);
  }

  public setIsPlaying(playing: boolean) {
    this.isPlaying = playing;
    this.updateHiss();
  }

  public setHissReduction(factor: number) {
    this.hissReductionFactor = factor;
    this.updateHiss();
  }


  public setBypass(bypass: boolean) {
    if (this.isBypassed === bypass) return;
    this.isBypassed = bypass;

    if (bypass) {
      this.trueBypassGain.gain.value = 1;
      this.wetChainGain.gain.value = 0;
    } else {
      this.trueBypassGain.gain.value = 0;
      this.wetChainGain.gain.value = 1;
    }
    this.updateHiss();
  }
}
