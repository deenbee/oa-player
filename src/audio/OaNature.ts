import { generateBrownNoiseBuffer } from './brown-noise-processor';

export type AeroPhaseWaveform = 'sine' | 'triangle' | 'square' | 'random';
export type RainLoopMode = 'loop1' | 'loop2';

export type OaNatureSettings = {
  masterVolume: number;
  rainVolume: number;
  windVolume: number;
  rainTone: number;
  windIntensity: number;
  windowClosed: boolean;
  stereoWidth: number;
  aeroPhaseDepth: number;
  aeroPhaseRate: number;
  aeroPhaseWaveform: AeroPhaseWaveform;
  rainLoopMode: RainLoopMode;
  dropDensities: number[];
  thunderVolume: number;
  thunderDensity: number;
};

export const OA_NATURE_DROP_COUNT = 5;

export const OA_NATURE_DEFAULTS: OaNatureSettings = {
  masterVolume: 0.3,
  rainVolume: 0.75,
  windVolume: 0.24,
  rainTone: 920,
  windIntensity: 0.18,
  windowClosed: false,
  stereoWidth: 1.0,
  aeroPhaseDepth: 0,
  aeroPhaseRate: 0.35,
  aeroPhaseWaveform: 'sine',
  rainLoopMode: 'loop1',
  dropDensities: [0, 0, 0, 0, 0],
  thunderVolume: 0.8,
  thunderDensity: 0.0
};

const DROP_SAMPLE_URLS = [
  new URL('../assets/oa_nature/watter_drop/samples/drop1.wav', import.meta.url).href,
  new URL('../assets/oa_nature/watter_drop/samples/drop2.wav', import.meta.url).href,
  new URL('../assets/oa_nature/watter_drop/samples/drop3.wav', import.meta.url).href,
  new URL('../assets/oa_nature/watter_drop/samples/drop4.wav', import.meta.url).href,
  new URL('../assets/oa_nature/watter_drop/samples/drop5.wav', import.meta.url).href
];

const RAIN_LOOP_URLS: Record<RainLoopMode, string> = {
  loop1: new URL('../assets/oa_nature/watter_drop/loops/drop_background_loop1.wav', import.meta.url).href,
  loop2: new URL('../assets/oa_nature/watter_drop/loops/drop_background_loop2.wav', import.meta.url).href
};

const DROP_PITCH_VARIATION = 0.045;
const DROP_TIMING_JITTER_MS = 100;
const DROP_MIN_INTERVAL_MS = 500;
const DROP_MAX_INTERVAL_MS = 6000;
const DROP_BASE_GAIN = 0.72;
const DROP_BASE_PAN_RANGE = 0.12;
const DROP_WIDTH_PAN_RANGE = 0.34;
const WATER_PHASE_DEPTH_MS = 0.55;
const WATER_PHASE_RATE_HZ = 0.23;

export type ThunderFlashCallback = (intensity: number) => void;
let thunderFlashCallback: ThunderFlashCallback | null = null;
export const setThunderFlashCallback = (cb: ThunderFlashCallback | null) => { thunderFlashCallback = cb; };

let thunderTimer: ReturnType<typeof setTimeout> | null = null;
let thunderBuffer: AudioBuffer | null = null;

let ambientCtx: AudioContext | null = null;
let rainSource: AudioBufferSourceNode | null = null;
let windSource: AudioBufferSourceNode | null = null;
let masterGain: GainNode | null = null;
let rainGain: GainNode | null = null;
let windGain: GainNode | null = null;
let rainFilter: BiquadFilterNode | null = null;
let shelterFilter: BiquadFilterNode | null = null;
let windFilter: BiquadFilterNode | null = null;
let windLfo: OscillatorNode | null = null;
let windLfoGain: GainNode | null = null;
let waterInput: GainNode | null = null;

let waterSplitter: ChannelSplitterNode | null = null;
let waterMerger: ChannelMergerNode | null = null;
let waterLeftDelay: DelayNode | null = null;
let waterRightDelay: DelayNode | null = null;
let waterPhaseLfo: OscillatorNode | null = null;
let waterPhaseGain: GainNode | null = null;
let waterPhaseInvert: GainNode | null = null;

let widthSplitter: ChannelSplitterNode | null = null;
let widthMerger: ChannelMergerNode | null = null;
let widthL2L: GainNode | null = null;
let widthR2L: GainNode | null = null;
let widthL2R: GainNode | null = null;
let widthR2R: GainNode | null = null;

let aeroSplitter: ChannelSplitterNode | null = null;
let aeroMerger: ChannelMergerNode | null = null;
let aeroLeftDelay: DelayNode | null = null;
let aeroRightDelay: DelayNode | null = null;
let aeroLfo: OscillatorNode | null = null;
let aeroLfoGain: GainNode | null = null;
let aeroLfoInvert: GainNode | null = null;
let aeroRandomTimer: ReturnType<typeof setInterval> | null = null;

let currentSettings = { ...OA_NATURE_DEFAULTS };
let stopFadeTimer: ReturnType<typeof setTimeout> | null = null;
let dropBuffers: Array<AudioBuffer | null> = new Array(OA_NATURE_DROP_COUNT).fill(null);
let rainLoopBuffers: Partial<Record<RainLoopMode, AudioBuffer>> = {};
let assetLoadPromise: Promise<void> | null = null;
let dropTimers: Array<ReturnType<typeof setTimeout> | null> = new Array(OA_NATURE_DROP_COUNT).fill(null);
let currentRainLoopMode: RainLoopMode | null = null;

const clamp = (value: number, min: number, max: number) => Math.min(max, Math.max(min, value));

const rampParam = (param: AudioParam, value: number, rampSeconds = 0.06) => {
  if (!ambientCtx) return;
  param.cancelScheduledValues(ambientCtx.currentTime);
  param.linearRampToValueAtTime(value, ambientCtx.currentTime + rampSeconds);
};

const normalizeDropDensities = (densities?: number[]) => (
  Array.from({ length: OA_NATURE_DROP_COUNT }, (_, i) => clamp(Number(densities?.[i] ?? currentSettings.dropDensities[i] ?? 0), 0, 1))
);

const normalizeSettings = (settings: Partial<OaNatureSettings>): OaNatureSettings => ({
  masterVolume: clamp(Number(settings.masterVolume ?? currentSettings.masterVolume), 0, 1),
  rainVolume: clamp(Number(settings.rainVolume ?? currentSettings.rainVolume), 0, 1),
  windVolume: clamp(Number(settings.windVolume ?? currentSettings.windVolume), 0, 1),
  rainTone: clamp(Number(settings.rainTone ?? currentSettings.rainTone), 200, 2400),
  windIntensity: clamp(Number(settings.windIntensity ?? currentSettings.windIntensity), 0, 1),
  windowClosed: Boolean(settings.windowClosed ?? currentSettings.windowClosed),
  stereoWidth: clamp(Number(settings.stereoWidth ?? currentSettings.stereoWidth), 0, 1),
  aeroPhaseDepth: clamp(Number(settings.aeroPhaseDepth ?? currentSettings.aeroPhaseDepth), 0, 1.5),
  aeroPhaseRate: clamp(Number(settings.aeroPhaseRate ?? currentSettings.aeroPhaseRate), 0.1, 3.0),
  aeroPhaseWaveform: settings.aeroPhaseWaveform ?? currentSettings.aeroPhaseWaveform,
  rainLoopMode: settings.rainLoopMode === 'loop2' ? 'loop2' : (settings.rainLoopMode ?? currentSettings.rainLoopMode),
  dropDensities: normalizeDropDensities(settings.dropDensities),
  thunderVolume: clamp(Number(settings.thunderVolume ?? currentSettings.thunderVolume), 0, 1),
  thunderDensity: clamp(Number(settings.thunderDensity ?? currentSettings.thunderDensity), 0, 1)
});

const createNoiseSource = (ctx: AudioContext, durationSeconds: number) => {
  const source = ctx.createBufferSource();
  source.buffer = generateBrownNoiseBuffer(ctx, durationSeconds);
  source.loop = true;
  return source;
};

const loadBuffer = async (ctx: AudioContext, url: string) => {
  const response = await fetch(url);
  const data = await response.arrayBuffer();
  return ctx.decodeAudioData(data);
};

const loadAssets = (ctx: AudioContext) => {
  if (!assetLoadPromise) {
    assetLoadPromise = Promise.all([
      ...DROP_SAMPLE_URLS.map(url => loadBuffer(ctx, url)),
      loadBuffer(ctx, RAIN_LOOP_URLS.loop1),
      loadBuffer(ctx, RAIN_LOOP_URLS.loop2)
    ]).then(buffers => {
      dropBuffers = buffers.slice(0, OA_NATURE_DROP_COUNT);
      rainLoopBuffers = {
        loop1: buffers[OA_NATURE_DROP_COUNT],
        loop2: buffers[OA_NATURE_DROP_COUNT + 1]
      };
    }).catch(() => {
      dropBuffers = new Array(OA_NATURE_DROP_COUNT).fill(null);
      rainLoopBuffers = {};
    });
  }
  return assetLoadPromise;
};

const clearDropTimer = (index: number) => {
  if (dropTimers[index]) {
    clearTimeout(dropTimers[index]!);
    dropTimers[index] = null;
  }
};

const getDropIntervalMs = (density: number) => {
  const shaped = Math.pow(clamp(density, 0, 1), 0.72);
  return DROP_MAX_INTERVAL_MS - shaped * (DROP_MAX_INTERVAL_MS - DROP_MIN_INTERVAL_MS);
};

const scheduleDrop = (index: number) => {
  clearDropTimer(index);
  const density = currentSettings.dropDensities[index] ?? 0;
  if (!ambientCtx || !waterInput || density <= 0) return;

  const interval = getDropIntervalMs(density);
  const jitter = (Math.random() * 2 - 1) * DROP_TIMING_JITTER_MS;
  dropTimers[index] = setTimeout(() => {
    playDrop(index);
    scheduleDrop(index);
  }, Math.max(40, interval + jitter));
};

const scheduleAllDrops = () => {
  for (let i = 0; i < OA_NATURE_DROP_COUNT; i += 1) scheduleDrop(i);
};

const playDrop = (index: number) => {
  if (!ambientCtx || !waterInput || !dropBuffers[index]) return;

  const source = ambientCtx.createBufferSource();
  const panner = ambientCtx.createStereoPanner();
  const gain = ambientCtx.createGain();
  const widthPan = DROP_BASE_PAN_RANGE + currentSettings.stereoWidth * DROP_WIDTH_PAN_RANGE;

  source.buffer = dropBuffers[index]!;
  source.playbackRate.value = 1 + (Math.random() * 2 - 1) * DROP_PITCH_VARIATION;
  panner.pan.value = (Math.random() * 2 - 1) * widthPan;
  gain.gain.value = 0.50 + Math.random() * 0.40;

  source.connect(gain);
  gain.connect(panner);
  panner.connect(waterInput);
  source.onended = () => {
    source.disconnect();
    gain.disconnect();
    panner.disconnect();
  };
  source.start();
};

const THUNDER_MIN_INTERVAL_MS = 2500;
const THUNDER_MAX_INTERVAL_MS = 28000;

const getThunderIntervalMs = (density: number) => {
  const shaped = Math.pow(clamp(density, 0, 1), 0.5);
  return THUNDER_MAX_INTERVAL_MS - shaped * (THUNDER_MAX_INTERVAL_MS - THUNDER_MIN_INTERVAL_MS);
};

const scheduleThunder = () => {
  if (thunderTimer) clearTimeout(thunderTimer);
  thunderTimer = null;
  const density = currentSettings.thunderDensity;
  if (!ambientCtx || density <= 0) return;

  const interval = getThunderIntervalMs(density);
  const jitter = (Math.random() * 2 - 1) * 3500;
  thunderTimer = setTimeout(() => {
    playThunder();
    scheduleThunder();
  }, Math.max(1000, interval + jitter));
};

const playThunder = () => {
  if (!ambientCtx || !shelterFilter || !thunderBuffer) return;

  const source = ambientCtx.createBufferSource();
  source.buffer = thunderBuffer;
  source.playbackRate.value = 0.8 + Math.random() * 0.4;

  const filter = ambientCtx.createBiquadFilter();
  filter.type = 'lowpass';
  filter.frequency.value = 150 + Math.random() * 300;
  filter.Q.value = 1 + Math.random();

  const gain = ambientCtx.createGain();
  const panner = ambientCtx.createStereoPanner();
  panner.pan.value = (Math.random() * 2 - 1) * 0.5;

  const duration = 4 + Math.random() * 3;
  const now = ambientCtx.currentTime;

  gain.gain.setValueAtTime(0, now);
  const maxVol = currentSettings.thunderVolume * 1.15 * (0.7 + Math.random() * 0.6);
  gain.gain.linearRampToValueAtTime(maxVol, now + 0.05 + Math.random() * 0.15);
  gain.gain.linearRampToValueAtTime(maxVol * 0.4, now + 0.4);
  gain.gain.linearRampToValueAtTime(maxVol * 0.8, now + 0.6 + Math.random() * 0.4);
  gain.gain.linearRampToValueAtTime(maxVol * 0.2, now + 1.8 + Math.random());
  gain.gain.linearRampToValueAtTime(0, now + duration);

  source.connect(filter);
  filter.connect(gain);
  gain.connect(panner);
  panner.connect(shelterFilter);

  source.onended = () => {
    source.disconnect();
    filter.disconnect();
    gain.disconnect();
    panner.disconnect();
  };
  source.start();
  source.stop(now + duration + 0.1);

  if (currentSettings.thunderVolume > 0 && currentSettings.thunderDensity > 0) {
    const intensity = 0.6 + Math.random() * 0.4;
    if (thunderFlashCallback) thunderFlashCallback(intensity);
    localStorage.setItem('oaNatureThunderFlash', `${Date.now()}|${intensity}`);
  }
};

const stopRainLoop = () => {
  try { rainSource?.stop(); } catch (_) { }
  rainSource?.disconnect();
  rainSource = null;
  currentRainLoopMode = null;
};

const startRainLoop = (mode: RainLoopMode) => {
  if (!ambientCtx || !waterInput) return;
  if (rainSource && currentRainLoopMode === mode) return;

  stopRainLoop();
  const buffer = rainLoopBuffers[mode];
  if (!buffer) return;

  rainSource = ambientCtx.createBufferSource();
  rainSource.buffer = buffer;
  rainSource.loop = true;
  rainSource.connect(waterInput);
  const offset = buffer.duration > 0.1 ? Math.random() * buffer.duration : 0;
  rainSource.start(0, offset);
  currentRainLoopMode = mode;
};

const applySettings = (settings: OaNatureSettings) => {
  const previousDropDensities = currentSettings.dropDensities;
  const previousLoopMode = currentSettings.rainLoopMode;
  currentSettings = settings;
  if (!ambientCtx || !masterGain || !rainGain || !windGain || !rainFilter || !shelterFilter || !windFilter || !windLfo || !windLfoGain) return;

  const shelterCutoff = settings.windowClosed ? 260 : 16000;
  const rainCutoff = settings.windowClosed ? Math.min(settings.rainTone, 420) : settings.rainTone;
  const windRate = 0.05 + settings.windIntensity * 0.25;
  const windSweep = 20 + settings.windIntensity * 220;

  rampParam(masterGain.gain, settings.masterVolume);
  rampParam(rainGain.gain, settings.rainVolume);
  rampParam(windGain.gain, settings.windVolume);
  rampParam(rainFilter.frequency, rainCutoff);
  rampParam(rainFilter.Q, settings.windowClosed ? 0.45 : 0.85);
  rampParam(shelterFilter.frequency, shelterCutoff, 0.12);
  rampParam(windFilter.frequency, settings.windowClosed ? 220 : 360);
  rampParam(windLfo.frequency, windRate, 0.18);
  rampParam(windLfoGain.gain, windSweep, 0.18);

  if (waterLeftDelay && waterRightDelay && waterPhaseGain && ambientCtx) {
    const now = ambientCtx.currentTime;
    const baseDelay = (WATER_PHASE_DEPTH_MS * 0.35 * settings.stereoWidth) / 1000;
    const modulationDepth = (WATER_PHASE_DEPTH_MS * 0.5 * settings.stereoWidth) / 1000;
    waterLeftDelay.delayTime.setTargetAtTime(baseDelay, now, 0.04);
    waterRightDelay.delayTime.setTargetAtTime(baseDelay, now, 0.04);
    waterPhaseGain.gain.setTargetAtTime(modulationDepth, now, 0.04);
  }

  if (previousLoopMode !== settings.rainLoopMode) startRainLoop(settings.rainLoopMode);
  settings.dropDensities.forEach((density, index) => {
    if (density !== previousDropDensities[index]) scheduleDrop(index);
  });
  if (currentSettings.thunderDensity !== settings.thunderDensity) {
    // Handled above implicitly by currentSettings update, but we need to reschedule if density changed
  }
  scheduleThunder();

  if (widthL2L && widthR2L && widthL2R && widthR2R) {
    const W = settings.stereoWidth * 2;
    rampParam(widthL2L.gain, 0.5 + W / 2);
    rampParam(widthR2L.gain, 0.5 - W / 2);
    rampParam(widthR2R.gain, 0.5 + W / 2);
    rampParam(widthL2R.gain, 0.5 - W / 2);
  }

  if (aeroLeftDelay && aeroRightDelay && aeroLfoGain && ambientCtx) {
    const now = ambientCtx.currentTime;
    const depthSeconds = settings.aeroPhaseDepth / 1000;
    const baseDelay = depthSeconds * 0.5;
    const modulationDepth = depthSeconds * 0.5;

    aeroLeftDelay.delayTime.cancelScheduledValues(now);
    aeroRightDelay.delayTime.cancelScheduledValues(now);
    aeroLeftDelay.delayTime.setTargetAtTime(baseDelay, now, 0.02);
    aeroRightDelay.delayTime.setTargetAtTime(baseDelay, now, 0.02);
    aeroLfoGain.gain.setTargetAtTime(settings.aeroPhaseWaveform === 'random' ? 0 : modulationDepth, now, 0.02);

    if (aeroRandomTimer) {
      clearInterval(aeroRandomTimer);
      aeroRandomTimer = null;
    }

    if (settings.aeroPhaseWaveform === 'random' && depthSeconds > 0) {
      const periodMs = Math.max(80, Math.round(1000 / settings.aeroPhaseRate));
      aeroRandomTimer = setInterval(() => {
        if (!ambientCtx || !aeroLeftDelay || !aeroRightDelay) return;
        const t = ambientCtx.currentTime;
        const offset = (Math.random() * 2 - 1) * modulationDepth;
        aeroLeftDelay.delayTime.setTargetAtTime(baseDelay + offset, t, 0.08);
        aeroRightDelay.delayTime.setTargetAtTime(baseDelay - offset, t, 0.08);
      }, periodMs);
    } else {
      if (aeroLfo && aeroLfo.type !== settings.aeroPhaseWaveform) {
        try { aeroLfo.stop(); aeroLfo.disconnect(); } catch (_) { }
        aeroLfo = null;
      }
      if (!aeroLfo && settings.aeroPhaseWaveform !== 'random') {
        aeroLfo = ambientCtx.createOscillator();
        aeroLfo.type = settings.aeroPhaseWaveform as OscillatorType;
        aeroLfo.frequency.value = settings.aeroPhaseRate;
        aeroLfo.connect(aeroLfoGain);
        aeroLfo.start(0);
      } else if (aeroLfo) {
        rampParam(aeroLfo.frequency, settings.aeroPhaseRate, 0.1);
      }
    }
  }
};

export const startAmbientSound = (settings: Partial<OaNatureSettings> = {}, fadeInDuration = 0) => {
  if (stopFadeTimer) { clearTimeout(stopFadeTimer); stopFadeTimer = null; }
  const nextSettings = normalizeSettings(settings);
  if (ambientCtx) {
    if (ambientCtx.state === 'suspended') ambientCtx.resume().catch(() => undefined);
    applySettings(nextSettings);
    return;
  }

  let AudioContextCtor: any = null;
  try {
    AudioContextCtor = window.AudioContext || (window as any).webkitAudioContext;
  } catch (e) {}
  
  if (!AudioContextCtor) return;

  try {
    ambientCtx = new AudioContextCtor();
    masterGain = ambientCtx!.createGain();
  } catch (err) {
    console.error("Failed to initialize OaNature audio context:", err);
    doStopAmbient();
    return;
  }

  if (!ambientCtx) return;

  rainGain = ambientCtx.createGain();
  windGain = ambientCtx.createGain();
  rainFilter = ambientCtx.createBiquadFilter();
  shelterFilter = ambientCtx.createBiquadFilter();
  windFilter = ambientCtx.createBiquadFilter();
  windLfo = ambientCtx.createOscillator();
  windLfoGain = ambientCtx.createGain();
  waterInput = ambientCtx.createGain();

  rainFilter.type = 'lowpass';
  shelterFilter.type = 'lowpass';
  windFilter.type = 'bandpass';
  windFilter.Q.value = 0.7;
  windLfo.type = 'sine';

  windSource = createNoiseSource(ambientCtx, 4);
  thunderBuffer = generateBrownNoiseBuffer(ambientCtx, 8);

  waterSplitter = ambientCtx.createChannelSplitter(2);
  waterMerger = ambientCtx.createChannelMerger(2);
  waterLeftDelay = ambientCtx.createDelay(0.02);
  waterRightDelay = ambientCtx.createDelay(0.02);
  waterPhaseLfo = ambientCtx.createOscillator();
  waterPhaseGain = ambientCtx.createGain();
  waterPhaseInvert = ambientCtx.createGain();
  waterPhaseLfo.type = 'sine';
  waterPhaseLfo.frequency.value = WATER_PHASE_RATE_HZ;
  waterPhaseInvert.gain.value = -1;
  waterPhaseLfo.connect(waterPhaseGain);
  waterPhaseGain.connect(waterLeftDelay.delayTime);
  waterPhaseGain.connect(waterPhaseInvert);
  waterPhaseInvert.connect(waterRightDelay.delayTime);

  waterInput.connect(waterSplitter);
  waterSplitter.connect(waterLeftDelay, 0);
  waterSplitter.connect(waterRightDelay, 1);
  waterLeftDelay.connect(waterMerger, 0, 0);
  waterRightDelay.connect(waterMerger, 0, 1);
  waterMerger.connect(rainFilter);
  rainFilter.connect(shelterFilter);
  shelterFilter.connect(rainGain);
  rainGain.connect(masterGain);

  windLfo.connect(windLfoGain);
  windLfoGain.connect(windFilter.frequency);
  windSource.connect(windFilter);
  windFilter.connect(windGain);
  windGain.connect(masterGain);

  widthSplitter = ambientCtx.createChannelSplitter(2);
  widthMerger = ambientCtx.createChannelMerger(2);
  widthL2L = ambientCtx.createGain();
  widthR2L = ambientCtx.createGain();
  widthL2R = ambientCtx.createGain();
  widthR2R = ambientCtx.createGain();

  masterGain.connect(widthSplitter);
  widthSplitter.connect(widthL2L, 0);
  widthSplitter.connect(widthL2R, 0);
  widthSplitter.connect(widthR2L, 1);
  widthSplitter.connect(widthR2R, 1);

  widthL2L.connect(widthMerger, 0, 0);
  widthR2L.connect(widthMerger, 0, 0);
  widthL2R.connect(widthMerger, 0, 1);
  widthR2R.connect(widthMerger, 0, 1);

  aeroSplitter = ambientCtx.createChannelSplitter(2);
  aeroMerger = ambientCtx.createChannelMerger(2);
  aeroLeftDelay = ambientCtx.createDelay(1.0);
  aeroRightDelay = ambientCtx.createDelay(1.0);
  aeroLfoGain = ambientCtx.createGain();
  aeroLfoInvert = ambientCtx.createGain();
  aeroLfoInvert.gain.value = -1;

  aeroLfoGain.connect(aeroLeftDelay.delayTime);
  aeroLfoGain.connect(aeroLfoInvert);
  aeroLfoInvert.connect(aeroRightDelay.delayTime);

  widthMerger.connect(aeroSplitter);
  aeroSplitter.connect(aeroLeftDelay, 0);
  aeroSplitter.connect(aeroRightDelay, 1);
  aeroLeftDelay.connect(aeroMerger, 0, 0);
  aeroRightDelay.connect(aeroMerger, 0, 1);

  aeroMerger.connect(ambientCtx.destination);
  applySettings(nextSettings);

  if (fadeInDuration > 0 && masterGain && ambientCtx) {
    const now = ambientCtx.currentTime;
    masterGain.gain.cancelScheduledValues(now);
    masterGain.gain.setValueAtTime(0, now);
    masterGain.gain.linearRampToValueAtTime(nextSettings.masterVolume, now + fadeInDuration);
  }

  loadAssets(ambientCtx).then(() => {
    if (!ambientCtx || !waterInput) return;
    startRainLoop(currentSettings.rainLoopMode);
    scheduleAllDrops();
    scheduleThunder();
  });

  try {
    windSource.start(0);
    windLfo.start(0);
    waterPhaseLfo.start(0);
  } catch (err) {
    console.error("Failed to start OaNature oscillators:", err);
  }
};

export const setAmbientSettings = (settings: Partial<OaNatureSettings>) => {
  applySettings(normalizeSettings(settings));
};

export const setAmbientVolume = (volume: number) => {
  setAmbientSettings({ masterVolume: volume });
};

export const stopAmbientSound = (fadeOutDuration = 0) => {
  if (stopFadeTimer) { clearTimeout(stopFadeTimer); stopFadeTimer = null; }
  if (fadeOutDuration > 0 && masterGain && ambientCtx) {
    const now = ambientCtx.currentTime;
    masterGain.gain.cancelScheduledValues(now);
    masterGain.gain.setValueAtTime(masterGain.gain.value, now);
    masterGain.gain.linearRampToValueAtTime(0, now + fadeOutDuration);
    stopFadeTimer = setTimeout(() => { stopFadeTimer = null; doStopAmbient(); }, fadeOutDuration * 1000);
    return;
  }
  doStopAmbient();
};

const doStopAmbient = () => {
  if (stopFadeTimer) { clearTimeout(stopFadeTimer); stopFadeTimer = null; }
  dropTimers.forEach((_, index) => clearDropTimer(index));
  if (thunderTimer) { clearTimeout(thunderTimer); thunderTimer = null; }
  try {
    rainSource?.stop();
    windSource?.stop();
    windLfo?.stop();
    waterPhaseLfo?.stop();
    aeroLfo?.stop();
  } catch (_) {
    // Nodes can already be stopped during fast window shutdowns.
  }

  rainSource?.disconnect();
  windSource?.disconnect();
  windLfo?.disconnect();
  windLfoGain?.disconnect();
  waterInput?.disconnect();
  rainFilter?.disconnect();
  shelterFilter?.disconnect();
  windFilter?.disconnect();
  rainGain?.disconnect();
  windGain?.disconnect();
  masterGain?.disconnect();

  waterSplitter?.disconnect();
  waterLeftDelay?.disconnect();
  waterRightDelay?.disconnect();
  waterMerger?.disconnect();
  waterPhaseLfo?.disconnect();
  waterPhaseGain?.disconnect();
  waterPhaseInvert?.disconnect();

  widthSplitter?.disconnect();
  widthL2L?.disconnect();
  widthR2L?.disconnect();
  widthL2R?.disconnect();
  widthR2R?.disconnect();
  widthMerger?.disconnect();

  if (aeroRandomTimer) clearInterval(aeroRandomTimer);
  aeroRandomTimer = null;
  aeroLfo?.disconnect();
  aeroLfoGain?.disconnect();
  aeroLfoInvert?.disconnect();
  aeroLeftDelay?.disconnect();
  aeroRightDelay?.disconnect();
  aeroSplitter?.disconnect();
  aeroMerger?.disconnect();

  ambientCtx?.close();

  ambientCtx = null;
  rainSource = null;
  windSource = null;
  masterGain = null;
  rainGain = null;
  windGain = null;
  rainFilter = null;
  shelterFilter = null;
  windFilter = null;
  windLfo = null;
  windLfoGain = null;
  waterInput = null;
  currentRainLoopMode = null;

  waterSplitter = null;
  waterMerger = null;
  waterLeftDelay = null;
  waterRightDelay = null;
  waterPhaseLfo = null;
  waterPhaseGain = null;
  waterPhaseInvert = null;

  widthSplitter = null;
  widthMerger = null;
  widthL2L = null;
  widthR2L = null;
  widthL2R = null;
  widthR2R = null;
};
