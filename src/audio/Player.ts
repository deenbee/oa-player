// Monkeypatch document.createElement and window.Audio to ensure all HTML5 audio elements have crossOrigin='anonymous' set at birth.
// This completely bypasses a known Howler + Web Audio CORS silent-output issue under Chromium on Linux.
if (typeof window !== 'undefined' && typeof document !== 'undefined') {
  const originalCreateElement = document.createElement;
  document.createElement = function (this: Document, tagName: string, options?: any): any {
    const element = originalCreateElement.apply(this, arguments as any);
    if (tagName.toLowerCase() === 'audio') {
      element.setAttribute('crossorigin', 'anonymous');
      (element as any).crossOrigin = 'anonymous';
    }
    return element;
  } as any;

  const OriginalAudio = window.Audio;
  window.Audio = function (this: HTMLAudioElement, ...args: any[]) {
    const audio = new (OriginalAudio as any)(...args);
    audio.setAttribute('crossorigin', 'anonymous');
    audio.crossOrigin = 'anonymous';
    return audio;
  } as any;
  window.Audio.prototype = OriginalAudio.prototype;
}

import { Howl, Howler } from 'howler';
import { CartridgeEngine, CartridgeId } from './CartridgeEngine';
import { PreampEngine, PreampId } from './PreampEngine';
import { CassetteEngine, CassetteId } from './CassetteEngine';
import { TapeHeadEngine, TapeHeadId } from './TapeHeadEngine';
import { AeroPhaseWaveform, DtrEngine, TapeSpeed, TapeWidth } from './DtrEngine';
import { StereoEngine } from './StereoEngine';
import { BassEngine } from './BassEngine';
import { CenterBassEngine } from './CenterBassEngine';
import { NaturalDynamicsEngine, NaturalDynamicsGlobalParams } from './NaturalDynamicsEngine';
import { HighsExciter } from './HighsExciter';
import { EqMode, EQ_FREQUENCIES } from '../utils/eqUtils';
import { SutilAmbienceReverb, AMBIENCE_REVERB_DEFAULTS } from './Reverb';
import { VinylFXEngine } from './VinylFXEngine';
import noiseUrl from '../assets/vinyl/noise.wav';
import crackleUrlMC from '../assets/vinyl/crackle_mc.wav';
import crackleUrlMM from '../assets/vinyl/crackle_mm.wav';
import crackleUrlDJ from '../assets/vinyl/crackle_dj.wav';

const CRACKLE_URLS: Record<string, string> = {
  MC: crackleUrlMC,
  MM: crackleUrlMM,
  DJ: crackleUrlDJ,
};

type LatencyMode = 'interactive' | 'playback';
type TextureEffect = 'clean' | 'vinyl' | 'cassette';
type NaturalDynamicsPlacement = 'pre-tone' | 'post-stereo';
type AdvancedBassPlacement = 'pre-texture' | 'post-texture';
type EngineState = {
  sampleRate: number;
  bitDepth: string;
  latencyMode: LatencyMode;
  bufferSize: number;
};

const getStoredTextureEffect = (): TextureEffect => {
  if (typeof localStorage === 'undefined') return 'clean';
  const saved = localStorage.getItem('textureEffect');
  return saved === 'vinyl' || saved === 'cassette' ? saved : 'clean';
};

export class AudioPlayer {
  private sound: Howl | null = null;
  private currentTrack: string | null = null;
  private dspPresetBatchDepth = 0;
  private dspRebuildPending = false;
  private analyser: AnalyserNode | null = null;
  private widenerInput: GainNode | null = null;
  private stereoEngine: StereoEngine | null = null;
  private eqBands: BiquadFilterNode[] = [];
  private oaNatureMusicDepth: number = parseFloat(localStorage.getItem('oaNatureMusicDepth') || '0');
  private oaNatureMusicDepthBands: BiquadFilterNode[] = [];
  private panner: StereoPannerNode | null = null;
  private bassEngine: BassEngine | null = null;
  private centerBassEngine: CenterBassEngine | null = null;
  private naturalDynamicsEngine: NaturalDynamicsEngine | null = null;
  private highsExciter: HighsExciter | null = null;
  private limiter: DynamicsCompressorNode | null = null;
  private agcNode: DynamicsCompressorNode | null = null;
  private agcMakeupNode: GainNode | null = null;
  private agcEnabled: boolean = localStorage.getItem('agcEnabled') === 'true';
  private agcPreEq: boolean = localStorage.getItem('agcPreEq') !== 'false';
  private agcThreshold: number = parseFloat(localStorage.getItem('agcThreshold') || '-12.0');
  private agcKnee: number = parseFloat(localStorage.getItem('agcKnee') || '40.0');
  private agcRatio: number = parseFloat(localStorage.getItem('agcRatio') || '4.0');
  private agcAttack: number = parseFloat(localStorage.getItem('agcAttack') || '0.42');
  private agcRelease: number = parseFloat(localStorage.getItem('agcRelease') || '1.05');
  private sourceGain: GainNode | null = null;
  private duckGain: GainNode | null = null;
  private peakAnalyser: AnalyserNode | null = null;
  private preLimiterAnalyser: AnalyserNode | null = null;
  private sourceAnalyser: AnalyserNode | null = null;
  private makeupGain: GainNode | null = null;
  private masterSourceGainValue: number = 0;
  private masterLimiterEnabled: boolean = true;
  private masterLimiterThresholdValue: number = -6;
  private masterLimiterRatioValue: number = 10;
  private masterLimiterAttackValue: number = 0.002;
  private masterMaximizerActive: boolean = false;
  private eqEnabled = false;
  private eqMode: EqMode = 10;
  private eqGains = new Array(EQ_FREQUENCIES[10].length).fill(0);
  private balance = 0;
  private hpfFrequency = parseFloat(localStorage.getItem('hpfCleaner') || '0');
  private bassBoostGain = 0;
  private bassEq60 = 0;
  private bassEq100 = 0;
  private bassEq300 = 0;
  private trueBassBand1Hz = 55;
  private trueBassBand1Strength = 0;
  private trueBassBand2Hz = 95;
  private trueBassBand2Strength = 0;
  private stereoEnhancement = 0;
  private stereoImage = 0;
  private stereoPhase = 0;
  private stereoDelay = 0;
  private stereoAmbience = 0;
  private fakeStereo = false;
  private centerBassFreq = 0;
  private naturalDynamicsEnabled = false;
  private naturalDynamicsGlobal: NaturalDynamicsGlobalParams = {
    multiplier: 1,
    thresholdDb: -36,
    attackMs: 20,
    releaseMs: 180
  };
  private naturalDynamicsCrossovers = [60, 250, 1000, 4000, 8000];
  private naturalDynamicsIntensities = new Array(6).fill(0);
  private naturalDynamicsPlacement: NaturalDynamicsPlacement = 'pre-tone';
  private advancedBassPlacement: AdvancedBassPlacement = 'post-texture';
  private highsExciterEnabled = false;
  private highsExciterStrength = 0;
  private highsExciterNoEffectBelow = 2000;
  private highsExciterFullEffectAbove = 6000;
  private highsExciterLpf = 22100;
  private highsExciterSwapChannels = false;
  private highsExciterInvertPhase = false;
  private reverbEngine: SutilAmbienceReverb | null = null;
  private reverbEnabled = localStorage.getItem('reverbEnabled') === 'true';
  private reverbMix = parseFloat(localStorage.getItem('reverbMix') || AMBIENCE_REVERB_DEFAULTS.WET_MIX.DEFAULT.toString());
  private reverbSize = parseFloat(localStorage.getItem('reverbSize') || AMBIENCE_REVERB_DEFAULTS.ROOM_SIZE.DEFAULT.toString());
  private reverbDecay = parseFloat(localStorage.getItem('reverbDecay') || AMBIENCE_REVERB_DEFAULTS.DECAY.DEFAULT.toString());
  private reverbDamping = parseFloat(localStorage.getItem('reverbDamping') || AMBIENCE_REVERB_DEFAULTS.DAMPING.DEFAULT.toString());
  private reverbWide = (() => {
    const val = localStorage.getItem('reverbWide');
    if (val === 'true') return 1.0;
    if (val === 'false') return 0.0;
    const parsed = parseFloat(val || '');
    return isNaN(parsed) ? AMBIENCE_REVERB_DEFAULTS.WIDE.DEFAULT : parsed;
  })();
  private textureEffect: TextureEffect = getStoredTextureEffect();
  private vinylSpeed: '33' | '45' = '33';
  private cartridgeEngine: CartridgeEngine | null = null;
  private preampEngine: PreampEngine | null = null;
  private cassetteEngine: CassetteEngine | null = null;
  private tapeHeadEngine: TapeHeadEngine | null = null;
  private dtrEngine: DtrEngine | null = null;

  private currentCartridgeId: CartridgeId = 'green-95';
  private currentPreampId: PreampId = 'digital';
  private currentCassetteId: CassetteId = 'type1';
  private currentCassetteHeadId: TapeHeadId = 'standard';

  private dtrDrive: number = parseFloat(localStorage.getItem('dtrDrive') || '0');
  private dtrTapeHiss: number = parseFloat(localStorage.getItem('dtrTapeHiss') || '0.1');
  private dtrWowFreq: number = parseFloat(localStorage.getItem('dtrWowFreq') || '1.0');
  private dtrWowDepth: number = parseFloat(localStorage.getItem('dtrWowDepth') || '0.05');
  private dtrFlutterFreq: number = parseFloat(localStorage.getItem('dtrFlutterFreq') || '15.0');
  private dtrFlutterDepth: number = parseFloat(localStorage.getItem('dtrFlutterDepth') || '0.05');
  private dtrTapeSpeed: TapeSpeed = (localStorage.getItem('dtrTapeSpeed') as TapeSpeed) || '30ips';
  private dtrTapeWidth: TapeWidth = (localStorage.getItem('dtrTapeWidth') as TapeWidth) || '1/2';
  private dtrAeroPhaseDepth: number = parseFloat(localStorage.getItem('dtrAeroPhaseDepth') || '0');
  private dtrAeroPhaseRate: number = parseFloat(localStorage.getItem('dtrAeroPhaseRate') || '0.35');
  private dtrAeroPhaseWaveform: AeroPhaseWaveform = (localStorage.getItem('dtrAeroPhaseWaveform') as AeroPhaseWaveform) || 'sine';
  private digitalToReelEnabled: boolean = localStorage.getItem('digitalToReelEnabled') !== 'false';
  private pitch432Enabled: boolean = localStorage.getItem('pitch432Enabled') === 'true';

  private textureSource: AudioBufferSourceNode | null = null;
  private textureGain: GainNode | null = null;
  private textureFilter: BiquadFilterNode | null = null;
  private textureMix = 35;
  private vinylFXEngine: VinylFXEngine | null = null;
  private vinylNoiseVol: number = parseFloat(localStorage.getItem('vinylNoiseVol') || '0.3');
  private vinylCrackleVol: number = parseFloat(localStorage.getItem('vinylCrackleVol') || '0.2');
  private vinylClicksPitch: number = parseFloat(localStorage.getItem('vinylClicksPitch') || '150');
  private vinylClicksVol: number = parseFloat(localStorage.getItem('vinylClicksVol') || '0.15');
  private vinylWowRate: number = parseFloat(localStorage.getItem('vinylWowRate') || '0.55');
  private vinylWowDepth: number = parseFloat(localStorage.getItem('vinylWowDepth') || '20');
  private vinylFlutterRate: number = parseFloat(localStorage.getItem('vinylFlutterRate') || '15.0');
  private vinylFlutterDepth: number = parseFloat(localStorage.getItem('vinylFlutterDepth') || '10');
  private vinylModulationEnabled: boolean = localStorage.getItem('vinylModulationEnabled') !== 'false';
  private vinylCrackleType: string = localStorage.getItem('vinylCrackleType') || 'MC';
  private engineState: EngineState = {
    sampleRate: 44100,
    bitDepth: '32',
    latencyMode: 'interactive',
    bufferSize: 512
  };
  private mediaElementSources = new WeakMap<HTMLMediaElement, MediaElementAudioSourceNode>();
  private finalVolume: number = 1.0;
  private finalGainNode: GainNode | null = null;
  private postVolumeSplitter: ChannelSplitterNode | null = null;
  private postVolumeAnalyserL: AnalyserNode | null = null;
  private postVolumeAnalyserR: AnalyserNode | null = null;

  public get currentUrl(): string | null {
    return this.currentTrack;
  }

  // Analizador fino para las luces del ecualizador 3D: el normal junta los graves.
  private eqMeter: AnalyserNode | null = null;
  private eqMeterData = new Float32Array(0);

  /** Fuerza de la música en cada banda del ecualizador, de 0 a 1. */
  public getEqBandLevels(): number[] {
    const meter = this.eqMeter;
    const frequencies = EQ_FREQUENCIES[this.eqMode];
    if (!meter || meter.context !== Howler.ctx) return frequencies.map(() => 0);
    if (this.eqMeterData.length !== meter.frequencyBinCount) this.eqMeterData = new Float32Array(meter.frequencyBinCount);
    const data = this.eqMeterData;
    meter.getFloatFrequencyData(data);
    const binHz = meter.context.sampleRate / meter.fftSize;
    const reach = Math.sqrt(frequencies[1] / frequencies[0]);
    return frequencies.map((frequency) => {
      const from = Math.max(1, Math.round(frequency / reach / binHz));
      const to = Math.min(data.length - 1, Math.max(from, Math.round((frequency * reach) / binHz) - 1));
      let peak = -Infinity;
      for (let bin = from; bin <= to; bin += 1) peak = Math.max(peak, data[bin]);
      // La música pierde fuerza hacia los agudos: 3 dB por octava los equilibran.
      const level = (peak + 3 * Math.log2(frequency / 1000) + 65) / 45;
      return Number.isFinite(level) ? Math.round(Math.min(1, Math.max(0, level)) * 100) / 100 : 0;
    });
  }

  public getAnalyser(): AnalyserNode | null {
    if (!Howler.ctx) return null;
    try {
      if (!this.analyser || this.analyser.context !== Howler.ctx) {
        this.analyser = Howler.ctx.createAnalyser();
        this.analyser.fftSize = 1024;
      }
      return this.analyser;
    } catch (e) {
      return null;
    }
  }

  public toggleEQ(enabled: boolean) {
    this.eqEnabled = enabled;
    this.eqBands.forEach((band, index) => {
      band.gain.value = enabled ? this.eqGains[index] : 0;
    });
  }

  public setEQBand(index: number, gain: number) {
    this.eqGains[index] = gain;
    if (this.eqBands[index]) {
      this.eqBands[index].gain.value = this.eqEnabled ? gain : 0;
    }
  }

  public getEQGains(): number[] { return [...this.eqGains]; }

  public beginDspPresetBatch() {
    this.dspPresetBatchDepth += 1;
  }

  public endDspPresetBatch() {
    if (this.dspPresetBatchDepth > 0) {
      this.dspPresetBatchDepth -= 1;
    }

    if (this.dspPresetBatchDepth === 0 && this.dspRebuildPending) {
      this.rebuildDspChain();
    }
  }

  public flushDspPresetBatch() {
    this.dspPresetBatchDepth = 0;
    if (this.dspRebuildPending) {
      this.rebuildDspChain();
    }
  }

  private requestDspChainRebuild() {
    if (!Howler.ctx || !this.limiter) return;

    if (this.dspPresetBatchDepth > 0) {
      this.dspRebuildPending = true;
      return;
    }

    this.rebuildDspChain();
  }

  private rebuildDspChain() {
    this.dspRebuildPending = false;
    if (!Howler.ctx || !this.limiter) return;
    this.ensureDspChain(true);
    this.connectCurrentSoundToDsp();
    this.startTextureNoise();
  }

  public setEQMode(mode: EqMode, gains?: number[]) {
    this.eqMode = mode;
    this.eqGains = this.normalizeEQGains(gains || this.eqGains, EQ_FREQUENCIES[mode].length);
    this.requestDspChainRebuild();
  }

  public setBalance(value: number) {
    this.balance = Math.max(-1, Math.min(1, value));
    if (this.panner) {
      this.panner.pan.value = this.balance;
    }
  }

  public setOaNatureMusicDepth(value: number) {
    this.oaNatureMusicDepth = Math.max(0, Math.min(100, value));
    if (this.oaNatureMusicDepthBands && this.oaNatureMusicDepthBands.length === 2 && Howler.ctx) {
      const reductionDb = -15 * (this.oaNatureMusicDepth / 100);
      this.oaNatureMusicDepthBands[0].gain.setTargetAtTime(reductionDb, Howler.ctx.currentTime, 0.05);
      this.oaNatureMusicDepthBands[1].gain.setTargetAtTime(reductionDb, Howler.ctx.currentTime, 0.05);
    }
  }

  public setHpfCleaner(value: number) {
    this.hpfFrequency = Math.max(0, Math.min(60, value));
    this.bassEngine?.setHpfCleaner(this.hpfFrequency);
  }

  public setBassBoost(value: number) {
    this.bassBoostGain = Math.max(0, Math.min(12, value));
    this.bassEngine?.setBassBoost(this.bassBoostGain);
  }

  public setBassEq60(value: number) {
    this.bassEq60 = Math.max(-12, Math.min(12, value));
    this.bassEngine?.setBassEq(60, this.bassEq60);
  }

  public setBassEq100(value: number) {
    this.bassEq100 = Math.max(-12, Math.min(12, value));
    this.bassEngine?.setBassEq(100, this.bassEq100);
  }

  public setBassEq300(value: number) {
    this.bassEq300 = Math.max(-12, Math.min(12, value));
    this.bassEngine?.setBassEq(300, this.bassEq300);
  }

  public setTrueBassBand1(frequency: number, strength: number) {
    this.trueBassBand1Hz = Math.max(30, Math.min(180, frequency));
    this.trueBassBand1Strength = Math.max(0, Math.min(100, strength));
    this.bassEngine?.setTrueBassBand(1, this.trueBassBand1Hz, this.trueBassBand1Strength);
  }

  public setTrueBassBand2(frequency: number, strength: number) {
    this.trueBassBand2Hz = Math.max(30, Math.min(180, frequency));
    this.trueBassBand2Strength = Math.max(0, Math.min(100, strength));
    this.bassEngine?.setTrueBassBand(2, this.trueBassBand2Hz, this.trueBassBand2Strength);
  }

  public setStereoEnhancement(value: number) {
    this.stereoEnhancement = Math.max(0, Math.min(100, value));
    this.updateStereoWidth();
  }

  public setStereoImage(value: number) {
    this.stereoImage = Math.max(-100, Math.min(100, value));
    this.stereoEngine?.setStereoImage(this.stereoImage / 100);
  }

  public setCenterBassFreq(value: number) {
    this.centerBassFreq = Math.max(0, Math.min(300, value));
    this.centerBassEngine?.setCrossoverFreq(this.centerBassFreq);
  }

  public setNaturalDynamicsEnabled(enabled: boolean) {
    this.naturalDynamicsEnabled = enabled;
    this.naturalDynamicsEngine?.setEnabled(enabled);
  }

  public setNaturalDynamicsGlobal(params: Partial<NaturalDynamicsGlobalParams>) {
    this.naturalDynamicsGlobal = {
      multiplier: Math.max(1, Math.min(4, params.multiplier ?? this.naturalDynamicsGlobal.multiplier)),
      thresholdDb: Math.max(-60, Math.min(-12, params.thresholdDb ?? this.naturalDynamicsGlobal.thresholdDb)),
      attackMs: Math.max(1, Math.min(200, params.attackMs ?? this.naturalDynamicsGlobal.attackMs)),
      releaseMs: Math.max(20, Math.min(1000, params.releaseMs ?? this.naturalDynamicsGlobal.releaseMs))
    };
    this.naturalDynamicsEngine?.setGlobal(this.naturalDynamicsGlobal);
  }

  public setNaturalDynamicsCrossovers(crossovers: number[]) {
    this.naturalDynamicsCrossovers = crossovers.slice(0, 5);
    this.naturalDynamicsEngine?.setCrossovers(this.naturalDynamicsCrossovers);
  }

  public setNaturalDynamicsBandIntensity(index: number, value: number) {
    if (index < 0 || index >= this.naturalDynamicsIntensities.length) return;
    this.naturalDynamicsIntensities[index] = Math.max(0, Math.min(100, value));
    this.naturalDynamicsEngine?.setBandIntensity(index, this.naturalDynamicsIntensities[index]);
  }

  public setNaturalDynamicsPlacement(placement: NaturalDynamicsPlacement) {
    if (this.naturalDynamicsPlacement === placement) return;
    this.naturalDynamicsPlacement = placement;
    this.requestDspChainRebuild();
  }

  public toggleAGC(enabled: boolean) {
    this.agcEnabled = enabled;
    localStorage.setItem('agcEnabled', enabled.toString());
    this.requestDspChainRebuild();
  }

  public setAgcPreEq(preEq: boolean) {
    this.agcPreEq = preEq;
    localStorage.setItem('agcPreEq', preEq.toString());
    this.requestDspChainRebuild();
  }

  public updateAgcParams(threshold: number, knee: number, ratio: number, attack: number, release: number) {
    this.agcThreshold = threshold;
    this.agcKnee = knee;
    this.agcRatio = ratio;
    this.agcAttack = attack;
    this.agcRelease = release;

    localStorage.setItem('agcThreshold', threshold.toString());
    localStorage.setItem('agcKnee', knee.toString());
    localStorage.setItem('agcRatio', ratio.toString());
    localStorage.setItem('agcAttack', attack.toString());
    localStorage.setItem('agcRelease', release.toString());

    if (this.agcNode) {
      const ctx = Howler.ctx!;
      this.agcNode.threshold.setValueAtTime(threshold, ctx.currentTime);
      this.agcNode.knee.setValueAtTime(knee, ctx.currentTime);
      this.agcNode.ratio.setValueAtTime(ratio, ctx.currentTime);
      this.agcNode.attack.setValueAtTime(attack, ctx.currentTime);
      this.agcNode.release.setValueAtTime(release, ctx.currentTime);

      if (this.agcMakeupNode) {
        const makeupDb = -threshold * (1 - 1 / ratio);
        const makeupLinear = Math.pow(10, makeupDb / 20);
        this.agcMakeupNode.gain.setValueAtTime(makeupLinear, ctx.currentTime);
      }
    }
  }

  public getAgcParams() {
    return {
      enabled: this.agcEnabled,
      preEq: this.agcPreEq,
      threshold: this.agcThreshold,
      knee: this.agcKnee,
      ratio: this.agcRatio,
      attack: this.agcAttack,
      release: this.agcRelease
    };
  }

  public toggleReverb(enabled: boolean) {
    this.reverbEnabled = enabled;
    localStorage.setItem('reverbEnabled', enabled.toString());
    this.requestDspChainRebuild();
  }

  public setReverbMix(mix: number) {
    this.reverbMix = mix;
    this.reverbEngine?.setMix(mix);
  }

  public setReverbSize(size: number) {
    this.reverbSize = size;
    this.reverbEngine?.setRoomSize(size);
  }

  public setReverbDecay(decay: number) {
    this.reverbDecay = decay;
    this.reverbEngine?.setDecay(decay);
  }

  public setReverbDamping(damping: number) {
    this.reverbDamping = damping;
    this.reverbEngine?.setDamping(damping);
  }

  public setReverbWide(wide: number) {
    this.reverbWide = wide;
    this.reverbEngine?.setWide(wide);
  }

  public getReverbParams() {
    return {
      enabled: this.reverbEnabled,
      mix: this.reverbMix,
      size: this.reverbSize,
      decay: this.reverbDecay,
      damping: this.reverbDamping,
      wide: this.reverbWide
    };
  }

  public setAdvancedBassPlacement(placement: AdvancedBassPlacement) {
    if (this.advancedBassPlacement === placement) return;
    this.advancedBassPlacement = placement;
    this.requestDspChainRebuild();
  }

  public getNaturalDynamicsActivityLevels(): number[] {
    return this.naturalDynamicsEngine?.getActivityLevels() || new Array(6).fill(0);
  }

  public setHighsExciterEnabled(enabled: boolean) {
    this.highsExciterEnabled = enabled;
    this.highsExciter?.setBypass(!enabled);
  }

  public setHighsExciterStrength(db: number) {
    this.highsExciterStrength = Math.max(-190.0, Math.min(4.0, db));
    this.highsExciter?.setEffectStrength(this.highsExciterStrength);
  }

  public setHighsExciterFrequencies(noEffectBelow: number, fullEffectAbove: number) {
    this.highsExciterNoEffectBelow = Math.max(2000, Math.min(20000, noEffectBelow));
    this.highsExciterFullEffectAbove = Math.max(2000, Math.min(20000, fullEffectAbove));
    this.highsExciter?.setFrequencies(this.highsExciterNoEffectBelow, this.highsExciterFullEffectAbove);
  }

  public setHighsExciterLpf(freq: number) {
    this.highsExciterLpf = freq;
    this.highsExciter?.setLpfCutoff(freq);
  }

  public setHighsExciterSwapChannels(enabled: boolean) {
    this.highsExciterSwapChannels = enabled;
    this.highsExciter?.setSwapChannels(enabled);
  }

  public setHighsExciterInvertPhase(enabled: boolean) {
    this.highsExciterInvertPhase = enabled;
    this.highsExciter?.setInvertPhase(enabled);
  }

  public setStereoPhase(value: number) {
    this.stereoPhase = Math.max(-40, Math.min(40, value));
    this.stereoEngine?.setStereoPhase(this.stereoPhase / 100);
  }

  public setStereoDelay(value: number) {
    this.stereoDelay = Math.max(-30, Math.min(30, value));
    this.stereoEngine?.setStereoDelay(this.stereoDelay);
  }

  public setStereoAmbience(value: number) {
    this.stereoAmbience = Math.max(0, Math.min(100, value));
    this.stereoEngine?.setStereoReverb(this.stereoAmbience);
  }

  public setFakeStereo(active: boolean) {
    this.fakeStereo = active;
    this.stereoEngine?.setFakeStereo(active);
  }

  public setTextureEffect(effect: TextureEffect) {
    this.textureEffect = effect;
    this.stopTextureNoise();
    if (this.sound?.playing()) {
      this.startTextureNoise();
    }
    if (this.cartridgeEngine) {
      this.cartridgeEngine.setBypass(effect !== 'vinyl');
    }
    if (this.preampEngine) {
      this.preampEngine.setBypass(effect !== 'vinyl');
    }
    if (this.cassetteEngine) {
      this.cassetteEngine.setBypass(effect !== 'cassette');
    }
    if (this.tapeHeadEngine) {
      this.tapeHeadEngine.setBypass(effect !== 'cassette');
    }
  }

  public setVinylSpeed(speed: '33' | '45') {
    this.vinylSpeed = speed;
    if (this.textureEffect === 'vinyl' && this.sound?.playing()) {
      this.stopTextureNoise();
      this.startTextureNoise();
    }
    if (this.preampEngine) {
      this.preampEngine.setVinylSpeed(speed);
    }
  }

  public setCartridgeProfile(id: CartridgeId) {
    this.currentCartridgeId = id;
    if (this.cartridgeEngine) {
      this.cartridgeEngine.setProfile(id);
    }
  }

  public setPreampProfile(id: PreampId) {
    this.currentPreampId = id;
    if (this.preampEngine) {
      this.preampEngine.setProfile(id);
    }
  }

  public setCassetteProfile(id: CassetteId) {
    this.currentCassetteId = id;
    if (this.cassetteEngine) {
      this.cassetteEngine.setProfile(id);
    }
  }

  public setCassetteHeadProfile(id: TapeHeadId) {
    this.currentCassetteHeadId = id;
    if (this.tapeHeadEngine) {
      this.tapeHeadEngine.setProfile(id);
      if (this.cassetteEngine) {
        this.cassetteEngine.setHissReduction(this.tapeHeadEngine.currentHissReduction);
      }
    }
  }

  public setTextureMix(value: number) {
    this.textureMix = Math.max(0, Math.min(100, value));
    if (this.textureGain) {
      this.textureGain.gain.value = this.getTextureGainValue();
    }
  }

  public setVinylNoiseVolume(vol: number) {
    this.vinylNoiseVol = Math.max(0, Math.min(1, vol));
    if (this.vinylFXEngine) {
      this.vinylFXEngine.setNoiseVolume(this.vinylNoiseVol);
    }
  }

  public setVinylCrackleVolume(vol: number) {
    this.vinylCrackleVol = Math.max(0, Math.min(1, vol));
    if (this.vinylFXEngine) {
      this.vinylFXEngine.setCrackleVolume(this.vinylCrackleVol);
    }
  }

  public setVinylClicksVolume(vol: number) {
    this.vinylClicksVol = Math.max(0, Math.min(1, vol));
    if (this.vinylFXEngine) {
      this.vinylFXEngine.setClicksVolume(this.vinylClicksVol);
    }
  }

  // --- NUEVO MÉTODO PARA CONTROLAR EL PITCH DESDE EL MAESTRO ---
  public setVinylClicksPitch(pitchValue: number) {
    this.vinylClicksPitch = pitchValue;
    if (this.vinylFXEngine) {
      this.vinylFXEngine.setClicksPitch(pitchValue);
    }
  }

  public setVinylWowRate(rate: number) {
    this.vinylWowRate = rate;
    if (this.preampEngine) {
      this.preampEngine.setWowRate(rate);
    }
  }

  public setVinylWowDepth(depth: number) {
    this.vinylWowDepth = depth;
    if (this.preampEngine) {
      this.preampEngine.setWowDepth(this.vinylModulationEnabled ? depth : 0);
    }
  }

  public setVinylFlutterRate(rate: number) {
    this.vinylFlutterRate = rate;
    if (this.preampEngine) {
      this.preampEngine.setFlutterRate(rate);
    }
  }

  public setVinylFlutterDepth(depth: number) {
    this.vinylFlutterDepth = depth;
    if (this.preampEngine) {
      this.preampEngine.setFlutterDepth(this.vinylModulationEnabled ? depth : 0);
    }
  }

  public setVinylModulationEnabled(enabled: boolean) {
    this.vinylModulationEnabled = enabled;
    if (this.preampEngine) {
      this.preampEngine.setWowDepth(enabled ? this.vinylWowDepth : 0);
      this.preampEngine.setFlutterDepth(enabled ? this.vinylFlutterDepth : 0);
    }
  }

  public getVinylCrackleType(): string {
    return this.vinylCrackleType;
  }

  // --- Pitch Shifter 432Hz ---
  public setPitch432Enabled(enabled: boolean) {
    this.pitch432Enabled = enabled;
    const rate = enabled ? (432.0 / 440.0) : 1.0;
    if (this.sound) {
      this.sound.rate(rate);
      const isHtml5 = (this.sound as any)._html5;
      if (isHtml5) {
        const node = (this.sound as any)._sounds?.[0]?._node;
        if (node && node instanceof window.HTMLMediaElement) {
          node.preservesPitch = false;
          (node as any).mozPreservesPitch = false;
          (node as any).webkitPreservesPitch = false;
        }
      }
    }
  }

  // --- DTR Methods ---
  public setDtrDrive(value: number) {
    this.dtrDrive = value;
    if (this.dtrEngine) this.dtrEngine.setDrive(value);
  }

  public setDtrTapeHiss(value: number) {
    this.dtrTapeHiss = value;
    if (this.dtrEngine) this.dtrEngine.setTapeHiss(value);
  }

  public setDtrWowFreq(value: number) {
    this.dtrWowFreq = value;
    if (this.dtrEngine) this.dtrEngine.setWowFreq(value);
  }

  public setDtrWowDepth(value: number) {
    this.dtrWowDepth = value;
    if (this.dtrEngine) this.dtrEngine.setWowDepth(value);
  }

  public setDtrFlutterFreq(value: number) {
    this.dtrFlutterFreq = value;
    if (this.dtrEngine) this.dtrEngine.setFlutterFreq(value);
  }

  public setDtrFlutterDepth(value: number) {
    this.dtrFlutterDepth = value;
    if (this.dtrEngine) this.dtrEngine.setFlutterDepth(value);
  }

  public setDtrTapeSpeed(speed: TapeSpeed) {
    this.dtrTapeSpeed = speed;
    if (this.dtrEngine) this.dtrEngine.setTapeSpeed(speed);
  }

  public setDtrTapeWidth(width: TapeWidth) {
    this.dtrTapeWidth = width;
    if (this.dtrEngine) this.dtrEngine.setTapeWidth(width);
  }

  public setDtrAeroPhaseDepth(value: number) {
    this.dtrAeroPhaseDepth = value;
    if (this.dtrEngine) this.dtrEngine.setAeroPhaseDepth(value);
  }

  public setDtrAeroPhaseRate(value: number) {
    this.dtrAeroPhaseRate = value;
    if (this.dtrEngine) this.dtrEngine.setAeroPhaseRate(value);
  }

  public setDtrAeroPhaseWaveform(value: AeroPhaseWaveform) {
    this.dtrAeroPhaseWaveform = value;
    if (this.dtrEngine) this.dtrEngine.setAeroPhaseWaveform(value);
  }

  public setDigitalToReelEnabled(enabled: boolean) {
    this.digitalToReelEnabled = enabled;
    if (this.dtrEngine) this.dtrEngine.setBypass(!enabled);
  }

  public setVinylCrackleType(type: string) {
    this.vinylCrackleType = type;
    localStorage.setItem('vinylCrackleType', type);
    const url = CRACKLE_URLS[type] || crackleUrlMC;
    if (this.vinylFXEngine) {
      this.vinylFXEngine.setCrackleType(url);
    }
  }

  private getTextureGainValue() {
    const maxGain = this.textureEffect === 'vinyl' ? 0.72 : 0.09;
    return maxGain * (this.textureMix / 100);
  }

  private updateStereoWidth() {
    this.stereoEngine?.setStereoBoost(1 + (this.stereoEnhancement / 100));
  }

  public updateSourceGain(dbValue: number) {
    this.masterSourceGainValue = dbValue;
    if (this.sourceGain && Howler.ctx) {
      const gain = Math.pow(10, dbValue / 20);
      this.sourceGain.gain.setTargetAtTime(gain, Howler.ctx.currentTime, 0.01);
    }
  }

  public duckSourceGain() {
    if (!this.duckGain || !Howler.ctx) return;
    const ctx = Howler.ctx;
    const now = ctx.currentTime;
    const currentGain = this.duckGain.gain.value;
    const targetGain = currentGain * 0.15;
    const restoreGain = currentGain;

    this.duckGain.gain.cancelScheduledValues(now);
    this.duckGain.gain.setValueAtTime(currentGain, now);
    this.duckGain.gain.linearRampToValueAtTime(targetGain, now + 0.5);
    this.duckGain.gain.setValueAtTime(targetGain, now + 4.0);
    this.duckGain.gain.linearRampToValueAtTime(restoreGain, now + 4.5);
  }

  public setLimiterEnabled(enabled: boolean) {
    this.masterLimiterEnabled = enabled;
    this.updateLimiterThreshold(this.masterLimiterThresholdValue, this.masterMaximizerActive);
    this.updateLimiterParams(this.masterLimiterRatioValue, this.masterLimiterAttackValue);
  }

  public updateLimiterThreshold(dbValue: number, maximizerActive: boolean) {
    this.masterLimiterThresholdValue = dbValue;
    this.masterMaximizerActive = maximizerActive;
    if (this.limiter && this.makeupGain && Howler.ctx) {
      if (this.masterLimiterEnabled) {
        this.limiter.threshold.setTargetAtTime(dbValue, Howler.ctx.currentTime, 0.01);
        if (maximizerActive) {
          const compensation = Math.pow(10, Math.abs(dbValue) / 20);
          this.makeupGain.gain.setTargetAtTime(compensation, Howler.ctx.currentTime, 0.01);
        } else {
          this.makeupGain.gain.setTargetAtTime(1, Howler.ctx.currentTime, 0.01);
        }
      } else {
        this.limiter.threshold.setTargetAtTime(0, Howler.ctx.currentTime, 0.01);
        this.makeupGain.gain.setTargetAtTime(1, Howler.ctx.currentTime, 0.01);
      }
    }
  }

  public updateLimiterParams(ratio: number, attack: number) {
    this.masterLimiterRatioValue = ratio;
    this.masterLimiterAttackValue = attack;
    if (this.limiter && Howler.ctx) {
      if (this.masterLimiterEnabled) {
        this.limiter.ratio.setTargetAtTime(ratio, Howler.ctx.currentTime, 0.01);
        this.limiter.attack.setTargetAtTime(attack, Howler.ctx.currentTime, 0.01);
      } else {
        this.limiter.ratio.setTargetAtTime(1, Howler.ctx.currentTime, 0.01);
        this.limiter.attack.setTargetAtTime(0, Howler.ctx.currentTime, 0.01);
      }
    }
  }

  public getPeakLevel(): number {
    if (!this.peakAnalyser) return -100;
    const fftSize = this.peakAnalyser.fftSize;
    const dataArray = new Float32Array(fftSize);
    this.peakAnalyser.getFloatTimeDomainData(dataArray);

    let maxAmplitude = 0;
    for (let i = 0; i < dataArray.length; i++) {
      const amplitude = Math.abs(dataArray[i]);
      if (amplitude > maxAmplitude) maxAmplitude = amplitude;
    }

    // Convert to dB, avoid -Infinity and small noise
    if (maxAmplitude < 0.000001) return -100;
    return 20 * Math.log10(maxAmplitude);
  }

  public getPreLimiterPeakLevel(): number {
    const node = this.masterLimiterEnabled ? this.peakAnalyser : this.preLimiterAnalyser;
    if (!node) return -100;
    const fftSize = node.fftSize;
    const dataArray = new Float32Array(fftSize);
    node.getFloatTimeDomainData(dataArray);

    let maxAmplitude = 0;
    for (let i = 0; i < dataArray.length; i++) {
      const amplitude = Math.abs(dataArray[i]);
      if (amplitude > maxAmplitude) maxAmplitude = amplitude;
    }

    if (maxAmplitude < 0.000001) return -100;
    return 20 * Math.log10(maxAmplitude);
  }

  public getSourcePeakLevel(): number {
    if (!this.sourceAnalyser) return -100;
    const fftSize = this.sourceAnalyser.fftSize;
    const dataArray = new Float32Array(fftSize);
    this.sourceAnalyser.getFloatTimeDomainData(dataArray);

    let maxAmplitude = 0;
    for (let i = 0; i < dataArray.length; i++) {
      const amplitude = Math.abs(dataArray[i]);
      if (amplitude > maxAmplitude) maxAmplitude = amplitude;
    }

    if (maxAmplitude < 0.000001) return -100;
    return 20 * Math.log10(maxAmplitude);
  }

  public getPostVolumePeakLevels(): { left: number; right: number } {
    if (!this.postVolumeAnalyserL || !this.postVolumeAnalyserR) return { left: -100, right: -100 };

    const readAnalyser = (analyser: AnalyserNode): number => {
      const data = new Float32Array(analyser.fftSize);
      analyser.getFloatTimeDomainData(data);
      let peak = 0;
      for (let i = 0; i < data.length; i++) {
        const v = Math.abs(data[i]);
        if (v > peak) peak = v;
      }
      return peak < 0.000001 ? -100 : 20 * Math.log10(peak);
    };

    return { left: readAnalyser(this.postVolumeAnalyserL), right: readAnalyser(this.postVolumeAnalyserR) };
  }

  public getStereoVisualizationData(): { spectrum: number[]; left: number[]; right: number[]; sampleRate: number } | null {
    const analyser = this.getAnalyser();
    if (!analyser || !this.postVolumeAnalyserL || !this.postVolumeAnalyserR || !Howler.ctx) return null;

    const spectrumData = new Uint8Array(analyser.frequencyBinCount);
    const leftData = new Float32Array(this.postVolumeAnalyserL.fftSize);
    const rightData = new Float32Array(this.postVolumeAnalyserR.fftSize);

    analyser.getByteFrequencyData(spectrumData);
    this.postVolumeAnalyserL.getFloatTimeDomainData(leftData);
    this.postVolumeAnalyserR.getFloatTimeDomainData(rightData);

    const scopeSize = Math.min(256, leftData.length, rightData.length);
    const step = Math.max(1, Math.floor(leftData.length / scopeSize));
    const left: number[] = [];
    const right: number[] = [];

    for (let i = 0; i < scopeSize; i++) {
      left.push(leftData[i * step] || 0);
      right.push(rightData[i * step] || 0);
    }

    return {
      spectrum: Array.from(spectrumData),
      left,
      right,
      sampleRate: Howler.ctx.sampleRate
    };
  }

  public getEQLevels(): number[] {
    const frequencies = EQ_FREQUENCIES[this.eqMode];
    if (!this.analyser || !Howler.ctx) return new Array(frequencies.length).fill(0);
    const dataArray = new Uint8Array(this.analyser.frequencyBinCount);
    this.analyser.getByteFrequencyData(dataArray);
    const nyquist = Howler.ctx.sampleRate / 2;
    return frequencies.map(frequency => {
      const idx = Math.round((frequency / nyquist) * dataArray.length);
      return (dataArray[Math.max(0, Math.min(dataArray.length - 1, idx))] || 0) / 255;
    });
  }

  private normalizeEQGains(gains: number[], length: number) {
    return Array.from({ length }, (_, index) => Math.max(-12, Math.min(12, gains[index] ?? 0)));
  }

  public onEnd: (() => void) | null = null;

  private getLatencyHint(latencyMode: LatencyMode, bufferSize: number): AudioContextLatencyCategory | number {
    if (latencyMode === 'playback') return 'playback';
    const bufferLatency = bufferSize / this.engineState.sampleRate;
    return Math.max(0.004, Math.min(bufferLatency, 0.05));
  }

  private createAudioContext() {
    const AudioContextCtor = window.AudioContext || (window as any).webkitAudioContext;
    if (!AudioContextCtor) return;

    const ctx = new AudioContextCtor({
      sampleRate: this.engineState.sampleRate,
      latencyHint: this.getLatencyHint(this.engineState.latencyMode, this.engineState.bufferSize)
    });

    Howler.ctx = ctx;
    // Al crear el primer sonido, Howler cierra el contexto y abre otro si no va a
    // 44100 Hz (un arreglo para móviles antiguos). Aquí perdería la frecuencia y la
    // latencia elegidas y cortaría la carga del efecto de vinilo.
    (Howler as any)._mobileUnloaded = true;

    // Asegurar que Tone.js use el mismo contexto (si se utiliza en el futuro o está expuesto globalmente)
    if ((window as any).Tone) {
      (window as any).Tone.setContext(ctx);
    } else {
      (window as any).Tone = { context: ctx };
    }

    if (!Howler.masterGain) {
      Howler.masterGain = ctx.createGain();
    } else {
      try { Howler.masterGain.disconnect(); } catch (e) { }
    }

    // Fijamos el volumen de Howler (el reproductor base) al máximo (1.0).
    // Esto asegura que la señal siempre entra a los preamps con la misma fuerza (Headroom constante).
    Howler.volume(1.0);
    Howler.masterGain.gain.setValueAtTime(1.0, ctx.currentTime);

    this.resetDspNodes();
  }

  private resetDspNodes() {
    this.analyser = null;
    this.peakAnalyser = null;
    this.sourceGain = null;
    this.duckGain = null;
    this.makeupGain = null;
    this.widenerInput = null;
    if (this.stereoEngine) {
      try { this.stereoEngine.disconnect(); } catch (e) { }
      this.stereoEngine = null;
    }
    this.eqBands.forEach(band => { try { band.disconnect(); } catch (e) { } });
    this.eqBands = [];
    this.oaNatureMusicDepthBands.forEach(band => { try { band.disconnect(); } catch (e) { } });
    this.oaNatureMusicDepthBands = [];
    this.panner = null;
    if (this.bassEngine) {
      try { this.bassEngine.disconnect(); } catch (e) { }
      this.bassEngine = null;
    }
    if (this.centerBassEngine) {
      try { this.centerBassEngine.dispose(); } catch (e) { }
      this.centerBassEngine = null;
    }
    if (this.naturalDynamicsEngine) {
      try { this.naturalDynamicsEngine.disconnect(); } catch (e) { }
      this.naturalDynamicsEngine = null;
    }
    if (this.highsExciter) {
      try { this.highsExciter.disconnect(); } catch (e) { }
      this.highsExciter = null;
    }
    if (this.reverbEngine) {
      try { this.reverbEngine.disconnect(); } catch (e) { }
      this.reverbEngine = null;
    }
    this.limiter = null;
    if (this.agcNode) {
      try { this.agcNode.disconnect(); } catch (e) { }
      this.agcNode = null;
    }
    if (this.agcMakeupNode) {
      try { this.agcMakeupNode.disconnect(); } catch (e) { }
      this.agcMakeupNode = null;
    }
    if (this.cartridgeEngine) {
      try { this.cartridgeEngine.disconnect(); } catch (e) { }
      this.cartridgeEngine = null;
    }
    if (this.preampEngine) {
      try { this.preampEngine.disconnect(); } catch (e) { }
      this.preampEngine = null;
    }
    if (this.cassetteEngine) {
      try { this.cassetteEngine.disconnect(); } catch (e) { }
      this.cassetteEngine = null;
    }
    if (this.tapeHeadEngine) {
      try { this.tapeHeadEngine.disconnect(); } catch (e) { }
      this.tapeHeadEngine = null;
    }
    if (this.postVolumeAnalyserL) {
      try { this.postVolumeAnalyserL.disconnect(); } catch (e) { }
      this.postVolumeAnalyserL = null;
    }
    if (this.postVolumeAnalyserR) {
      try { this.postVolumeAnalyserR.disconnect(); } catch (e) { }
      this.postVolumeAnalyserR = null;
    }
    if (this.sourceAnalyser) {
      try { this.sourceAnalyser.disconnect(); } catch (e) { }
      this.sourceAnalyser = null;
    }
    if (this.postVolumeSplitter) {
      try { this.postVolumeSplitter.disconnect(); } catch (e) { }
      this.postVolumeSplitter = null;
    }
    if (this.finalGainNode) {
      try { this.finalGainNode.disconnect(); } catch (e) { }
      this.finalGainNode = null;
    }
    if (this.vinylFXEngine) {
      if (!Howler.ctx || this.vinylFXEngine.getContext() !== Howler.ctx) {
        try { this.vinylFXEngine.stop(); } catch (e) { }
        this.vinylFXEngine = null;
      } else {
        try { this.vinylFXEngine.stop(); } catch (e) { }
      }
    }
    this.stopTextureNoise();
  }

  private createNoiseBuffer(ctx: AudioContext, effect: TextureEffect) {
    const length = ctx.sampleRate * 4;
    const buffer = ctx.createBuffer(2, length, ctx.sampleRate);
    const dataL = buffer.getChannelData(0);
    const dataR = buffer.getChannelData(1);

    let lastL = 0;
    let lastR = 0;

    const crackleProb = this.vinylSpeed === '45' ? 0.994 : 0.997;

    for (let i = 0; i < length; i++) {
      const whiteL = Math.random() * 2 - 1;
      const whiteR = Math.random() * 2 - 1;

      if (effect === 'vinyl') {
        // Siseo de fondo (ligera diferencia entre L/R para amplitud)
        lastL = lastL * 0.85 + whiteL * 0.15;
        lastR = lastR * 0.85 + whiteR * 0.15;

        // Pops aleatorios: a veces en L, a veces en R, a veces en ambos
        const crackleL = Math.random() > crackleProb ? (Math.random() * 2 - 1) * 0.7 : 0;
        const crackleR = Math.random() > crackleProb ? (Math.random() * 2 - 1) * 0.7 : 0;

        dataL[i] = lastL * 0.22 + crackleL;
        dataR[i] = lastR * 0.22 + crackleR;
      } else {
        // Cassette: más centrado pero con sutil variación
        lastL = lastL * 0.12 + whiteL * 0.88;
        lastR = lastR * 0.12 + whiteR * 0.88;
        dataL[i] = lastL * 0.34;
        dataR[i] = lastR * 0.34;
      }
    }
    return buffer;
  }

  private startTextureNoise() {
    if (this.textureEffect === 'clean' || !Howler.ctx || !this.sound?.playing()) return;

    if (this.textureEffect === 'vinyl') {
      if (this.vinylFXEngine) {
        this.vinylFXEngine.start();
      }
      return;
    }

    if (this.textureSource) return;
    const ctx = Howler.ctx;
    const source = ctx.createBufferSource();
    const filter = ctx.createBiquadFilter();
    const gain = ctx.createGain();

    source.buffer = this.createNoiseBuffer(ctx, 'cassette');
    source.loop = true;
    filter.type = 'highpass';
    filter.frequency.value = 5200;
    filter.Q.value = 0.45;
    gain.gain.value = this.getTextureGainValue();

    source.connect(filter);
    filter.connect(gain);
    gain.connect(Howler.masterGain);
    source.start();

    this.textureSource = source;
    this.textureFilter = filter;
    this.textureGain = gain;
  }

  private stopTextureNoise() {
    if (this.vinylFXEngine) {
      try { this.vinylFXEngine.stop(); } catch (e) { }
    }
    if (this.textureSource) {
      try { this.textureSource.stop(); } catch (e) { }
      try { this.textureSource.disconnect(); } catch (e) { }
    }
    try { this.textureFilter?.disconnect(); } catch (e) { }
    try { this.textureGain?.disconnect(); } catch (e) { }
    this.textureSource = null;
    this.textureFilter = null;
    this.textureGain = null;
  }

  private ensureDspChain(forceRebuild = false) {
    if (!Howler.ctx) return null;

    if (!forceRebuild && this.limiter && this.limiter.context === Howler.ctx) {
      return {
        input: this.widenerInput!,
        analyser: this.getAnalyser()
      };
    }

    const ctx = Howler.ctx;
    this.resetDspNodes();
    this.widenerInput = ctx.createGain();

    this.sourceGain = ctx.createGain();
    const gainVal = Math.pow(10, this.masterSourceGainValue / 20);
    this.sourceGain.gain.value = gainVal;

    this.duckGain = ctx.createGain();
    this.duckGain.gain.value = 1;

    this.peakAnalyser = ctx.createAnalyser();
    this.peakAnalyser.fftSize = 256;

    this.preLimiterAnalyser = ctx.createAnalyser();
    this.preLimiterAnalyser.fftSize = 256;

    this.sourceAnalyser = ctx.createAnalyser();
    this.sourceAnalyser.fftSize = 256;

    this.cartridgeEngine = new CartridgeEngine(ctx);
    this.cartridgeEngine.setProfile(this.currentCartridgeId);
    this.cartridgeEngine.setBypass(this.textureEffect !== 'vinyl');

    this.cassetteEngine = new CassetteEngine(ctx);
    this.cassetteEngine.setProfile(this.currentCassetteId);
    this.cassetteEngine.setBypass(this.textureEffect !== 'cassette');
    this.cassetteEngine.setIsPlaying(this.sound?.playing() || false);

    this.tapeHeadEngine = new TapeHeadEngine(ctx);
    this.tapeHeadEngine.setProfile(this.currentCassetteHeadId);
    this.tapeHeadEngine.setBypass(this.textureEffect !== 'cassette');
    this.cassetteEngine.setHissReduction(this.tapeHeadEngine.currentHissReduction);

    this.preampEngine = new PreampEngine(ctx);
    this.preampEngine.setProfile(this.currentPreampId);
    this.preampEngine.setVinylSpeed(this.vinylSpeed);
    this.preampEngine.setWowRate(this.vinylWowRate);
    this.preampEngine.setWowDepth(this.vinylModulationEnabled ? this.vinylWowDepth : 0);
    this.preampEngine.setFlutterRate(this.vinylFlutterRate);
    this.preampEngine.setFlutterDepth(this.vinylModulationEnabled ? this.vinylFlutterDepth : 0);
    this.preampEngine.setBypass(this.textureEffect !== 'vinyl');

    this.stereoEngine = new StereoEngine(ctx);
    this.updateStereoWidth();
    this.stereoEngine.setStereoImage(this.stereoImage / 100);
    this.stereoEngine.setStereoPhase(this.stereoPhase / 100);
    this.stereoEngine.setStereoDelay(this.stereoDelay);
    this.stereoEngine.setStereoReverb(this.stereoAmbience);
    this.stereoEngine.setFakeStereo(this.fakeStereo);

    this.bassEngine = new BassEngine(ctx);
    this.bassEngine.setHpfCleaner(this.hpfFrequency);
    this.bassEngine.setBassBoost(this.bassBoostGain);
    this.bassEngine.setBassEq(60, this.bassEq60);
    this.bassEngine.setBassEq(100, this.bassEq100);
    this.bassEngine.setBassEq(300, this.bassEq300);
    this.bassEngine.setTrueBassBand(1, this.trueBassBand1Hz, this.trueBassBand1Strength);
    this.bassEngine.setTrueBassBand(2, this.trueBassBand2Hz, this.trueBassBand2Strength);

    this.naturalDynamicsEngine = new NaturalDynamicsEngine(ctx);
    this.naturalDynamicsEngine.setEnabled(this.naturalDynamicsEnabled);
    this.naturalDynamicsEngine.setGlobal(this.naturalDynamicsGlobal);
    this.naturalDynamicsEngine.setCrossovers(this.naturalDynamicsCrossovers);
    this.naturalDynamicsIntensities.forEach((value, index) => {
      this.naturalDynamicsEngine?.setBandIntensity(index, value);
    });

    this.highsExciter = new HighsExciter(ctx);
    this.highsExciter.setBypass(!this.highsExciterEnabled);
    this.highsExciter.setEffectStrength(this.highsExciterStrength);
    this.highsExciter.setFrequencies(this.highsExciterNoEffectBelow, this.highsExciterFullEffectAbove);
    this.highsExciter.setLpfCutoff(this.highsExciterLpf);
    this.highsExciter.setSwapChannels(this.highsExciterSwapChannels);
    this.highsExciter.setInvertPhase(this.highsExciterInvertPhase);

    this.dtrEngine = new DtrEngine(ctx);
    this.dtrEngine.setDrive(this.dtrDrive);
    this.dtrEngine.setTapeHiss(this.dtrTapeHiss);
    this.dtrEngine.setWowFreq(this.dtrWowFreq);
    this.dtrEngine.setWowDepth(this.dtrWowDepth);
    this.dtrEngine.setFlutterFreq(this.dtrFlutterFreq);
    this.dtrEngine.setFlutterDepth(this.dtrFlutterDepth);
    this.dtrEngine.setTapeSpeed(this.dtrTapeSpeed);
    this.dtrEngine.setTapeWidth(this.dtrTapeWidth);
    this.dtrEngine.setAeroPhaseDepth(this.dtrAeroPhaseDepth);
    this.dtrEngine.setAeroPhaseRate(this.dtrAeroPhaseRate);
    this.dtrEngine.setAeroPhaseWaveform(this.dtrAeroPhaseWaveform);
    this.dtrEngine.setBypass(!this.digitalToReelEnabled);
    this.dtrEngine.setIsPlaying(this.sound?.playing() || false);

    this.centerBassEngine = new CenterBassEngine(ctx);
    this.centerBassEngine.setCrossoverFreq(this.centerBassFreq);

    this.widenerInput.connect(this.sourceGain);
    this.sourceGain.connect(this.sourceAnalyser);
    this.sourceGain.connect(this.duckGain);

    if (this.advancedBassPlacement === 'pre-texture') {
      this.duckGain.connect(this.bassEngine.getInputNode());
      this.bassEngine.connect(this.cartridgeEngine.getInputNode());
    } else {
      this.duckGain.connect(this.cartridgeEngine.getInputNode());
    }
    this.cartridgeEngine.connect(this.cassetteEngine.getInputNode());
    this.cassetteEngine.connect(this.tapeHeadEngine.getInputNode());
    this.tapeHeadEngine.connect(this.preampEngine.getInputNode());

    // Always initialize or reconnect VinylFXEngine to the preamp input
    if (this.vinylFXEngine && this.vinylFXEngine.getContext() === ctx) {
      this.vinylFXEngine.connectDestination(this.preampEngine.getInputNode());
    } else {
      if (this.vinylFXEngine) {
        try { this.vinylFXEngine.stop(); } catch (e) { }
      }
      this.vinylFXEngine = new VinylFXEngine(ctx, this.preampEngine.getInputNode());
      const crackleUrl = CRACKLE_URLS[this.vinylCrackleType] || crackleUrlMC;
      this.vinylFXEngine.init(noiseUrl, crackleUrl, 'vinyl-clicks-processor.js').then(() => {
        if (this.vinylFXEngine && this.vinylFXEngine.getContext() === ctx) {
          this.vinylFXEngine.setNoiseVolume(this.vinylNoiseVol);
          this.vinylFXEngine.setCrackleVolume(this.vinylCrackleVol);
          this.vinylFXEngine.setClicksVolume(this.vinylClicksVol);
          this.vinylFXEngine.setClicksPitch(this.vinylClicksPitch);
          if (this.sound?.playing() && this.textureEffect === 'vinyl') {
            this.vinylFXEngine.start();
          }
        }
      }).catch(err => {
        console.error("[Player] Error initializing VinylFXEngine:", err);
      });
    }

    const frequencies = EQ_FREQUENCIES[this.eqMode];
    this.eqGains = this.normalizeEQGains(this.eqGains, frequencies.length);
    this.eqBands = frequencies.map((frequency, index) => {
      const band = ctx.createBiquadFilter();
      band.type = index === 0 ? 'lowshelf' : index === frequencies.length - 1 ? 'highshelf' : 'peaking';
      band.frequency.value = frequency;
      band.Q.value = 1;
      band.gain.value = this.eqEnabled ? this.eqGains[index] : 0;
      return band;
    });

    const musicDepthLowShelf = ctx.createBiquadFilter();
    musicDepthLowShelf.type = 'lowshelf';
    musicDepthLowShelf.frequency.value = 300;
    musicDepthLowShelf.gain.value = -15 * (this.oaNatureMusicDepth / 100);

    const musicDepthHighShelf = ctx.createBiquadFilter();
    musicDepthHighShelf.type = 'highshelf';
    musicDepthHighShelf.frequency.value = 3000;
    musicDepthHighShelf.gain.value = -15 * (this.oaNatureMusicDepth / 100);

    this.oaNatureMusicDepthBands = [musicDepthLowShelf, musicDepthHighShelf];

    this.panner = ctx.createStereoPanner();
    this.panner.pan.value = this.balance;

    this.limiter = ctx.createDynamicsCompressor();
    this.limiter.threshold.value = this.masterLimiterEnabled ? this.masterLimiterThresholdValue : 0;
    this.limiter.ratio.value = this.masterLimiterEnabled ? this.masterLimiterRatioValue : 1;
    this.limiter.attack.value = this.masterLimiterEnabled ? this.masterLimiterAttackValue : 0;
    this.limiter.knee.value = 0;
    this.limiter.release.value = 0.1;

    this.makeupGain = ctx.createGain();
    this.makeupGain.gain.value = (this.masterLimiterEnabled && this.masterMaximizerActive) ? Math.pow(10, Math.abs(this.masterLimiterThresholdValue) / 20) : 1;

    const analyser = this.getAnalyser();
    if (this.naturalDynamicsPlacement === 'post-stereo') {
      if (this.advancedBassPlacement === 'post-texture') {
        this.preampEngine.connect(this.bassEngine.getInputNode());
      }
      if (this.advancedBassPlacement === 'pre-texture') {
        this.preampEngine.connect(this.stereoEngine.getInputNode());
      } else {
        this.bassEngine.connect(this.stereoEngine.getInputNode());
      }
      this.stereoEngine.connect(this.centerBassEngine.getInputNode());
      this.centerBassEngine.connect(this.naturalDynamicsEngine.getInputNode());
      this.naturalDynamicsEngine.connect(this.highsExciter.getInputNode());
    } else {
      this.preampEngine.connect(this.naturalDynamicsEngine.getInputNode());
      if (this.advancedBassPlacement === 'post-texture') {
        this.naturalDynamicsEngine.connect(this.bassEngine.getInputNode());
        this.bassEngine.connect(this.stereoEngine.getInputNode());
      } else {
        this.naturalDynamicsEngine.connect(this.stereoEngine.getInputNode());
      }
      this.stereoEngine.connect(this.centerBassEngine.getInputNode());
      this.centerBassEngine.connect(this.highsExciter.getInputNode());
    }

    // AGC instantiation
    this.agcNode = ctx.createDynamicsCompressor();
    this.agcNode.threshold.setValueAtTime(this.agcThreshold, ctx.currentTime);
    this.agcNode.knee.setValueAtTime(this.agcKnee, ctx.currentTime);
    this.agcNode.ratio.setValueAtTime(this.agcRatio, ctx.currentTime);
    this.agcNode.attack.setValueAtTime(this.agcAttack, ctx.currentTime);
    this.agcNode.release.setValueAtTime(this.agcRelease, ctx.currentTime);

    this.agcMakeupNode = ctx.createGain();
    const makeupDb = this.agcEnabled ? -this.agcThreshold * (1 - 1 / this.agcRatio) : 0;
    const makeupLinear = Math.pow(10, makeupDb / 20);
    this.agcMakeupNode.gain.setValueAtTime(makeupLinear, ctx.currentTime);

    // Audio routing for AGC and EQ
    let lastEffectNode: any = this.highsExciter;

    if (this.reverbEnabled) {
      this.reverbEngine = new SutilAmbienceReverb(ctx);
      this.reverbEngine.setMix(this.reverbMix);
      this.reverbEngine.setRoomSize(this.reverbSize);
      this.reverbEngine.setDecay(this.reverbDecay);
      this.reverbEngine.setDamping(this.reverbDamping);
      this.reverbEngine.setWide(this.reverbWide);

      lastEffectNode.connect(this.reverbEngine.inputNode);
      lastEffectNode = this.reverbEngine.outputNode;
    }

    if (this.agcEnabled && this.agcPreEq && this.agcNode && this.agcMakeupNode) {
      lastEffectNode.connect(this.agcNode);
      this.agcNode.connect(this.agcMakeupNode);
      lastEffectNode = this.agcMakeupNode;
    }

    lastEffectNode.connect(this.eqBands[0]);
    let eqLastNode: AudioNode = this.eqBands[0];
    this.eqBands.slice(1).forEach(band => {
      eqLastNode.connect(band);
      eqLastNode = band;
    });

    // OA Nature Music Depth
    eqLastNode.connect(this.oaNatureMusicDepthBands[0]);
    this.oaNatureMusicDepthBands[0].connect(this.oaNatureMusicDepthBands[1]);
    let postEqLastNode: AudioNode = this.oaNatureMusicDepthBands[1];

    if (this.agcEnabled && !this.agcPreEq && this.agcNode && this.agcMakeupNode) {
      postEqLastNode.connect(this.agcNode);
      this.agcNode.connect(this.agcMakeupNode);
      this.agcMakeupNode.connect(this.dtrEngine!.getInputNode());
    } else {
      postEqLastNode.connect(this.dtrEngine!.getInputNode());
    }
    this.dtrEngine!.connect(this.preLimiterAnalyser);

    this.preLimiterAnalyser.connect(this.limiter);
    if (analyser) {
      this.limiter.connect(analyser);
      this.eqMeter = ctx.createAnalyser();
      this.eqMeter.fftSize = ctx.sampleRate > 50000 ? 16384 : 8192;
      this.eqMeter.smoothingTimeConstant = 0.5;
      this.limiter.connect(this.eqMeter);
    }

    this.limiter.connect(this.makeupGain);
    this.makeupGain.connect(this.peakAnalyser);
    this.peakAnalyser.connect(this.panner);

    // Nodo de volumen maestro final (POST DSP)
    this.finalGainNode = ctx.createGain();
    this.finalGainNode.gain.value = this.finalVolume;

    // Conectar el final del DSP (Panner) al Volumen Maestro, y de ahí a la salida real
    this.panner.connect(this.finalGainNode);
    this.finalGainNode.connect(ctx.destination);

    // Side-chain: ChannelSplitter + analizadores individuales L/R para VU meters
    // (no interfiere con la ruta de audio principal)
    this.postVolumeSplitter = ctx.createChannelSplitter(2);
    this.postVolumeAnalyserL = ctx.createAnalyser();
    this.postVolumeAnalyserL.fftSize = 256;
    this.postVolumeAnalyserR = ctx.createAnalyser();
    this.postVolumeAnalyserR.fftSize = 256;
    this.finalGainNode.connect(this.postVolumeSplitter);
    this.postVolumeSplitter.connect(this.postVolumeAnalyserL, 0);
    this.postVolumeSplitter.connect(this.postVolumeAnalyserR, 1);

    // Conectar la salida global de Howler al inicio de la cadena DSP
    try { Howler.masterGain.disconnect(); } catch (e) { }
    Howler.masterGain.connect(this.widenerInput);

    return { input: this.widenerInput, analyser };
  }

  private connectCurrentSoundToDsp() {
    const chain = this.ensureDspChain();
    if (!this.sound || !chain || !Howler.ctx) return;

    const isHtml5 = (this.sound as any)._html5;

    if (isHtml5) {
      const node = (this.sound as any)._sounds?.[0]?._node;
      if (node && node instanceof window.HTMLMediaElement) {
        node.preservesPitch = false;
        (node as any).mozPreservesPitch = false;
        (node as any).webkitPreservesPitch = false;
        if (!this.mediaElementSources.has(node)) {
          try {
            const source = Howler.ctx.createMediaElementSource(node);
            this.mediaElementSources.set(node, source);
          } catch (e) {
            console.warn("MediaElementSource error:", e);
          }
        }

        const source = this.mediaElementSources.get(node);
        if (source) {
          try { source.disconnect(); } catch (e) { }
          // Conectar el source HTML5 directamente al motor DSP
          try { source.connect(chain.input); } catch (e) { }
        }
      }
    }
  }

  private stopCurrentSound() {
    this.stopTextureNoise();
    if (!this.sound) return;
    this.sound.stop();
    this.sound.unload();
    this.sound = null;
  }

  public play(url: string) {
    // Convert old audius:// URLs to https:// for compatibility
    if (url.startsWith('audius://')) {
      url = url.replace(/^audius:\/+/i, 'https://');
    }

    if (this.currentTrack === url && this.sound) {
      if (!this.sound.playing()) this.sound.play();
      return;
    }

    this.stopCurrentSound();

    this.currentTrack = url;
    const isRemote = url.startsWith('http') || url.startsWith('https');
    const isLocalMedia = url.startsWith('media:');
    const useHtml5 = isRemote || isLocalMedia;
    this.ensureDspChain();

    const rate = this.pitch432Enabled ? (432.0 / 440.0) : 1.0;

    this.sound = new Howl({
      src: [url],
      html5: useHtml5,
      rate: rate,
      preload: !useHtml5, // Stream local/remote media instead of forcing an eager WebAudio decode.
      onplay: () => {
        if (Howler.ctx && Howler.ctx.state === 'suspended') Howler.ctx.resume();
        this.connectCurrentSoundToDsp();
        this.startTextureNoise();
        this.cassetteEngine?.setIsPlaying(true);
        this.dtrEngine?.setIsPlaying(true);
      },
      onend: () => {
        this.stopTextureNoise();
        this.cassetteEngine?.setIsPlaying(false);
        this.dtrEngine?.setIsPlaying(false);
        if (this.onEnd) this.onEnd();
      }
    });

    // Configurar crossOrigin='anonymous' antes de cargar/reproducir para evitar bloqueos de CORS en el Web Audio API
    if (useHtml5) {
      const soundInstance = (this.sound as any)._sounds?.[0];
      if (soundInstance && soundInstance._node) {
        soundInstance._node.crossOrigin = 'anonymous';
        soundInstance._node.preservesPitch = false;
        (soundInstance._node as any).mozPreservesPitch = false;
        (soundInstance._node as any).webkitPreservesPitch = false;
      }
      this.sound.load(); // Iniciar carga manual con crossOrigin activo
    }

    this.sound.play();
  }

  public pause() {
    this.sound?.pause();
    this.stopTextureNoise();
    this.cassetteEngine?.setIsPlaying(false);
    this.dtrEngine?.setIsPlaying(false);
  }
  public stop() {
    this.sound?.stop();
    this.stopTextureNoise();
    this.cassetteEngine?.setIsPlaying(false);
    this.dtrEngine?.setIsPlaying(false);
  }
  public setVolume(val: number) {
    // Logarithmic/Exponential curve for more natural human hearing perception
    // A cubic curve (val^3) provides a good balance between precision and response
    const exponentialVolume = Math.pow(val, 3);
    this.finalVolume = exponentialVolume;

    if (this.finalGainNode && Howler.ctx) {
      this.finalGainNode.gain.setTargetAtTime(exponentialVolume, Howler.ctx.currentTime, 0.1);
    }
  }
  public seek(percent: number) {
    if (this.sound) this.sound.seek(this.sound.duration() * percent);
  }
  public getProgress(): number {
    if (!this.sound) return 0;
    const d = this.sound.duration();
    return d > 0 ? (this.sound.seek() as number) / d : 0;
  }
  public getDuration(): number { return this.sound?.duration() || 0; }

  public async getOutputDevices() {
    return (await navigator.mediaDevices.enumerateDevices()).filter(d => d.kind === 'audiooutput');
  }

  public async setOutputDevice(deviceId: string) {
    if (Howler.ctx && (Howler.ctx as any).setSinkId) {
      await (Howler.ctx as any).setSinkId(deviceId);
    }
  }

  public async setEngineParameters(
    sampleRate: string,
    bitDepth: string,
    latencyMode: LatencyMode = 'interactive',
    bufferSize = 512
  ) {
    const nextState = {
      sampleRate: parseInt(sampleRate, 10) || 48000,
      bitDepth,
      latencyMode,
      bufferSize
    };

    const changed = JSON.stringify(nextState) !== JSON.stringify(this.engineState);
    this.engineState = nextState;
    if (!changed && Howler.ctx) return;

    const resumeUrl = this.currentTrack;
    const wasPlaying = !!this.sound?.playing();
    this.stopCurrentSound();

    if (Howler.ctx && Howler.ctx.state !== 'closed') {
      try { await Howler.ctx.close(); } catch (e) { }
    }
    this.createAudioContext();

    console.log(
      `Audio engine: ${Howler.ctx?.sampleRate || nextState.sampleRate}Hz, ` +
      `${nextState.latencyMode}, buffer ${nextState.bufferSize}, DSP 32-bit float`
    );

    if (resumeUrl && wasPlaying) {
      this.play(resumeUrl);
    }
  }
}

export const player = new AudioPlayer();
