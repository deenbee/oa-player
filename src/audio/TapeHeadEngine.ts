// TapeHeadEngine.ts - Módulo Independiente de Audio para emulación de cabezales de casete

export type TapeHeadId = 'standard' | 'ferrite' | 'misaligned' | 'highend';

export interface TapeHead {
  model: string;
  stereoWidth: number;   // 0.0 a 1.5 (ancho de imagen estéreo)
  clarity: number;       // Factor que afecta al filtro de agudos (highshelf gain)
  wearAmount: number;    // Cantidad de desgaste/desalineación (afecta al comb filtering)
  crosstalk: number;     // Filtrado de un canal al otro
  hissReduction: number; // Factor para reducir el siseo de la cinta (0 a 1)
}

export class TapeHeadEngine {
  private ctx: AudioContext;
  private input: GainNode;
  private output: GainNode;
  private bypassGain: GainNode;
  private wetGain: GainNode;
  private isBypassed: boolean = true;

  // Nodos para procesamiento estéreo y crosstalk
  private splitter: ChannelSplitterNode;
  private merger: ChannelMergerNode;

  private leftDirect: GainNode;
  private rightDirect: GainNode;
  private leftToRight: GainNode;
  private rightToLeft: GainNode;

  // Comb Filtering / Efectos de fase (Cabezal Desalineado)
  private phaseDelayL: DelayNode;
  private phaseDelayR: DelayNode;
  private phaseLfo: OscillatorNode;
  private phaseLfoGain: GainNode;
  private phaseLfoInvert: GainNode;

  // Filtros de Claridad y Dinámica
  private clarityFilter: BiquadFilterNode;
  private dynamicFilter: BiquadFilterNode;

  // Control para interactuar con el hiss del CassetteEngine
  public currentHissReduction: number = 0;

  constructor(context: AudioContext) {
    this.ctx = context;
    this.input = this.ctx.createGain();
    this.output = this.ctx.createGain();

    // Ruteo de bypass
    this.bypassGain = this.ctx.createGain();
    this.wetGain = this.ctx.createGain();

    this.bypassGain.gain.value = 1;
    this.wetGain.gain.value = 0;

    this.input.connect(this.bypassGain);
    this.bypassGain.connect(this.output);
    this.input.connect(this.wetGain);

    // Separar canales para procesar Width y Crosstalk
    this.splitter = this.ctx.createChannelSplitter(2);
    this.wetGain.connect(this.splitter);

    this.leftDirect = this.ctx.createGain();
    this.rightDirect = this.ctx.createGain();
    this.leftToRight = this.ctx.createGain();
    this.rightToLeft = this.ctx.createGain();

    this.splitter.connect(this.leftDirect, 0);
    this.splitter.connect(this.leftToRight, 0);
    this.splitter.connect(this.rightDirect, 1);
    this.splitter.connect(this.rightToLeft, 1);

    this.merger = this.ctx.createChannelMerger(2);

    // Sumadores para cada canal
    const leftSum = this.ctx.createGain();
    const rightSum = this.ctx.createGain();

    this.leftDirect.connect(leftSum);
    this.rightToLeft.connect(leftSum);

    this.rightDirect.connect(rightSum);
    this.leftToRight.connect(rightSum);

    // Efectos de fase y comb filtering (para el cabezal desalineado)
    this.phaseDelayL = this.ctx.createDelay(0.1);
    this.phaseDelayR = this.ctx.createDelay(0.1);

    // Retardo base muy corto para comb filtering (0.5ms)
    this.phaseDelayL.delayTime.value = 0.0005;
    this.phaseDelayR.delayTime.value = 0.0005;

    // LFO muy lento para variar intermitentemente la fase
    this.phaseLfo = this.ctx.createOscillator();
    this.phaseLfo.type = 'sine';
    this.phaseLfo.frequency.value = 0.1; // 0.2 Hz

    this.phaseLfoGain = this.ctx.createGain();
    this.phaseLfoGain.gain.value = 0;

    this.phaseLfoInvert = this.ctx.createGain();
    this.phaseLfoInvert.gain.value = -1; // Invertir fase para el canal derecho

    this.phaseLfo.connect(this.phaseLfoGain);
    this.phaseLfoGain.connect(this.phaseDelayL.delayTime);
    this.phaseLfoGain.connect(this.phaseLfoInvert);
    this.phaseLfoInvert.connect(this.phaseDelayR.delayTime);
    this.phaseLfo.start();

    // Filtros generales de la cadena
    this.clarityFilter = this.ctx.createBiquadFilter();
    this.clarityFilter.type = 'highshelf';
    this.clarityFilter.frequency.value = 8000;

    this.dynamicFilter = this.ctx.createBiquadFilter();
    this.dynamicFilter.type = 'lowpass';
    this.dynamicFilter.frequency.value = 22000;

    // Conectar Canal Izquierdo
    leftSum.connect(this.merger, 0, 0); // Señal seca
    leftSum.connect(this.phaseDelayL);
    this.phaseDelayL.connect(this.merger, 0, 0); // Señal retrasada para comb filtering

    // Conectar Canal Derecho
    rightSum.connect(this.merger, 0, 1);
    rightSum.connect(this.phaseDelayR);
    this.phaseDelayR.connect(this.merger, 0, 1);

    // Aplicar filtros finales antes de la salida
    this.merger.connect(this.clarityFilter);
    this.clarityFilter.connect(this.dynamicFilter);
    this.dynamicFilter.connect(this.output);

    this.setProfile('standard');
  }

  public getInputNode(): AudioNode {
    return this.input;
  }

  public connect(destination: AudioNode) {
    this.output.connect(destination);
  }

  public disconnect() {
    try { this.phaseLfo.stop(); } catch (_) { }
    try { this.phaseLfo.disconnect(); } catch (_) { }
    try { this.phaseLfoGain.disconnect(); } catch (_) { }
    try { this.phaseLfoInvert.disconnect(); } catch (_) { }
    try { this.input.disconnect(); } catch (_) { }
    try { this.bypassGain.disconnect(); } catch (_) { }
    try { this.wetGain.disconnect(); } catch (_) { }
    try { this.splitter.disconnect(); } catch (_) { }
    try { this.leftDirect.disconnect(); } catch (_) { }
    try { this.rightDirect.disconnect(); } catch (_) { }
    try { this.leftToRight.disconnect(); } catch (_) { }
    try { this.rightToLeft.disconnect(); } catch (_) { }
    try { this.phaseDelayL.disconnect(); } catch (_) { }
    try { this.phaseDelayR.disconnect(); } catch (_) { }
    try { this.merger.disconnect(); } catch (_) { }
    try { this.clarityFilter.disconnect(); } catch (_) { }
    try { this.dynamicFilter.disconnect(); } catch (_) { }
    try { this.output.disconnect(); } catch (_) { }
  }

  private getSettingsById(id: TapeHeadId): TapeHead {
    switch (id) {
      case 'standard':
        return {
          model: 'Standard',
          stereoWidth: 1.0,
          clarity: -2.0,
          wearAmount: 0.1,
          crosstalk: 0.12,
          hissReduction: 0.0
        };
      case 'ferrite':
        return {
          model: 'Ferrite',
          stereoWidth: 1.0,
          clarity: 6.0,
          wearAmount: 0.0,
          crosstalk: 0.01,
          hissReduction: 0.7 // Reduce el siseo en un 70%
        };
      case 'misaligned':
        return {
          model: 'Misaligned',
          stereoWidth: 0.85,
          clarity: -3.0,
          wearAmount: 0.8,
          crosstalk: 0.15,
          hissReduction: 0.0
        };
      case 'highend':
        return {
          model: 'High-End',
          stereoWidth: 1.35,
          clarity: 2.0,
          wearAmount: 0.0,
          crosstalk: 0.01,
          hissReduction: 0.2
        };
      default:
        return this.getSettingsById('standard');
    }
  }

  public setProfile(id: TapeHeadId) {
    const s = this.getSettingsById(id);
    const now = this.ctx.currentTime;
    const rampTime = 0.1;

    // Control de Hiss Reduction
    this.currentHissReduction = s.hissReduction;

    // Stereo Width & Crosstalk
    const width = s.stereoWidth;
    const cross = s.crosstalk;

    let directGain = (1 + width) / 2;
    let crossGain = ((1 - width) / 2) + cross;

    if (directGain < 0) directGain = 0;

    this.leftDirect.gain.setTargetAtTime(directGain, now, rampTime);
    this.rightDirect.gain.setTargetAtTime(directGain, now, rampTime);
    this.leftToRight.gain.setTargetAtTime(crossGain, now, rampTime);
    this.rightToLeft.gain.setTargetAtTime(crossGain, now, rampTime);

    // Filtro de Claridad (Agudos)
    this.clarityFilter.gain.setTargetAtTime(s.clarity, now, rampTime);

    // Desgaste / Cabezal Desalineado
    if (s.wearAmount > 0.5) {
      // Activa fluctuaciones de fase y recorta agudos intermitentemente (efecto reducido en ~40%)
      this.phaseLfoGain.gain.setTargetAtTime(0.0004, now, rampTime);
      this.dynamicFilter.frequency.setTargetAtTime(9000, now, rampTime);
    } else {
      // Respuesta limpia
      this.phaseLfoGain.gain.setTargetAtTime(0.00001, now, rampTime);
      this.dynamicFilter.frequency.setTargetAtTime(22000, now, rampTime);
    }
  }

  public setBypass(bypass: boolean) {
    if (this.isBypassed === bypass) return;
    this.isBypassed = bypass;

    if (bypass) {
      this.bypassGain.gain.value = 1;
      this.wetGain.gain.value = 0;
    } else {
      this.bypassGain.gain.value = 0;
      this.wetGain.gain.value = 1;
    }
  }
}
