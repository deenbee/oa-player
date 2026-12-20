export class HighsExciter {
  private ctx: AudioContext;
  private input: GainNode;
  private output: GainNode;

  private dryGain: GainNode;
  private wetGain: GainNode;

  // Filtro base para remover graves/medios y filtro shelf para crear la rampa suave
  private baseHighPass: BiquadFilterNode;
  private slopeShelf: BiquadFilterNode;
  private distortionNode: WaveShaperNode;
  private lpf: BiquadFilterNode;

  private splitter: ChannelSplitterNode;
  private merger: ChannelMergerNode;

  private bypass = true;
  private effectStrengthDb = -18.5;
  private noEffectBelow = 6934;
  private fullEffectAbove = 16300;
  private lpfCutoff = 22100;
  private lpfBypassed = false;
  private swapChannels = false;
  private invertPhase = false;

  constructor(ctx: AudioContext) {
    this.ctx = ctx;
    this.input = ctx.createGain();
    this.output = ctx.createGain();

    this.dryGain = ctx.createGain();
    this.dryGain.gain.value = 1.0;

    this.wetGain = ctx.createGain();
    this.wetGain.gain.value = 0.0;

    this.lpf = ctx.createBiquadFilter();
    this.lpf.type = 'lowpass';
    this.lpf.Q.value = 0.5;

    // 1. Filtro base de corte: Evita de raíz que entren frecuencias medias/graves a la distorsión
    this.baseHighPass = ctx.createBiquadFilter();
    this.baseHighPass.type = 'highpass';
    this.baseHighPass.Q.value = 0.5; // Curva suave (Butterworth)

    // 2. Filtro de transición (Slope): Modela la rampa entre 'noEffectBelow' y 'fullEffectAbove'
    this.slopeShelf = ctx.createBiquadFilter();
    this.slopeShelf.type = 'highshelf';

    // Nodo de distorsión (Saturación blanda simétrica)
    this.distortionNode = ctx.createWaveShaper();
    this.distortionNode.curve = this.makeDistortionCurve(2.5) as any; // Bajé levemente el drive para mayor fidelidad
    this.distortionNode.oversample = '4x';

    this.splitter = ctx.createChannelSplitter(2);
    this.merger = ctx.createChannelMerger(2);

    // --- Ruteo del Gráfico de Audio ---
    // Camino Dry
    this.input.connect(this.dryGain);
    this.dryGain.connect(this.output);

    // Camino Wet Dinámico (Pre-Distorsión)
    this.input.connect(this.baseHighPass);
    this.baseHighPass.connect(this.wetGain);
    this.wetGain.connect(this.slopeShelf);
    this.slopeShelf.connect(this.distortionNode);
    this.distortionNode.connect(this.splitter);

    this.updateSwapRouting();

    // Configuración inicial del ruteo LPF (estado por defecto: desconectado)
    this.lpfBypassed = true;
    this.merger.connect(this.output);

    // Inicializar filtros con los valores por defecto
    this.updateFrequencies();
    this.updateWetGain();
    this.updateLpf(); // Esto ajustará el ruteo si no está en bypass
  }

  public getInputNode(): AudioNode {
    return this.input;
  }

  public connect(destination: AudioNode) {
    this.output.connect(destination);
  }

  public disconnect() {
    this.input.disconnect();
    this.dryGain.disconnect();
    this.baseHighPass.disconnect();
    this.slopeShelf.disconnect();
    this.distortionNode.disconnect();
    this.splitter.disconnect();
    this.merger.disconnect();
    this.wetGain.disconnect();
    this.lpf.disconnect();
    this.output.disconnect();
  }

  public setBypass(enabled: boolean) {
    this.bypass = enabled;
    this.updateWetGain();
  }

  public setEffectStrength(db: number) {
    // Rango optimizado para reproductor de música: -190dB a +4dB max
    this.effectStrengthDb = Math.max(-96.0, Math.min(4.0, db));
    this.updateWetGain();
  }

  public setFrequencies(noEffectBelow: number, fullEffectAbove: number) {
    this.noEffectBelow = Math.max(2000, Math.min(20000, noEffectBelow));
    this.fullEffectAbove = Math.max(2000, Math.min(20000, fullEffectAbove));
    this.updateFrequencies();
  }

  public setLpfCutoff(freq: number) {
    this.lpfCutoff = Math.max(12000, Math.min(22100, freq));
    this.updateLpf();
  }

  private updateLpf() {
    const shouldBypass = this.lpfCutoff > 22000;

    if (shouldBypass !== this.lpfBypassed) {
      this.lpfBypassed = shouldBypass;

      this.merger.disconnect();
      this.lpf.disconnect();

      if (this.lpfBypassed) {
        this.merger.connect(this.output);
      } else {
        this.merger.connect(this.lpf);
        this.lpf.connect(this.output);
      }
    }

    if (!this.lpfBypassed) {
      this.lpf.frequency.setTargetAtTime(this.lpfCutoff, this.ctx.currentTime, 0.012);
    }
  }

  private updateFrequencies() {
    const t = this.ctx.currentTime;

    // El filtro base corta siempre en el punto más bajo permitido para proteger los medios
    const lowestFreq = Math.min(this.noEffectBelow, this.fullEffectAbove);
    this.baseHighPass.frequency.setTargetAtTime(lowestFreq, t, 0.012);

    // Lógica de Rampa Estilo Stereo Tool:
    // Calculamos la distancia tonal entre los dos sliders. 
    // Si están cruzados, invertimos la ganancia del shelf para simular la caída o subida de la pendiente.
    const freqDifference = this.fullEffectAbove - this.noEffectBelow;
    const centerFreq = (this.fullEffectAbove + this.noEffectBelow) / 2;

    this.slopeShelf.frequency.setTargetAtTime(centerFreq, t, 0.012);

    // Mapeamos la distancia a decibelios de realce/atenuación pre-distorsión
    // Esto recrea el "slope" suave de transición sin bloquear los sliders entre sí
    const shelfGain = Math.max(-18, Math.min(18, freqDifference / 500));
    this.slopeShelf.gain.setTargetAtTime(shelfGain, t, 0.012);
  }

  public setSwapChannels(enabled: boolean) {
    if (this.swapChannels !== enabled) {
      this.swapChannels = enabled;
      this.updateSwapRouting();
    }
  }

  public setInvertPhase(enabled: boolean) {
    if (this.invertPhase !== enabled) {
      this.invertPhase = enabled;
      this.updateWetGain();
    }
  }

  private updateWetGain() {
    const t = this.ctx.currentTime;
    if (this.bypass || this.effectStrengthDb <= -190.0) {
      this.wetGain.gain.setTargetAtTime(0, t, 0.012);
    } else {
      const linearGain = Math.pow(10, this.effectStrengthDb / 20);
      const targetGain = (this.invertPhase ? -1 : 1) * linearGain;
      this.wetGain.gain.setTargetAtTime(targetGain, t, 0.012);
    }
  }

  private updateSwapRouting() {
    this.splitter.disconnect();
    if (this.swapChannels) {
      this.splitter.connect(this.merger, 0, 1);
      this.splitter.connect(this.merger, 1, 0);
    } else {
      this.splitter.connect(this.merger, 0, 0);
      this.splitter.connect(this.merger, 1, 1);
    }
  }

  private makeDistortionCurve(amount: number): Float32Array {
    const k = amount;
    const n_samples = 44100;
    const curve = new Float32Array(n_samples);
    for (let i = 0; i < n_samples; ++i) {
      const x = (i * 2) / n_samples - 1;
      const den = 1 + k * Math.abs(x);
      curve[i] = (x * (1 + k)) / den;
    }
    return curve;
  }
}