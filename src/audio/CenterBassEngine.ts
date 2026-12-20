export class CenterBassEngine {
  private ctx: AudioContext;
  private input: GainNode;
  private output: GainNode;
  private splitter: ChannelSplitterNode;
  private merger: ChannelMergerNode;

  private lpL: BiquadFilterNode;
  private lpR: BiquadFilterNode;
  private dryL: GainNode;
  private dryR: GainNode;
  private lLowToL: GainNode;
  private rLowToL: GainNode;
  private lLowToR: GainNode;
  private rLowToR: GainNode;
  private bypassNode: GainNode;

  private crossoverFreq = 0;
  private readonly centerAmount = 0.42;

  constructor(ctx: AudioContext) {
    this.ctx = ctx;
    this.input = ctx.createGain();
    this.output = ctx.createGain();
    this.bypassNode = ctx.createGain();
    this.splitter = ctx.createChannelSplitter(2);
    this.merger = ctx.createChannelMerger(2);

    this.lpL = ctx.createBiquadFilter();
    this.lpL.type = 'lowpass';
    this.lpL.frequency.value = 100;
    this.lpL.Q.value = 0.707;

    this.lpR = ctx.createBiquadFilter();
    this.lpR.type = 'lowpass';
    this.lpR.frequency.value = 100;
    this.lpR.Q.value = 0.707;

    this.dryL = ctx.createGain();
    this.dryL.gain.value = 1;
    this.dryR = ctx.createGain();
    this.dryR.gain.value = 1;

    this.lLowToL = ctx.createGain();
    this.rLowToL = ctx.createGain();
    this.lLowToR = ctx.createGain();
    this.rLowToR = ctx.createGain();
    this.updateCorrectionGain();
  }

  public connect(destination: AudioNode) {
    this.output.connect(destination);
  }

  public getInputNode(): AudioNode {
    return this.input;
  }

  public setCrossoverFreq(hz: number) {
    this.crossoverFreq = hz;
    this.updateRouting();
  }

  private updateCorrectionGain() {
    const a = this.centerAmount;
    this.lLowToL.gain.value = -a;
    this.rLowToL.gain.value = a;
    this.lLowToR.gain.value = a;
    this.rLowToR.gain.value = -a;
  }

  private updateRouting() {
    try { this.input.disconnect(); } catch (e) {}
    try { this.splitter.disconnect(); } catch (e) {}
    try { this.lpL.disconnect(); } catch (e) {}
    try { this.lpR.disconnect(); } catch (e) {}
    try { this.dryL.disconnect(); } catch (e) {}
    try { this.dryR.disconnect(); } catch (e) {}
    try { this.lLowToL.disconnect(); } catch (e) {}
    try { this.rLowToL.disconnect(); } catch (e) {}
    try { this.lLowToR.disconnect(); } catch (e) {}
    try { this.rLowToR.disconnect(); } catch (e) {}
    try { this.merger.disconnect(); } catch (e) {}
    try { this.bypassNode.disconnect(); } catch (e) {}

    if (this.crossoverFreq <= 0) {
      this.input.connect(this.bypassNode);
      this.bypassNode.connect(this.output);
      return;
    }

    const t = this.ctx.currentTime;
    this.lpL.frequency.setTargetAtTime(this.crossoverFreq, t, 0.01);
    this.lpR.frequency.setTargetAtTime(this.crossoverFreq, t, 0.01);

    this.input.connect(this.splitter);

    // Dry full-range stereo path stays intact.
    this.splitter.connect(this.dryL, 0);
    this.splitter.connect(this.dryR, 1);
    this.dryL.connect(this.merger, 0, 0);
    this.dryR.connect(this.merger, 0, 1);

    // Low-frequency crossfeed correction:
    // L = L + amount * (R_low - L_low)
    // R = R + amount * (L_low - R_low)
    this.splitter.connect(this.lpL, 0);
    this.splitter.connect(this.lpR, 1);
    this.lpL.connect(this.lLowToL);
    this.lpR.connect(this.rLowToL);
    this.lpL.connect(this.lLowToR);
    this.lpR.connect(this.rLowToR);
    this.lLowToL.connect(this.merger, 0, 0);
    this.rLowToL.connect(this.merger, 0, 0);
    this.lLowToR.connect(this.merger, 0, 1);
    this.rLowToR.connect(this.merger, 0, 1);

    this.merger.connect(this.output);
  }

  public dispose() {
    try { this.input.disconnect(); } catch (e) {}
    try { this.output.disconnect(); } catch (e) {}
  }
}
