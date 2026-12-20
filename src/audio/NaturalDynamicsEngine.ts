export interface NaturalDynamicsGlobalParams {
  multiplier: number;
  thresholdDb: number;
  attackMs: number;
  releaseMs: number;
}

const DEFAULT_CROSSOVERS = [60, 250, 1000, 4000, 8000];
const DEFAULT_GLOBAL: NaturalDynamicsGlobalParams = {
  multiplier: 1,
  thresholdDb: -16,
  attackMs: 20,
  releaseMs: 180
};

function clamp(value: number, min: number, max: number) {
  return Math.max(min, Math.min(max, value));
}

function dbToLinear(db: number) {
  return Math.pow(10, db / 20);
}

function sanitizeCrossovers(values: number[]) {
  const sanitized = [...DEFAULT_CROSSOVERS];
  values.slice(0, 5).forEach((value, index) => {
    sanitized[index] = Number.isFinite(value) ? value : DEFAULT_CROSSOVERS[index];
  });

  sanitized[0] = clamp(sanitized[0], 30, 180);
  sanitized[1] = clamp(sanitized[1], sanitized[0] + 20, 600);
  sanitized[2] = clamp(sanitized[2], sanitized[1] + 80, 2400);
  sanitized[3] = clamp(sanitized[3], sanitized[2] + 250, 7000);
  sanitized[4] = clamp(sanitized[4], sanitized[3] + 500, 16000);

  return sanitized;
}

export class NaturalDynamicsEngine {
  private ctx: AudioContext;
  private input: GainNode;
  private wetInput: GainNode;
  private outputSafety: WaveShaperNode;
  private outputCompensation: GainNode;
  private output: GainNode;
  private dynamicFilters: BiquadFilterNode[] = [];
  private bands: {
    filters: BiquadFilterNode[];
    analyser: AnalyserNode;
    data: Uint8Array<ArrayBuffer>;
    envelope: number;
    activity: number;
  }[] = [];
  private crossovers = [...DEFAULT_CROSSOVERS];
  private intensities = new Array(6).fill(0);
  private globalParams = { ...DEFAULT_GLOBAL };
  private enabled = false;
  private monitorTimer: number | null = null;

  constructor(ctx: AudioContext) {
    this.ctx = ctx;
    this.input = ctx.createGain();
    this.wetInput = ctx.createGain();
    this.outputSafety = ctx.createWaveShaper();
    this.outputCompensation = ctx.createGain();
    this.output = ctx.createGain();

    this.outputSafety.curve = this.createSoftClipCurve();
    this.outputSafety.oversample = '4x';

    this.input.connect(this.wetInput); // Feed sidechain analysis

    this.outputCompensation.connect(this.outputSafety);
    this.outputSafety.connect(this.output);

    this.rebuildBands();
    this.applyEnabledState();
    this.startMonitoring();
  }

  public getInputNode(): AudioNode {
    return this.input;
  }

  public connect(destination: AudioNode) {
    this.output.connect(destination);
  }

  public disconnect() {
    this.stopMonitoring();
    this.input.disconnect();
    this.wetInput.disconnect();
    this.outputCompensation.disconnect();
    this.outputSafety.disconnect();
    this.output.disconnect();

    this.dynamicFilters.forEach(f => f.disconnect());
    this.dynamicFilters = [];

    this.bands.forEach(band => {
      band.filters.forEach(filter => filter.disconnect());
      band.analyser.disconnect();
    });
    this.bands = [];
  }

  public setEnabled(enabled: boolean) {
    this.enabled = enabled;
    this.applyEnabledState();
  }

  public setGlobal(params: Partial<NaturalDynamicsGlobalParams>) {
    this.globalParams = {
      multiplier: clamp(params.multiplier ?? this.globalParams.multiplier, 1, 4),
      thresholdDb: clamp(params.thresholdDb ?? this.globalParams.thresholdDb, -60, -12),
      attackMs: clamp(params.attackMs ?? this.globalParams.attackMs, 1, 200),
      releaseMs: clamp(params.releaseMs ?? this.globalParams.releaseMs, 20, 1000)
    };
    this.updateCompensation();
  }

  public setCrossovers(crossovers: number[]) {
    this.crossovers = sanitizeCrossovers(crossovers);
    this.rebuildBands();
  }

  public setBandIntensity(index: number, value: number) {
    if (index < 0 || index >= this.intensities.length) return;
    this.intensities[index] = clamp(value, 0, 100);
    this.updateCompensation();
  }

  public getActivityLevels(): number[] {
    if (!this.enabled) return new Array(6).fill(0);
    return this.bands.map(band => clamp(Math.round(band.activity), 0, 5));
  }

  private rebuildBands() {
    // Clean up old graph
    this.dynamicFilters.forEach(f => f.disconnect());
    this.dynamicFilters = [];

    this.bands.forEach(band => {
      band.filters.forEach(filter => filter.disconnect());
      band.analyser.disconnect();
    });
    this.bands = [];

    let mainPathNode: AudioNode = this.input;

    for (let index = 0; index < 6; index++) {
      // 1. Create Sidechain Bandpass for Envelope Detection (NO audio output back to main)
      const filters = this.createBandFilters(index);
      const analyser = this.ctx.createAnalyser();
      analyser.fftSize = 256;
      analyser.smoothingTimeConstant = 0.1 //0.65;

      let scNode: AudioNode = this.wetInput;
      filters.forEach(filter => {
        scNode.connect(filter);
        scNode = filter;
      });
      scNode.connect(analyser); // End of the line for sidechain audio

      // 2. Create Dynamic EQ Filter for Main Audio Path (Prevents Phaser/Chorus artifacts)
      const dynFilter = this.ctx.createBiquadFilter();
      if (index === 0) {
        dynFilter.type = 'lowshelf';
        dynFilter.frequency.value = this.crossovers[0];
      } else if (index === 5) {
        dynFilter.type = 'highshelf';
        dynFilter.frequency.value = this.crossovers[4];
      } else {
        dynFilter.type = 'peaking';
        const fLow = this.crossovers[index - 1];
        const fHigh = this.crossovers[index];
        const fCenter = Math.sqrt(fLow * fHigh);
        dynFilter.frequency.value = fCenter;
        dynFilter.Q.value = fCenter / (fHigh - fLow);
      }
      dynFilter.gain.value = 0; // 0dB boost by default

      // Connect main path in series
      mainPathNode.connect(dynFilter);
      mainPathNode = dynFilter;
      this.dynamicFilters.push(dynFilter);

      this.bands.push({
        filters,
        analyser,
        data: new Uint8Array(new ArrayBuffer(analyser.frequencyBinCount)),
        envelope: 0,
        activity: 0
      });
    }

    // Connect the end of the EQ chain to the output compensation
    mainPathNode.connect(this.outputCompensation);
  }

  private createBandFilters(index: number) {
    const filters: BiquadFilterNode[] = [];
    const makeFilter = (type: BiquadFilterType, frequency: number) => {
      const filter = this.ctx.createBiquadFilter();
      filter.type = type;
      filter.frequency.value = frequency;
      filter.Q.value = 0.707;
      return filter;
    };

    if (index === 0) {
      filters.push(makeFilter('lowpass', this.crossovers[0]));
    } else if (index === 5) {
      filters.push(makeFilter('highpass', this.crossovers[4]));
    } else {
      filters.push(makeFilter('highpass', this.crossovers[index - 1]));
      filters.push(makeFilter('lowpass', this.crossovers[index]));
    }

    return filters;
  }

  private applyEnabledState() {
    if (this.enabled) {
      this.wetInput.gain.setTargetAtTime(1, this.ctx.currentTime, 0.015);
    } else {
      this.wetInput.gain.setTargetAtTime(0, this.ctx.currentTime, 0.015);
      this.bands.forEach((band, index) => {
        band.activity = 0;
        band.envelope = 0;
        this.dynamicFilters[index].gain.setTargetAtTime(0, this.ctx.currentTime, 0.015);
      });
    }
  }

  private startMonitoring() {
    this.stopMonitoring();
    this.monitorTimer = window.setInterval(() => this.updateBands(), 12);
  }

  private stopMonitoring() {
    if (this.monitorTimer !== null) {
      window.clearInterval(this.monitorTimer);
      this.monitorTimer = null;
    }
  }

  private updateBands() {
    if (!this.enabled) return;

    const threshold = dbToLinear(this.globalParams.thresholdDb);
    const attackCoeff = Math.exp(-0.024 / (this.globalParams.attackMs / 1000));
    const releaseCoeff = Math.exp(-0.024 / (this.globalParams.releaseMs / 1000));
    const time = this.ctx.currentTime;

    this.bands.forEach((band, index) => {
      band.analyser.getByteFrequencyData(band.data);
      let sum = 0;
      for (let i = 0; i < band.data.length; i++) {
        const normalized = band.data[i] / 255;
        sum += normalized * normalized;
      }
      const rms = Math.sqrt(sum / Math.max(1, band.data.length));
      const coeff = rms > band.envelope ? attackCoeff : releaseCoeff;
      band.envelope = coeff * band.envelope + (1 - coeff) * rms;

      const overThreshold = Math.max(0, (band.envelope - threshold) / Math.max(threshold, 0.0001));
      const intensity = this.intensities[index] / 100;
      const force = intensity * this.globalParams.multiplier;
      const activity = clamp(overThreshold * force * 1.85, 0, 5);

      const intensityLift = Math.pow(intensity, 0.62);
      const multiplierLift = 1 + (this.globalParams.multiplier - 1) * 0.18;

      // Calculate linear envelope lift
      const lift = clamp(activity * 0.32 * intensityLift * multiplierLift, 0, 2.4);

      // Convert linear lift to dB gain for the Peaking/Shelf filters
      // Max boost ~9.6dB per band
      const liftDb = lift * 4.0;

      const responseTime = 0.005 //index >= 4 ? 0.045 : 0.018;

      band.activity = activity;
      this.dynamicFilters[index].gain.setTargetAtTime(liftDb, time, responseTime);
    });
  }

  private updateCompensation() {
    const totalIntensity = this.intensities.reduce((sum, value) => sum + value, 0) / 600;
    const multiplierPressure = (this.globalParams.multiplier - 1) / 3;
    const compensation = 1 - clamp(totalIntensity * Math.max(0, multiplierPressure - 0.25) * 0.18, 0, 0.16);
    this.outputCompensation.gain.setTargetAtTime(compensation, this.ctx.currentTime, 0.03);
  }

  private createSoftClipCurve() {
    const samples = 2048;
    const curve = new Float32Array(samples);
    for (let i = 0; i < samples; i++) {
      const x = (i / (samples - 1)) * 2 - 1;
      curve[i] = Math.tanh(x * 1.08) / Math.tanh(1.08);
    }
    return curve;
  }
}

export const NATURAL_DYNAMICS_DEFAULT_CROSSOVERS = DEFAULT_CROSSOVERS;
export const NATURAL_DYNAMICS_DEFAULT_GLOBAL = DEFAULT_GLOBAL;

