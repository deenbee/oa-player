// DtrEngine.ts - Digital to Reel (Reel-to-Reel) Tape Simulator
export type TapeSpeed = '15ips' | '30ips';
export type TapeWidth = '1/4' | '1/2';
export type AeroPhaseWaveform = 'sine' | 'triangle' | 'square' | 'random';

export const DTR_DEFAULTS = {
  DRIVE: { MIN: 0, MAX: 2, DEFAULT: 0 },
  HISS: { MIN: 0, MAX: 1, DEFAULT: 0.25 },
  WOW_FREQ: { MIN: 0.5, MAX: 2.0, DEFAULT: 1.0 },
  WOW_DEPTH: { MIN: 0, MAX: 1, DEFAULT: 0.05 },
  FLUTTER_FREQ: { MIN: 5.0, MAX: 20.0, DEFAULT: 10.0 },
  FLUTTER_DEPTH: { MIN: 0, MAX: 1, DEFAULT: 0.05 },
  AERO_PHASE_DEPTH: { MIN: 0, MAX: 1.5, DEFAULT: 0 },
  AERO_PHASE_RATE: { MIN: 0.1, MAX: 3.0, DEFAULT: 0.35 },
  AERO_PHASE_WAVEFORM: { DEFAULT: 'sine' as AeroPhaseWaveform },
};

export class DtrEngine {
  private ctx: AudioContext;
  private input: GainNode;
  private output: GainNode;
  private trueBypassGain: GainNode;
  private wetChainGain: GainNode;
  private isBypassed: boolean = true;

  // DSP Nodes
  private driveGain: GainNode;
  private waveShaper: WaveShaperNode;

  // EQs for Speed / Width profiles
  private headBumpEq: BiquadFilterNode;
  private highRollOffEq: BiquadFilterNode;

  // Wow & Flutter
  private wowDelay: DelayNode;
  private wowOsc: OscillatorNode;
  private wowGain: GainNode;

  private flutterDelay: DelayNode;
  private flutterOsc: OscillatorNode;
  private flutterGain: GainNode;

  // Aero Phase - microscopic stereo Haas modulation
  private aeroSplitter: ChannelSplitterNode;
  private aeroMerger: ChannelMergerNode;
  private aeroLeftDelay: DelayNode;
  private aeroRightDelay: DelayNode;
  private aeroLfo: OscillatorNode | null = null;
  private aeroLfoGain: GainNode;
  private aeroLfoInvert: GainNode;
  private aeroRandomTimer: ReturnType<typeof setInterval> | null = null;
  private aeroPhaseDepthMs: number = DTR_DEFAULTS.AERO_PHASE_DEPTH.DEFAULT;
  private aeroPhaseRate: number = DTR_DEFAULTS.AERO_PHASE_RATE.DEFAULT;
  private aeroPhaseWaveform: AeroPhaseWaveform = DTR_DEFAULTS.AERO_PHASE_WAVEFORM.DEFAULT;

  // Tape Hiss
  private hissBufferNode: AudioBufferSourceNode | null = null;
  private hissGain: GainNode;
  private isPlaying: boolean = false;

  // Current State
  private currentSpeed: TapeSpeed = '30ips';
  private currentWidth: TapeWidth = '1/2';
  private currentHissLevel: number = DTR_DEFAULTS.HISS.DEFAULT;

  constructor(context: AudioContext) {
    this.ctx = context;
    this.input = this.ctx.createGain();
    this.output = this.ctx.createGain();

    this.trueBypassGain = this.ctx.createGain();
    this.wetChainGain = this.ctx.createGain();

    this.trueBypassGain.gain.value = 1;
    this.wetChainGain.gain.value = 0;

    // Drive & Saturation
    this.driveGain = this.ctx.createGain();
    this.driveGain.gain.value = 1.0;

    this.waveShaper = this.ctx.createWaveShaper();
    this.waveShaper.oversample = '4x';
    this.updateDriveCurve(DTR_DEFAULTS.DRIVE.DEFAULT);

    // EQs
    this.headBumpEq = this.ctx.createBiquadFilter();
    this.headBumpEq.type = 'peaking';
    this.headBumpEq.frequency.value = 60; // 50-65Hz head bump
    this.headBumpEq.Q.value = 1.2;
    this.headBumpEq.gain.value = 0; // Flat by default (30 IPS)

    this.highRollOffEq = this.ctx.createBiquadFilter();
    this.highRollOffEq.type = 'highshelf';
    this.highRollOffEq.frequency.value = 15000;
    this.highRollOffEq.gain.value = 0; // Flat by default (30 IPS)

    // Wow Modulator
    this.wowDelay = this.ctx.createDelay(1.0);
    this.wowDelay.delayTime.value = 0.005; // 5ms base delay

    this.wowOsc = this.ctx.createOscillator();
    this.wowOsc.type = 'sine';
    this.wowOsc.frequency.value = DTR_DEFAULTS.WOW_FREQ.DEFAULT;

    this.wowGain = this.ctx.createGain();
    this.wowGain.gain.value = DTR_DEFAULTS.WOW_DEPTH.DEFAULT * 0.002;

    this.wowOsc.connect(this.wowGain);
    this.wowGain.connect(this.wowDelay.delayTime);
    this.wowOsc.start();

    // Flutter Modulator
    this.flutterDelay = this.ctx.createDelay(1.0);
    this.flutterDelay.delayTime.value = 0.005;

    this.flutterOsc = this.ctx.createOscillator();
    this.flutterOsc.type = 'sine';
    this.flutterOsc.frequency.value = DTR_DEFAULTS.FLUTTER_FREQ.DEFAULT;

    this.flutterGain = this.ctx.createGain();
    this.flutterGain.gain.value = DTR_DEFAULTS.FLUTTER_DEPTH.DEFAULT * 0.0005;

    this.flutterOsc.connect(this.flutterGain);
    this.flutterGain.connect(this.flutterDelay.delayTime);
    this.flutterOsc.start();

    // Aero Phase
    this.aeroSplitter = this.ctx.createChannelSplitter(2);
    this.aeroMerger = this.ctx.createChannelMerger(2);
    this.aeroLeftDelay = this.ctx.createDelay(0.002);
    this.aeroRightDelay = this.ctx.createDelay(0.002);
    this.aeroLeftDelay.delayTime.value = 0;
    this.aeroRightDelay.delayTime.value = 0;
    this.aeroLfoGain = this.ctx.createGain();
    this.aeroLfoGain.gain.value = 0;
    this.aeroLfoInvert = this.ctx.createGain();
    this.aeroLfoInvert.gain.value = -1;
    this.aeroLfoGain.connect(this.aeroLeftDelay.delayTime);
    this.aeroLfoGain.connect(this.aeroLfoInvert);
    this.aeroLfoInvert.connect(this.aeroRightDelay.delayTime);
    this.createAeroLfo();

    // Hiss
    this.hissGain = this.ctx.createGain();
    this.hissGain.gain.value = 0;
    this.createHissBuffer();

    // Connections
    this.input.connect(this.trueBypassGain);
    this.trueBypassGain.connect(this.output);

    this.input.connect(this.wetChainGain);
    this.wetChainGain.connect(this.driveGain);
    this.driveGain.connect(this.waveShaper);
    this.waveShaper.connect(this.headBumpEq);
    this.headBumpEq.connect(this.highRollOffEq);
    this.highRollOffEq.connect(this.wowDelay);
    this.wowDelay.connect(this.flutterDelay);
    this.flutterDelay.connect(this.aeroSplitter);

    this.aeroSplitter.connect(this.aeroLeftDelay, 0);
    this.aeroSplitter.connect(this.aeroRightDelay, 1);
    this.aeroLeftDelay.connect(this.aeroMerger, 0, 0);
    this.aeroRightDelay.connect(this.aeroMerger, 0, 1);
    this.aeroMerger.connect(this.output);

    // Hiss mixes directly to output
    this.hissGain.connect(this.output);

    // Init Profiles
    this.updateProfiles();
  }

  public getInputNode(): AudioNode {
    return this.input;
  }

  public connect(destination: AudioNode) {
    this.output.connect(destination);
  }

  public disconnect() {
    this.dispose();
  }

  public dispose() {
    this.stopAeroRandom();
    try { this.wowOsc.stop(); } catch (_) { }
    try { this.wowOsc.disconnect(); } catch (_) { }
    try { this.wowGain.disconnect(); } catch (_) { }
    try { this.flutterOsc.stop(); } catch (_) { }
    try { this.flutterOsc.disconnect(); } catch (_) { }
    try { this.flutterGain.disconnect(); } catch (_) { }
    try { this.aeroLfo?.stop(); } catch (_) { }
    try { this.aeroLfo?.disconnect(); } catch (_) { }
    this.aeroLfo = null;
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
    try { this.headBumpEq.disconnect(); } catch (_) { }
    try { this.highRollOffEq.disconnect(); } catch (_) { }
    try { this.wowDelay.disconnect(); } catch (_) { }
    try { this.flutterDelay.disconnect(); } catch (_) { }
    try { this.aeroSplitter.disconnect(); } catch (_) { }
    try { this.aeroLeftDelay.disconnect(); } catch (_) { }
    try { this.aeroRightDelay.disconnect(); } catch (_) { }
    try { this.aeroMerger.disconnect(); } catch (_) { }
    try { this.aeroLfoGain.disconnect(); } catch (_) { }
    try { this.aeroLfoInvert.disconnect(); } catch (_) { }
    try { this.hissGain.disconnect(); } catch (_) { }
    try { this.output.disconnect(); } catch (_) { }
  }

  private createHissBuffer() {
    const bufferSize = this.ctx.sampleRate * 3; // 3 seconds of noise
    const buffer = this.ctx.createBuffer(1, bufferSize, this.ctx.sampleRate);
    const output = buffer.getChannelData(0);
    let lastOut = 0;

    // Generate pinkish noise
    for (let i = 0; i < bufferSize; i++) {
      const white = Math.random() * 2 - 1;
      output[i] = (lastOut + (0.02 * white)) / 1.02;
      lastOut = output[i];
      output[i] *= 4.0;
    }

    this.hissBufferNode = this.ctx.createBufferSource();
    this.hissBufferNode.buffer = buffer;
    this.hissBufferNode.loop = true;
    this.hissBufferNode.connect(this.hissGain);
    this.hissBufferNode.start();
  }

  private updateDriveCurve(driveParam: number) {
    const n_samples = 44100;
    const curve = new Float32Array(n_samples);
    // mapped drive from 0-10 to a subtle range
    const amount = 1 + (driveParam * 0.3);

    for (let i = 0; i < n_samples; ++i) {
      const x = (i * 2) / n_samples - 1;
      // Soft saturation, slight asymmetry for musical odd/even harmonics
      if (x < 0) {
        curve[i] = Math.tanh(x * amount * 0.9);
      } else {
        curve[i] = Math.tanh(x * amount);
      }
    }
    this.waveShaper.curve = curve;
  }

  private updateProfiles() {
    const now = this.ctx.currentTime;
    const ramp = 0.1;

    // Speed Profile
    if (this.currentSpeed === '15ips') {
      // 15 IPS: head bump (+1.5dB at 60Hz) and smooth high roll-off (-3dB at 15kHz)
      try { this.headBumpEq.gain.setTargetAtTime(1.5, now, ramp); } catch (e) {}
      try { this.highRollOffEq.gain.setTargetAtTime(-3.0, now, ramp); } catch (e) {}
    } else {
      // 30 IPS: Flat
      try { this.headBumpEq.gain.setTargetAtTime(0, now, ramp); } catch (e) {}
      try { this.highRollOffEq.gain.setTargetAtTime(0, now, ramp); } catch (e) {}
    }

    this.updateHiss();
  }

  private updateHiss() {
    const now = this.ctx.currentTime;

    // Base hiss from slider (0 to 1) mapped to a subtle gain
    let hissVol = this.currentHissLevel * 0.015; // Increased by x3 as requested

    // Subtly increase hiss if 15 IPS or 1/4 inch
    if (this.currentSpeed === '15ips') hissVol *= 1.3;
    if (this.currentWidth === '1/4') hissVol *= 1.5;

    const targetGain = (this.isPlaying && !this.isBypassed) ? hissVol : 0;
    try { this.hissGain.gain.setTargetAtTime(targetGain, now, 0.1); } catch (e) {}
  }

  private createAeroLfo() {
    if (this.aeroLfo) {
      try {
        this.aeroLfo.stop();
        this.aeroLfo.disconnect();
      } catch (_) { }
      this.aeroLfo = null;
    }

    if (this.aeroPhaseWaveform === 'random') return;

    const lfo = this.ctx.createOscillator();
    lfo.type = this.aeroPhaseWaveform;
    lfo.frequency.value = this.aeroPhaseRate;
    lfo.connect(this.aeroLfoGain);
    lfo.start();
    this.aeroLfo = lfo;
  }

  private stopAeroRandom() {
    if (this.aeroRandomTimer) {
      clearInterval(this.aeroRandomTimer);
      this.aeroRandomTimer = null;
    }
  }

  private updateAeroPhase() {
    const now = this.ctx.currentTime;
    const depthSeconds = Math.max(DTR_DEFAULTS.AERO_PHASE_DEPTH.MIN, Math.min(DTR_DEFAULTS.AERO_PHASE_DEPTH.MAX, this.aeroPhaseDepthMs)) / 1000;
    const baseDelay = depthSeconds * 0.5;
    const modulationDepth = depthSeconds * 0.5;

    try {
      this.aeroLeftDelay.delayTime.cancelScheduledValues(now);
      this.aeroRightDelay.delayTime.cancelScheduledValues(now);
      this.aeroLeftDelay.delayTime.setTargetAtTime(baseDelay, now, 0.02);
      this.aeroRightDelay.delayTime.setTargetAtTime(baseDelay, now, 0.02);
      this.aeroLfoGain.gain.setTargetAtTime(this.aeroPhaseWaveform === 'random' ? 0 : modulationDepth, now, 0.02);
    } catch (e) {}

    this.stopAeroRandom();
    if (this.aeroPhaseWaveform === 'random' && depthSeconds > 0) {
      const periodMs = Math.max(80, Math.round(1000 / this.aeroPhaseRate));
      this.aeroRandomTimer = setInterval(() => {
        const t = this.ctx.currentTime;
        const offset = (Math.random() * 2 - 1) * modulationDepth;
        try {
          this.aeroLeftDelay.delayTime.setTargetAtTime(baseDelay + offset, t, 0.08);
          this.aeroRightDelay.delayTime.setTargetAtTime(baseDelay - offset, t, 0.08);
        } catch (e) {}
      }, periodMs);
    }
  }

  // --- External Setters ---

  public setDrive(value: number) {
    // drive slider 0 - 10
    // Increase input gain softly
    const inputGain = 1 + (value * 0.1);
    try { this.driveGain.gain.setTargetAtTime(inputGain, this.ctx.currentTime, 0.05); } catch (e) {}
    this.updateDriveCurve(value);
  }

  public setTapeHiss(value: number) {
    this.currentHissLevel = value;
    this.updateHiss();
  }

  public setWowFreq(freq: number) {
    try { this.wowOsc.frequency.setTargetAtTime(freq, this.ctx.currentTime, 0.1); } catch (e) {}
  }

  public setWowDepth(depth: number) {
    try { this.wowGain.gain.setTargetAtTime(depth * 0.002, this.ctx.currentTime, 0.1); } catch (e) {}
  }

  public setFlutterFreq(freq: number) {
    try { this.flutterOsc.frequency.setTargetAtTime(freq, this.ctx.currentTime, 0.1); } catch (e) {}
  }

  public setFlutterDepth(depth: number) {
    try { this.flutterGain.gain.setTargetAtTime(depth * 0.0005, this.ctx.currentTime, 0.1); } catch (e) {}
  }

  public setAeroPhaseDepth(depthMs: number) {
    this.aeroPhaseDepthMs = depthMs;
    this.updateAeroPhase();
  }

  public setAeroPhaseRate(rate: number) {
    this.aeroPhaseRate = Math.max(DTR_DEFAULTS.AERO_PHASE_RATE.MIN, Math.min(DTR_DEFAULTS.AERO_PHASE_RATE.MAX, rate));
    if (this.aeroLfo) {
      try { this.aeroLfo.frequency.setTargetAtTime(this.aeroPhaseRate, this.ctx.currentTime, 0.1); } catch (e) {}
    }
    this.updateAeroPhase();
  }

  public setAeroPhaseWaveform(waveform: AeroPhaseWaveform) {
    this.aeroPhaseWaveform = waveform;
    this.stopAeroRandom();
    this.createAeroLfo();
    this.updateAeroPhase();
  }

  public setTapeSpeed(speed: TapeSpeed) {
    this.currentSpeed = speed;
    this.updateProfiles();
  }

  public setTapeWidth(width: TapeWidth) {
    this.currentWidth = width;
    this.updateProfiles();
  }

  public setIsPlaying(playing: boolean) {
    this.isPlaying = playing;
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
