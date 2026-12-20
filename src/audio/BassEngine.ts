export class BassEngine {
  private ctx: AudioContext;
  private input: GainNode;
  private output: GainNode;

  private hpfFilter: BiquadFilterNode;
  private bassShelf: BiquadFilterNode;
  private eq60: BiquadFilterNode;
  private eq100: BiquadFilterNode;
  private eq300: BiquadFilterNode;

  private tb1Shelf: BiquadFilterNode;
  private tb1Peak: BiquadFilterNode;
  private tb2Shelf: BiquadFilterNode;
  private tb2Peak: BiquadFilterNode;

  private hpfFrequency = 0;
  private hpfBypass = true;
  private bassBoostGain = 0;
  private bassEq60 = 0;
  private bassEq100 = 0;
  private bassEq300 = 0;
  private trueBass1Hz = 55;
  private trueBass1Strength = 0;
  private trueBass2Hz = 95;
  private trueBass2Strength = 0;

  constructor(ctx: AudioContext) {
    this.ctx = ctx;
    this.input = ctx.createGain();
    this.output = ctx.createGain();

    this.hpfFilter = ctx.createBiquadFilter();
    this.hpfFilter.type = 'highpass';
    this.hpfFilter.Q.value = 0.707;
    this.hpfFilter.frequency.value = 10;

    this.bassShelf = ctx.createBiquadFilter();
    this.bassShelf.type = 'lowshelf';
    this.bassShelf.frequency.value = 90;
    this.bassShelf.gain.value = 0;

    this.eq60 = this.createPeak(60);
    this.eq100 = this.createPeak(100);
    this.eq300 = this.createPeak(300);

    // True Bass 1: low shelf + broad peaking en serie
    this.tb1Shelf = ctx.createBiquadFilter();
    this.tb1Shelf.type = 'lowshelf';
    this.tb1Shelf.frequency.value = 36;
    this.tb1Shelf.Q.value = 0.7;
    this.tb1Shelf.gain.value = 0;

    this.tb1Peak = ctx.createBiquadFilter();
    this.tb1Peak.type = 'peaking';
    this.tb1Peak.frequency.value = 55;
    this.tb1Peak.Q.value = 0.5;
    this.tb1Peak.gain.value = 0;

    // True Bass 2: low shelf + broad peaking en serie
    this.tb2Shelf = ctx.createBiquadFilter();
    this.tb2Shelf.type = 'lowshelf';
    this.tb2Shelf.frequency.value = 62;
    this.tb2Shelf.Q.value = 0.7;
    this.tb2Shelf.gain.value = 0;

    this.tb2Peak = ctx.createBiquadFilter();
    this.tb2Peak.type = 'peaking';
    this.tb2Peak.frequency.value = 95;
    this.tb2Peak.Q.value = 0.5;
    this.tb2Peak.gain.value = 0;

    // Cadena completamente en serie:
    // input → (hpfFilter si no está en bypass) → bassShelf → EQ60 → EQ100 → EQ300 → tb1Shelf → tb1Peak → tb2Shelf → tb2Peak → output
    this.input.connect(this.bassShelf);
    this.bassShelf.connect(this.eq60);
    this.eq60.connect(this.eq100);
    this.eq100.connect(this.eq300);
    this.eq300.connect(this.tb1Shelf);
    this.tb1Shelf.connect(this.tb1Peak);
    this.tb1Peak.connect(this.tb2Shelf);
    this.tb2Shelf.connect(this.tb2Peak);
    this.tb2Peak.connect(this.output);

    this.applyAll();
  }

  public getInputNode(): AudioNode {
    return this.input;
  }

  public connect(destination: AudioNode) {
    this.output.connect(destination);
  }

  public disconnect() {
    this.input.disconnect();
    try {
      this.hpfFilter.disconnect();
    } catch (e) { }
    this.output.disconnect();
  }

  public setHpfCleaner(value: number) {
    this.hpfFrequency = Math.max(0, Math.min(60, value));
    const shouldBypass = this.hpfFrequency === 0;
    const t = this.ctx.currentTime;

    if (shouldBypass !== this.hpfBypass) {
      this.hpfBypass = shouldBypass;

      try { this.input.disconnect(); } catch (e) { }
      try { this.hpfFilter.disconnect(); } catch (e) { }

      if (this.hpfBypass) {
        this.input.connect(this.bassShelf);
      } else {
        this.input.connect(this.hpfFilter);
        this.hpfFilter.connect(this.bassShelf);
      }
    }

    if (!this.hpfBypass) {
      this.hpfFilter.frequency.setTargetAtTime(this.hpfFrequency, t, 0.012);
    }
  }

  public setBassBoost(value: number) {
    this.bassBoostGain = Math.max(0, Math.min(12, value));
    this.bassShelf.gain.setTargetAtTime(this.bassBoostGain, this.ctx.currentTime, 0.012);
  }

  public setBassEq(band: 60 | 100 | 300, db: number) {
    const gain = Math.max(-12, Math.min(12, db));
    if (band === 60) {
      this.bassEq60 = gain;
      this.eq60.gain.setTargetAtTime(gain, this.ctx.currentTime, 0.012);
    } else if (band === 100) {
      this.bassEq100 = gain;
      this.eq100.gain.setTargetAtTime(gain, this.ctx.currentTime, 0.012);
    } else {
      this.bassEq300 = gain;
      this.eq300.gain.setTargetAtTime(gain, this.ctx.currentTime, 0.012);
    }
  }

  public setTrueBassBand(index: 1 | 2, frequency: number, strength: number) {
    const hz = Math.max(30, Math.min(180, frequency));
    const amount = Math.max(0, Math.min(100, strength));
    const normalized = amount / 100;
    const t = this.ctx.currentTime;

    if (index === 1) {
      this.trueBass1Hz = hz;
      this.trueBass1Strength = amount;
      const shelfHz = Math.max(15, hz * 0.65);
      this.tb1Shelf.frequency.setTargetAtTime(shelfHz, t, 0.012);
      this.tb1Shelf.gain.setTargetAtTime(normalized * 6, t, 0.012);
      this.tb1Peak.frequency.setTargetAtTime(hz, t, 0.012);
      this.tb1Peak.gain.setTargetAtTime(normalized * 8, t, 0.012);
    } else {
      this.trueBass2Hz = hz;
      this.trueBass2Strength = amount;
      const shelfHz = Math.max(15, hz * 0.65);
      this.tb2Shelf.frequency.setTargetAtTime(shelfHz, t, 0.012);
      this.tb2Shelf.gain.setTargetAtTime(normalized * 6, t, 0.012);
      this.tb2Peak.frequency.setTargetAtTime(hz, t, 0.012);
      this.tb2Peak.gain.setTargetAtTime(normalized * 8, t, 0.012);
    }
  }

  private createPeak(frequency: number, q = 0.9) {
    const filter = this.ctx.createBiquadFilter();
    filter.type = 'peaking';
    filter.frequency.value = frequency;
    filter.Q.value = q;
    filter.gain.value = 0;
    return filter;
  }

  private applyAll() {
    this.setHpfCleaner(this.hpfFrequency);
    this.setBassBoost(this.bassBoostGain);
    this.setBassEq(60, this.bassEq60);
    this.setBassEq(100, this.bassEq100);
    this.setBassEq(300, this.bassEq300);
    this.setTrueBassBand(1, this.trueBass1Hz, this.trueBass1Strength);
    this.setTrueBassBand(2, this.trueBass2Hz, this.trueBass2Strength);
  }
}
