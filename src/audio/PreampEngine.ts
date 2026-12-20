export type PreampId = 'digital' | 'transA' | 'transB' | 'transC' | 'valvA' | 'valvB';

interface PreampSettings {
  riaaEnabled: boolean;
  shaperCurve: Float32Array | null;
  filter1Type: BiquadFilterType;
  filter1Freq: number;
  filter1Gain: number;
  filter2Type: BiquadFilterType;
  filter2Freq: number;
  filter2Gain: number;
  filter3Type: BiquadFilterType;
  filter3Freq: number;
  filter3Gain: number;
  compThreshold: number;
  compRatio: number;
  compKnee: number;
  compAttack: number;
  compRelease: number;
  preGain: number;
  postGain: number;
}

export class PreampEngine {
  // --- CONSTANTES DE AJUSTE RÁPIDO ---
  private readonly MASTER_PRE_DRIVE = 0.5;     // Multiplicador de entrada (Saturación). 1.0 = Ganancia original
  private readonly MASTER_POST_VOLUME = 0.9;   // Multiplicador de salida. 1.0 = Mismo volumen que modo Clean
  private readonly MASTER_AIR_GAIN = 0.1;   // Brillo/Aire final en dB. Súbelo para recuperar agudos.
  private readonly MASTER_AIR_FREQ = 15000;  // Frecuencia donde empieza el brillo (en Hz).
  // ----------------------------------

  private ctx: AudioContext;
  private input: GainNode;
  private output: GainNode;
  private trueBypassGain: GainNode;
  private wetChainGain: GainNode;
  private isBypassed: boolean = false;
  private currentSpeed: '33' | '45' = '33';

  // --- CONFIGURACIÓN DE WOW Y FLUTTER (RANGOS MÁXIMOS MODIFICABLES) ---
  public static readonly MAX_WOW_DEPTH = 0.005;       // 5ms (wow depth a 100%)
  public static readonly MAX_FLUTTER_DEPTH = 0.0016;  // 1.6ms (flutter depth a 100%)
  public static readonly WOW_RATE_MIN = 0.08;
  public static readonly WOW_RATE_MAX = 1.0;
  public static readonly WOW_RATE_STEP = 0.001;
  public static readonly WOW_DEPTH_MIN = 0;
  public static readonly WOW_DEPTH_MAX = 100;
  public static readonly WOW_DEPTH_STEP = 0.1;
  public static readonly FLUTTER_RATE_MIN = 1.0;
  public static readonly FLUTTER_RATE_MAX = 3.0;
  public static readonly FLUTTER_RATE_STEP = 0.01;
  public static readonly FLUTTER_DEPTH_MIN = 0;
  public static readonly FLUTTER_DEPTH_MAX = 100;
  public static readonly FLUTTER_DEPTH_STEP = 0.1;
  // -------------------------------------------------------------------

  // Wow & Flutter
  private wowDelay: DelayNode;
  private wowOsc: OscillatorNode;
  private wowGain: GainNode;
  private flutterOsc: OscillatorNode;
  private flutterGain: GainNode;

  // RIAA Filter
  private riaaHighPass: BiquadFilterNode;
  private riaaLowShelf: BiquadFilterNode;
  private riaaHighShelf: BiquadFilterNode;

  // Coloration
  private preampGainIn: GainNode;
  private waveShaper: WaveShaperNode;
  private colorFilter1: BiquadFilterNode;
  private colorFilter2: BiquadFilterNode;
  private colorFilter3: BiquadFilterNode;
  private compressor: DynamicsCompressorNode;
  private preampGainOut: GainNode;
  private masterAirFilter: BiquadFilterNode; // Filtro de brillo global

  constructor(context: AudioContext) {
    this.ctx = context;
    this.input = this.ctx.createGain();
    this.output = this.ctx.createGain();
    this.trueBypassGain = this.ctx.createGain();
    this.wetChainGain = this.ctx.createGain();

    // Inicializar asumiendo isBypassed = false (Modo Vinyl activo por defecto)
    this.trueBypassGain.gain.value = 0;
    this.wetChainGain.gain.value = 1;


    // Wow & Flutter Setup
    this.wowDelay = this.ctx.createDelay(1.0);
    this.wowDelay.delayTime.value = 0.01; // 10ms base delay (evita ecos y permite espacio para wow + flutter)

    this.wowOsc = this.ctx.createOscillator();
    this.wowOsc.type = 'sine';
    this.wowOsc.frequency.value = 0.55; // 33 RPM = 0.55 Hz

    this.wowGain = this.ctx.createGain();
    this.wowGain.gain.value = 0.001; // +/- 1ms fluctuation por defecto

    this.flutterOsc = this.ctx.createOscillator();
    this.flutterOsc.type = 'sine';
    this.flutterOsc.frequency.value = 15.0; // 15 Hz default

    this.flutterGain = this.ctx.createGain();
    this.flutterGain.gain.value = 0.0; // 0% por defecto

    this.wowOsc.connect(this.wowGain);
    this.wowGain.connect(this.wowDelay.delayTime);

    this.flutterOsc.connect(this.flutterGain);
    this.flutterGain.connect(this.wowDelay.delayTime);

    this.wowOsc.start();
    this.flutterOsc.start();

    // RIAA Filters
    this.riaaHighPass = this.ctx.createBiquadFilter();
    this.riaaHighPass.type = 'highpass';

    this.riaaLowShelf = this.ctx.createBiquadFilter();
    this.riaaLowShelf.type = 'lowshelf';

    this.riaaHighShelf = this.ctx.createBiquadFilter();
    this.riaaHighShelf.type = 'highshelf';

    // Coloration Nodes
    this.preampGainIn = this.ctx.createGain();

    this.waveShaper = this.ctx.createWaveShaper();
    this.waveShaper.oversample = '4x';

    this.colorFilter1 = this.ctx.createBiquadFilter();
    this.colorFilter2 = this.ctx.createBiquadFilter();
    this.colorFilter3 = this.ctx.createBiquadFilter();

    this.compressor = this.ctx.createDynamicsCompressor();
    this.preampGainOut = this.ctx.createGain();

    this.masterAirFilter = this.ctx.createBiquadFilter();
    this.masterAirFilter.type = 'highshelf';
    this.masterAirFilter.frequency.value = this.MASTER_AIR_FREQ;
    this.masterAirFilter.gain.value = this.MASTER_AIR_GAIN;

    // 1. True Bypass (Audio limpio, modo digital/sin textura)
    this.input.connect(this.trueBypassGain);
    this.trueBypassGain.connect(this.output);

    // 2. Ruta de Efecto (100% Wet - En Serie)
    this.input.connect(this.wetChainGain);
    this.wetChainGain.connect(this.wowDelay);

    // Todo el procesamiento DSP en estricto orden lineal
    this.wowDelay.connect(this.riaaHighPass);
    this.riaaHighPass.connect(this.riaaLowShelf);
    this.riaaLowShelf.connect(this.riaaHighShelf);
    this.riaaHighShelf.connect(this.preampGainIn);

    this.preampGainIn.connect(this.waveShaper);
    this.waveShaper.connect(this.colorFilter1);
    this.colorFilter1.connect(this.colorFilter2);
    this.colorFilter2.connect(this.colorFilter3);
    this.colorFilter3.connect(this.compressor);
    this.compressor.connect(this.preampGainOut);

    // Filtro final de aire
    this.preampGainOut.connect(this.masterAirFilter);
    this.masterAirFilter.connect(this.output);

    this.setProfile('digital');
    this.setVinylSpeed('33');
  }

  // Curvas de distorsión
  private makeSymmetricCurve(amount: number): Float32Array {
    const n_samples = 4096;
    const curve = new Float32Array(n_samples);
    const deg = Math.PI / 180;
    for (let i = 0; i < n_samples; ++i) {
      const x = (i * 2) / n_samples - 1;
      curve[i] = ((3 + amount) * x * 20 * deg) / (Math.PI + amount * Math.abs(x));
    }
    return curve;
  }

  private makeTriodeCurve(): Float32Array {
    const n_samples = 4096;
    const curve = new Float32Array(n_samples);
    for (let i = 0; i < n_samples; ++i) {
      const x = (i * 2) / n_samples - 1;
      curve[i] = Math.tanh(x * 1.5);
    }
    return curve;
  }

  private makePentodeCurve(): Float32Array {
    const n_samples = 4096;
    const curve = new Float32Array(n_samples);
    for (let i = 0; i < n_samples; ++i) {
      const x = (i * 2) / n_samples - 1;
      if (x < 0) {
        // Curva negativa más suave
        curve[i] = -Math.pow(Math.abs(x), 1.0);
      } else {
        // Bajado de 3.0 a 1.8 para igualar con Triodo
        curve[i] = Math.tanh(x * 1.2);
      }
    }
    return curve;
  }

  private makeHarmonicExciterCurve(): Float32Array {
    const n_samples = 4096;
    const curve = new Float32Array(n_samples);
    for (let i = 0; i < n_samples; ++i) {
      const x = (i * 2) / n_samples - 1;
      curve[i] = x + 0.15 * Math.pow(x, 3); // Realce de armónicos impares
    }
    return curve;
  }

  private dbToLinear(db: number): number {
    return Math.pow(10, db / 20);
  }

  private getSettingsById(id: PreampId): PreampSettings {
    switch (id) {
      case 'digital':
        return {
          riaaEnabled: false,
          shaperCurve: null,
          filter1Type: 'peaking', filter1Freq: 1000, filter1Gain: 0,
          filter2Type: 'peaking', filter2Freq: 1000, filter2Gain: 0,
          filter3Type: 'peaking', filter3Freq: 1000, filter3Gain: 0,
          compThreshold: 0, compRatio: 1, compKnee: 0, compAttack: 0.1, compRelease: 0.1,
          preGain: 1.0, postGain: 1.0
        };
      case 'transA':
        return {
          riaaEnabled: true,
          shaperCurve: this.makeSymmetricCurve(8), // Bajado drásticamente de 30 a 8 para ser Hi-Fi Punchy
          filter1Type: 'lowshelf', filter1Freq: 150, filter1Gain: 0.5,
          filter2Type: 'highshelf', filter2Freq: 22000, filter2Gain: 3.5,
          filter3Type: 'peaking', filter3Freq: 1200, filter3Gain: 0.5, // Medios neutros por defecto
          compThreshold: -20, compRatio: 1.5, compKnee: 8, compAttack: 0.05, compRelease: 0.2,
          preGain: 0.2, postGain: 4.0 // Normalizado al resto
        };
      case 'transB':
        return {
          riaaEnabled: true,
          shaperCurve: this.makeSymmetricCurve(10),
          filter1Type: 'lowshelf', filter1Freq: 250, filter1Gain: 1.2,
          filter2Type: 'highshelf', filter2Freq: 16000, filter2Gain: 2.0,
          filter3Type: 'peaking', filter3Freq: 800, filter3Gain: 0.5,
          compThreshold: -2, compRatio: 1.2, compKnee: 2, compAttack: 0.1, compRelease: 0.25,
          preGain: 0.2, postGain: 4.0
        };
      case 'transC':
        return {
          riaaEnabled: true,
          shaperCurve: this.makeHarmonicExciterCurve(),
          filter1Type: 'highshelf', filter1Freq: 16000, filter1Gain: 2.5, // Aire
          filter2Type: 'peaking', filter2Freq: 2000, filter2Gain: 0,
          filter3Type: 'peaking', filter3Freq: 1000, filter3Gain: 0,
          compThreshold: -15, compRatio: 1.2, compKnee: 10, compAttack: 0.01, compRelease: 0.1,
          preGain: 0.9, postGain: 1.25
        };
      case 'valvA':
        return {
          riaaEnabled: true,
          shaperCurve: this.makeTriodeCurve(),
          filter1Type: 'lowshelf', filter1Freq: 200, filter1Gain: 2,
          filter2Type: 'highshelf', filter2Freq: 10000, filter2Gain: -0.5,
          filter3Type: 'peaking', filter3Freq: 600, filter3Gain: 1.0, // Calidez de medios-graves
          compThreshold: -10, compRatio: 2.0, compKnee: 8, compAttack: 0.08, compRelease: 0.3,
          preGain: 1.0, postGain: 1.0
        };
      case 'valvB':
        return {
          riaaEnabled: true,
          shaperCurve: this.makePentodeCurve(),
          //shaperCurve: this.makeTriodeCurve(),
          filter1Type: 'lowshelf', filter1Freq: 250, filter1Gain: 1.0,
          filter2Type: 'highshelf', filter2Freq: 12500, filter2Gain: 0.05, // Suavizado el pico hiriente (de 1.5 a 0.5)
          filter3Type: 'peaking', filter3Freq: 1100, filter3Gain: 0.2, // Definición de ataque
          compThreshold: -11.5, compRatio: 2.2, compKnee: 8.5, compAttack: 0.04, compRelease: 0.25, // Compresión más relajada
          preGain: 1.0, postGain: 1.0 // Normalizado al resto
        };
      default:
        return this.getSettingsById('digital');
    }
  }

  public setProfile(id: PreampId) {
    const s = this.getSettingsById(id);
    const now = this.ctx.currentTime;
    const rampTime = 0.1;

    // RIAA EQ (Curva suavizada decorativa para dar calidez, no matemática extrema)
    if (s.riaaEnabled) {
      this.riaaHighPass.frequency.setTargetAtTime(50, now, rampTime);
      this.riaaLowShelf.frequency.setTargetAtTime(500, now, rampTime);
      this.riaaLowShelf.gain.setTargetAtTime(2.0, now, rampTime); // Solo +2dB en graves
      this.riaaHighShelf.frequency.setTargetAtTime(2122, now, rampTime);
      this.riaaHighShelf.gain.setTargetAtTime(-1.0, now, rampTime); // Solo -1dB en agudos
    } else {
      this.riaaHighPass.frequency.setTargetAtTime(10, now, rampTime);
      this.riaaLowShelf.frequency.setTargetAtTime(500, now, rampTime);
      this.riaaLowShelf.gain.setTargetAtTime(0, now, rampTime);
      this.riaaHighShelf.frequency.setTargetAtTime(2122, now, rampTime);
      this.riaaHighShelf.gain.setTargetAtTime(0, now, rampTime);
    }

    // Coloration Filters
    this.colorFilter1.type = s.filter1Type;
    this.colorFilter1.frequency.setTargetAtTime(s.filter1Freq, now, rampTime);
    this.colorFilter1.gain.setTargetAtTime(s.filter1Gain, now, rampTime);

    this.colorFilter2.type = s.filter2Type;
    this.colorFilter2.frequency.setTargetAtTime(s.filter2Freq, now, rampTime);
    this.colorFilter2.gain.setTargetAtTime(s.filter2Gain, now, rampTime);

    this.colorFilter3.type = s.filter3Type;
    this.colorFilter3.frequency.setTargetAtTime(s.filter3Freq, now, rampTime);
    this.colorFilter3.gain.setTargetAtTime(s.filter3Gain, now, rampTime);

    // Compressor
    this.compressor.threshold.setTargetAtTime(s.compThreshold, now, rampTime);
    this.compressor.ratio.setTargetAtTime(s.compRatio, now, rampTime);
    this.compressor.knee.setTargetAtTime(s.compKnee, now, rampTime);
    this.compressor.attack.setTargetAtTime(s.compAttack, now, rampTime);
    this.compressor.release.setTargetAtTime(s.compRelease, now, rampTime);

    // Gains con Master Control (Aislado para el modo digital)
    const isDigital = id === 'digital';
    const driveMultiplier = isDigital ? 1.0 : this.MASTER_PRE_DRIVE;
    const volumeMultiplier = isDigital ? 1.0 : this.MASTER_POST_VOLUME;

    this.preampGainIn.gain.setTargetAtTime(s.preGain * driveMultiplier, now, rampTime);
    this.preampGainOut.gain.setTargetAtTime(s.postGain * volumeMultiplier, now, rampTime);

    // WaveShaper curve update
    this.waveShaper.curve = s.shaperCurve as any;

    // Brillo Maestro
    this.masterAirFilter.gain.setTargetAtTime(this.MASTER_AIR_GAIN, now, rampTime);

    console.log(`[PreampEngine] Perfil cargado: ${id}`);
  }

  public setVinylSpeed(speed: '33' | '45') {
    this.currentSpeed = speed;
    // La velocidad ahora solo cambia los parámetros por defecto si no son anulados por el usuario
  }

  public setWowRate(rate: number) {
    const now = this.ctx.currentTime;
    this.wowOsc.frequency.setTargetAtTime(rate, now, 0.1);
  }

  public setWowDepth(depthPercent: number) {
    const now = this.ctx.currentTime;
    const absDepth = (depthPercent / 100) * PreampEngine.MAX_WOW_DEPTH;
    this.wowGain.gain.setTargetAtTime(absDepth, now, 0.1);
  }

  public setFlutterRate(rate: number) {
    const now = this.ctx.currentTime;
    this.flutterOsc.frequency.setTargetAtTime(rate, now, 0.1);
  }

  public setFlutterDepth(depthPercent: number) {
    const now = this.ctx.currentTime;
    const absDepth = (depthPercent / 100) * PreampEngine.MAX_FLUTTER_DEPTH;
    this.flutterGain.gain.setTargetAtTime(absDepth, now, 0.1);
  }

  public setBypass(bypass: boolean) {
    if (this.isBypassed === bypass) return;
    this.isBypassed = bypass;

    const now = this.ctx.currentTime;
    const rampTime = 0.1;

    if (bypass) {
      this.trueBypassGain.gain.value = 1;
      this.wetChainGain.gain.value = 0;
    } else {
      this.trueBypassGain.gain.value = 0;
      this.wetChainGain.gain.value = 1; // 100% Wet
    }
  }

  public connect(destination: AudioNode): void {
    this.output.connect(destination);
  }

  public disconnect(): void {
    try { this.wowOsc.stop(); } catch (e) { }
    try { this.flutterOsc.stop(); } catch (e) { }
    this.output.disconnect();
  }

  public getInputNode(): AudioNode {
    return this.input;
  }
}

// Module-level exports for UI consumption
export const WOW_RATE_MIN = PreampEngine.WOW_RATE_MIN;
export const WOW_RATE_MAX = PreampEngine.WOW_RATE_MAX;
export const WOW_RATE_STEP = PreampEngine.WOW_RATE_STEP;
export const WOW_DEPTH_MIN = PreampEngine.WOW_DEPTH_MIN;
export const WOW_DEPTH_MAX = PreampEngine.WOW_DEPTH_MAX;
export const WOW_DEPTH_STEP = PreampEngine.WOW_DEPTH_STEP;
export const FLUTTER_RATE_MIN = PreampEngine.FLUTTER_RATE_MIN;
export const FLUTTER_RATE_MAX = PreampEngine.FLUTTER_RATE_MAX;
export const FLUTTER_RATE_STEP = PreampEngine.FLUTTER_RATE_STEP;
export const FLUTTER_DEPTH_MIN = PreampEngine.FLUTTER_DEPTH_MIN;
export const FLUTTER_DEPTH_MAX = PreampEngine.FLUTTER_DEPTH_MAX;
export const FLUTTER_DEPTH_STEP = PreampEngine.FLUTTER_DEPTH_STEP;
