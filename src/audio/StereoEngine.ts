export class StereoEngine {
  private ctx: AudioContext;
  private input: GainNode;
  private output: GainNode;
  private splitter: ChannelSplitterNode;
  private merger: ChannelMergerNode;

  private midGain: GainNode;
  private sideGain: GainNode;
  private sideToLeft: GainNode;
  private sideToRight: GainNode;
  private fakeHighGainL: GainNode;
  private fakeHighGainR: GainNode;
  private fakeLowGainL: GainNode;
  private fakeLowGainR: GainNode;
  private leftDelay: DelayNode;
  private rightDelay: DelayNode;
  private leftDirect: GainNode;
  private rightDirect: GainNode;
  private midToLeft: GainNode;
  private midToRight: GainNode;
  private ambienceGains: GainNode[] = [];

  private stereoBoost = 1;
  private stereoImage = 0;
  private phase = 0;
  private delayMs = 0;
  private ambience = 0;
  private fakeStereo = false;

  constructor(ctx: AudioContext) {
    this.ctx = ctx;
    this.input = ctx.createGain();
    this.output = ctx.createGain();
    this.splitter = ctx.createChannelSplitter(2);
    this.merger = ctx.createChannelMerger(2);

    const lToMid = ctx.createGain();
    const rToMid = ctx.createGain();
    const lToSide = ctx.createGain();
    const rToSide = ctx.createGain();
    lToMid.gain.value = 0.5;
    rToMid.gain.value = 0.5;
    lToSide.gain.value = 0.5;
    rToSide.gain.value = -0.5;

    this.midGain = ctx.createGain();
    this.sideGain = ctx.createGain();
    this.sideToLeft = ctx.createGain();
    this.sideToRight = ctx.createGain();
    this.midToLeft = ctx.createGain();
    this.midToRight = ctx.createGain();

    const leftBus = ctx.createGain();
    const rightBus = ctx.createGain();
    this.leftDelay = ctx.createDelay(0.035);
    this.rightDelay = ctx.createDelay(0.035);
    this.leftDirect = ctx.createGain();
    this.rightDirect = ctx.createGain();

    const fakeHigh = ctx.createBiquadFilter();
    const fakeLow = ctx.createBiquadFilter();
    fakeHigh.type = 'highpass';
    fakeHigh.frequency.value = 1200;
    fakeHigh.Q.value = 0.65;
    fakeLow.type = 'lowpass';
    fakeLow.frequency.value = 900;
    fakeLow.Q.value = 0.5;
    this.fakeHighGainL = ctx.createGain();
    this.fakeHighGainR = ctx.createGain();
    this.fakeLowGainL = ctx.createGain();
    this.fakeLowGainR = ctx.createGain();

    this.input.connect(this.splitter);
    this.splitter.connect(lToMid, 0);
    this.splitter.connect(rToMid, 1);
    this.splitter.connect(lToSide, 0);
    this.splitter.connect(rToSide, 1);
    lToMid.connect(this.midGain);
    rToMid.connect(this.midGain);
    lToSide.connect(this.sideGain);
    rToSide.connect(this.sideGain);

    this.midGain.connect(this.midToLeft);
    this.midGain.connect(this.midToRight);
    this.sideGain.connect(this.sideToLeft);
    this.sideGain.connect(this.sideToRight);
    this.midToLeft.connect(leftBus);
    this.midToRight.connect(rightBus);
    this.sideToLeft.connect(leftBus);
    this.sideToRight.connect(rightBus);

    this.midGain.connect(fakeHigh);
    this.midGain.connect(fakeLow);
    fakeHigh.connect(this.fakeHighGainL);
    fakeHigh.connect(this.fakeHighGainR);
    fakeLow.connect(this.fakeLowGainL);
    fakeLow.connect(this.fakeLowGainR);
    this.fakeHighGainL.connect(leftBus);
    this.fakeHighGainR.connect(rightBus);
    this.fakeLowGainL.connect(leftBus);
    this.fakeLowGainR.connect(rightBus);

    leftBus.connect(this.leftDelay);
    rightBus.connect(this.rightDelay);
    this.leftDelay.connect(this.leftDirect);
    this.rightDelay.connect(this.rightDirect);
    this.leftDirect.connect(this.merger, 0, 0);
    this.rightDirect.connect(this.merger, 0, 1);

    this.createAmbienceTap(leftBus, 0, 0.011, 0.22);
    this.createAmbienceTap(rightBus, 1, 0.013, 0.22);
    this.createAmbienceTap(leftBus, 1, 0.019, 0.14);
    this.createAmbienceTap(rightBus, 0, 0.023, 0.14);

    this.merger.connect(this.output);
    this.updateStereoMatrix();
    this.updateDelay();
    this.updateAmbience();
    this.updateFakeStereo();
  }

  public getInputNode(): AudioNode {
    return this.input;
  }

  public connect(destination: AudioNode) {
    this.output.connect(destination);
  }

  public disconnect() {
    this.input.disconnect();
    this.output.disconnect();
  }

  public setStereoBoost(amount: number) {
    this.stereoBoost = Math.max(1, Math.min(2, amount));
    this.updateStereoMatrix();
  }

  public setStereoImage(amount: number) {
    this.stereoImage = Math.max(-1, Math.min(1, amount));
    this.updateStereoMatrix();
  }

  public setStereoPhase(amount: number) {
    this.phase = Math.max(-1, Math.min(1, amount));
    this.updateDelay();
  }

  public setStereoDelay(ms: number) {
    this.delayMs = Math.max(-30, Math.min(30, ms));
    this.updateDelay();
  }

  public setStereoReverb(amount: number) {
    this.ambience = Math.max(0, Math.min(100, amount));
    this.updateAmbience();
  }

  public setFakeStereo(active: boolean) {
    this.fakeStereo = active;
    this.updateFakeStereo();
  }

  private createAmbienceTap(source: AudioNode, channel: 0 | 1, delayTime: number, gainValue: number) {
    const delay = this.ctx.createDelay(0.04);
    const gain = this.ctx.createGain();
    delay.delayTime.value = delayTime;
    gain.gain.value = 0;
    source.connect(delay);
    delay.connect(gain);
    gain.connect(this.merger, 0, channel);
    this.ambienceGains.push(gain);
    gain.gain.value = gainValue;
  }

  private updateStereoMatrix() {
    // stereoBoost: 1-2 (controla volumen del side)
    this.sideGain.gain.setTargetAtTime(this.stereoBoost, this.ctx.currentTime, 0.012);
    
    // stereoImage: -1 a 1 (controla el ancho del stereo)
    // -1 = mono, 0 = normal, +1 = wide
    const width = this.stereoImage;
    
    // sideIntensity: 0 (mono) a 1 (full stereo)
    const sideIntensity = Math.max(0, (width + 1) / 2);
    
    // Routing del side: determina el balance left/right del side
    // Con width=-1 (mono): 0
    // Con width=0 (normal): ±0.5
    // Con width=+1 (wide): ±1
    const sideR = sideIntensity;
    this.sideToLeft.gain.setTargetAtTime(-sideR, this.ctx.currentTime, 0.012);
    this.sideToRight.gain.setTargetAtTime(sideR, this.ctx.currentTime, 0.012);
    
    // Mid: siempre presente para que funcione con fuentes mono
    this.midToLeft.gain.setTargetAtTime(1, this.ctx.currentTime, 0.012);
    this.midToRight.gain.setTargetAtTime(1, this.ctx.currentTime, 0.012);
  }

  private updateDelay() {
    const haasSeconds = Math.abs(this.delayMs) / 1000;
    const phaseSeconds = Math.abs(this.phase) * 0.004;
    const leftDelay = this.delayMs < 0 ? haasSeconds : this.phase < 0 ? phaseSeconds : 0;
    const rightDelay = this.delayMs > 0 ? haasSeconds : this.phase > 0 ? phaseSeconds : 0;
    this.leftDelay.delayTime.setTargetAtTime(leftDelay, this.ctx.currentTime, 0.01);
    this.rightDelay.delayTime.setTargetAtTime(rightDelay, this.ctx.currentTime, 0.01);
  }

  private updateAmbience() {
    const amount = this.ambience / 100;
    this.leftDirect.gain.setTargetAtTime(1 - amount * 0.08, this.ctx.currentTime, 0.02);
    this.rightDirect.gain.setTargetAtTime(1 - amount * 0.08, this.ctx.currentTime, 0.02);
    this.ambienceGains.forEach((gain, index) => {
      const base = index < 2 ? 0.22 : 0.14;
      gain.gain.setTargetAtTime(base * amount, this.ctx.currentTime, 0.02);
    });
  }

  private updateFakeStereo() {
    const amount = this.fakeStereo ? 0.2 : 0;
    this.fakeHighGainL.gain.setTargetAtTime(amount, this.ctx.currentTime, 0.02);
    this.fakeHighGainR.gain.setTargetAtTime(-amount, this.ctx.currentTime, 0.02);
    this.fakeLowGainL.gain.setTargetAtTime(-amount * 0.7, this.ctx.currentTime, 0.02);
    this.fakeLowGainR.gain.setTargetAtTime(amount * 0.7, this.ctx.currentTime, 0.02);
  }
}
