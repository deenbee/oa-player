// CartridgeEngine.ts - Módulo Independiente de Audio
export type CartridgeId = 'retro-70s' | 'green-95' | 'silver-100' | 'ruby-red' | 'sky-blue' | 'obsidian-black';

interface CartridgeSettings {
  highPassFreq: number;    // Hz
  lowShelfFreq: number;    // Hz
  lowShelfGain: number;    // dB
  peakingFreq: number;     // Hz
  peakingGain: number;     // dB
  highShelfFreq: number;   // Hz
  highShelfGain: number;   // dB
  crosstalk: number;       // 0.0 a 1.0 (cantidad de mezcla L/R)
  gainOffset: number;      // Multiplicador lineal
  distortion: number;      // Cantidad de saturación (0 a 100)
}

export class CartridgeEngine {
  private ctx: AudioContext;
  private input: GainNode;
  private output: GainNode;
  private dryGain: GainNode;
  private wetGain: GainNode;
  private isBypassed: boolean = false;

  // Procesamiento
  private highPass: BiquadFilterNode;
  private lowShelf: BiquadFilterNode;
  private peaking: BiquadFilterNode;
  private highShelf: BiquadFilterNode;
  private gainComp: GainNode;
  private waveShaper: WaveShaperNode;

  // Crosstalk
  private splitter: ChannelSplitterNode;
  private merger: ChannelMergerNode;
  private gainLtoL: GainNode;
  private gainLtoR: GainNode;
  private gainRtoR: GainNode;
  private gainRtoL: GainNode;

  constructor(context: AudioContext) {
    this.ctx = context;
    this.input = this.ctx.createGain();
    this.output = this.ctx.createGain();
    this.dryGain = this.ctx.createGain();
    this.wetGain = this.ctx.createGain();

    // Configuración inicial de bypass (Vinyl activado por defecto)
    this.dryGain.gain.value = 0;
    this.wetGain.gain.value = 1;

    // Inicializar filtros de carácter
    this.highPass = this.ctx.createBiquadFilter();
    this.highPass.type = 'highpass';

    this.lowShelf = this.ctx.createBiquadFilter();
    this.lowShelf.type = 'lowshelf';

    this.peaking = this.ctx.createBiquadFilter();
    this.peaking.type = 'peaking';
    this.peaking.Q.value = 1.0;

    this.highShelf = this.ctx.createBiquadFilter();
    this.highShelf.type = 'highshelf';

    this.gainComp = this.ctx.createGain();

    this.waveShaper = this.ctx.createWaveShaper();
    this.waveShaper.oversample = '2x';

    // Inicializar nodos de crosstalk
    this.splitter = this.ctx.createChannelSplitter(2);
    this.merger = this.ctx.createChannelMerger(2);

    this.gainLtoL = this.ctx.createGain();
    this.gainLtoR = this.ctx.createGain();
    this.gainRtoR = this.ctx.createGain();
    this.gainRtoL = this.ctx.createGain();

    // Ruteo de señal principal (Dry / Wet)
    this.input.connect(this.dryGain);
    this.input.connect(this.wetGain);

    this.dryGain.connect(this.output);
    this.wetGain.connect(this.gainComp);

    // Cadena de efectos (Wet)
    this.gainComp.connect(this.waveShaper);
    this.waveShaper.connect(this.highPass);
    this.highPass.connect(this.lowShelf);
    this.lowShelf.connect(this.peaking);
    this.peaking.connect(this.highShelf);

    // Conectar a Crosstalk network
    this.highShelf.connect(this.splitter);

    this.splitter.connect(this.gainLtoL, 0); // Canal L
    this.splitter.connect(this.gainLtoR, 0); // Canal L -> cruza a R
    this.splitter.connect(this.gainRtoR, 1); // Canal R
    this.splitter.connect(this.gainRtoL, 1); // Canal R -> cruza a L

    this.gainLtoL.connect(this.merger, 0, 0); // Hacia L out
    this.gainRtoL.connect(this.merger, 0, 0); // Hacia L out
    this.gainRtoR.connect(this.merger, 0, 1); // Hacia R out
    this.gainLtoR.connect(this.merger, 0, 1); // Hacia R out

    this.merger.connect(this.output);

    // Estado inicial
    this.setProfile('green-95');
  }

  private makeDistortionCurve(amount: number): Float32Array {
    if (amount === 0) {
      // Curva lineal plana si no hay distorsión
      return new Float32Array([-1, 0, 1]);
    }

    const k = typeof amount === 'number' ? amount : 50;
    const n_samples = 44100;
    const curve = new Float32Array(n_samples);
    const deg = Math.PI / 180;

    for (let i = 0; i < n_samples; ++i) {
      const x = i * 2 / n_samples - 1;
      curve[i] = (3 + k) * x * 20 * deg / (Math.PI + k * Math.abs(x));
    }
    return curve;
  }

  // Activa o desactiva el procesamiento (útil para cuando el modo Vinyl no está activo)
  public setBypass(bypass: boolean) {
    if (this.isBypassed === bypass) return;
    this.isBypassed = bypass;

    const now = this.ctx.currentTime;
    const rampTime = 0.1;

    if (bypass) {
      // Audio original, sin efectos
      this.dryGain.gain.setTargetAtTime(1, now, rampTime / 3);
      this.wetGain.gain.setTargetAtTime(0, now, rampTime / 3);
      console.log(`[CartridgeEngine] Modo Vinyl desactivado (Bypass)`);
    } else {
      // Procesamiento Vinyl activo
      this.dryGain.gain.setTargetAtTime(0, now, rampTime / 3);
      this.wetGain.gain.setTargetAtTime(1, now, rampTime / 3);
      console.log(`[CartridgeEngine] Modo Vinyl activado (Procesando)`);
    }
  }

  // Método que llamará la UI o el Player
  public setProfile(id: CartridgeId) {
    const settings = this.getSettingsById(id);
    const now = this.ctx.currentTime;
    const rampTime = 0.1; // 100ms para evitar pops

    // Compensación de ganancia
    this.gainComp.gain.setTargetAtTime(settings.gainOffset, now, rampTime / 3);

    // Filtros
    this.highPass.frequency.setTargetAtTime(settings.highPassFreq, now, rampTime / 3);

    this.lowShelf.frequency.setTargetAtTime(settings.lowShelfFreq, now, rampTime / 3);
    this.lowShelf.gain.setTargetAtTime(settings.lowShelfGain, now, rampTime / 3);

    this.peaking.frequency.setTargetAtTime(settings.peakingFreq, now, rampTime / 3);
    this.peaking.gain.setTargetAtTime(settings.peakingGain, now, rampTime / 3);

    this.highShelf.frequency.setTargetAtTime(settings.highShelfFreq, now, rampTime / 3);
    this.highShelf.gain.setTargetAtTime(settings.highShelfGain, now, rampTime / 3);

    // Crosstalk
    const directGain = 1 - settings.crosstalk;
    const crossGain = settings.crosstalk;

    this.gainLtoL.gain.setTargetAtTime(directGain, now, rampTime / 3);
    this.gainRtoR.gain.setTargetAtTime(directGain, now, rampTime / 3);
    this.gainLtoR.gain.setTargetAtTime(crossGain, now, rampTime / 3);
    this.gainRtoL.gain.setTargetAtTime(crossGain, now, rampTime / 3);

    // Distorsión (WaveShaper no soporta automatización de la curva en el tiempo directamente)
    this.waveShaper.curve = this.makeDistortionCurve(settings.distortion) as any;

    console.log(`[CartridgeEngine] Cápsula activa: ${id}`);
  }

  private dbToLinear(db: number): number {
    return Math.pow(10, db / 20);
  }

  private getSettingsById(id: CartridgeId): CartridgeSettings {
    const profiles: Record<CartridgeId, CartridgeSettings> = {
      'retro-70s': {
        highPassFreq: 80,
        lowShelfFreq: 100, lowShelfGain: -1,
        peakingFreq: 3500, peakingGain: 0.5,
        highShelfFreq: 20500, highShelfGain: 0.5,
        crosstalk: 0.30,
        gainOffset: this.dbToLinear(0),
        distortion: 0
      },
      'green-95': {
        highPassFreq: 20,
        lowShelfFreq: 100, lowShelfGain: 0,
        peakingFreq: 5000, peakingGain: 0.5,
        highShelfFreq: 15000, highShelfGain: -2,
        crosstalk: 0.15,
        gainOffset: this.dbToLinear(0),
        distortion: 0
      },
      'silver-100': {
        highPassFreq: 20,
        lowShelfFreq: 100, lowShelfGain: -0.5,
        peakingFreq: 10000, peakingGain: 2.5,
        highShelfFreq: 12000, highShelfGain: 1,
        crosstalk: 0.10,
        gainOffset: this.dbToLinear(-1),
        distortion: 0
      },
      'ruby-red': {
        highPassFreq: 20,
        lowShelfFreq: 100, lowShelfGain: 2.5,
        peakingFreq: 8000, peakingGain: 1,
        highShelfFreq: 12000, highShelfGain: 0,
        crosstalk: 0.12,
        gainOffset: this.dbToLinear(-0.5),
        distortion: 0
      },
      'sky-blue': {
        highPassFreq: 20,
        lowShelfFreq: 100, lowShelfGain: 0,
        peakingFreq: 10000, peakingGain: 0,
        highShelfFreq: 15000, highShelfGain: 0.5,
        crosstalk: 0.08,
        gainOffset: this.dbToLinear(0),
        distortion: 0
      },
      'obsidian-black': {
        highPassFreq: 10,
        lowShelfFreq: 100, lowShelfGain: 0,
        peakingFreq: 10000, peakingGain: 0,
        highShelfFreq: 20000, highShelfGain: 0,
        crosstalk: 0.02,
        gainOffset: this.dbToLinear(-0.5),
        distortion: 0
      }
    };
    return profiles[id] || profiles['green-95'];
  }

  public connect(destination: AudioNode): void {
    this.output.connect(destination);
  }

  public disconnect(): void {
    this.output.disconnect();
  }

  public getInputNode(): AudioNode {
    return this.input;
  }
}
