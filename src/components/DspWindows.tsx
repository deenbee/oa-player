import React, { useState, useEffect, useRef } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { useThemeSync } from '../hooks/useThemeSync';
import { Sliders, RefreshCw, X, Power, Save, Download, Trash2, ChevronLeft, ChevronRight, Settings as SettingsIcon, Activity } from 'lucide-react';
import { translations } from '../translations';
import { CartridgeSelector } from './CartridgeSelector';
import { PreampsSelector } from './PreampsSelector';
import { CassetteSelector } from './CassetteSelector';
import { HeadsSelector } from './HeadsSelector';
import {
  WOW_RATE_MIN, WOW_RATE_MAX, WOW_RATE_STEP,
  WOW_DEPTH_MIN, WOW_DEPTH_MAX, WOW_DEPTH_STEP,
  FLUTTER_RATE_MIN, FLUTTER_RATE_MAX, FLUTTER_RATE_STEP,
  FLUTTER_DEPTH_MIN, FLUTTER_DEPTH_MAX, FLUTTER_DEPTH_STEP
} from '../audio/PreampEngine';
import dspPresetData from '../dsp_presets.json';

const IS_DEV_BUILD = !window.location.search.includes('built');

const LED_COLORS: Record<string, { normal: string; mid: string; warning: string; peak: string }> = {
  classic: { normal: '#22c55e', mid: '#eab308', warning: '#f97316', peak: '#ef4444' },
  cyber: { normal: '#3b82f6', mid: '#00f0ff', warning: '#a855f7', peak: '#d946ef' },
  aurora: { normal: '#00f5d4', mid: '#8b5cf6', warning: '#ec4899', peak: '#facc15' }
};

export interface DspPreset {
  id: string;
  name: string;
  readonly: boolean;
  settings: any;
}

const SELECTED_DSP_PRESET_STORAGE_KEY = 'selectedDspPresetId';
const USER_DSP_PRESETS_STORAGE_KEY = 'userDspPresets';
const DEFAULT_DSP_PRESETS: DspPreset[] = ((dspPresetData as any).presets || []) as DspPreset[];
const SELECTED_DSP_PRESET_STORAGE_KEY_DEFAULT = DEFAULT_DSP_PRESETS[0]?.id || '';

function getLS<T>(key: string, fallback: T): T {
  try {
    const v = localStorage.getItem(key);
    if (v === null || v === undefined) return fallback;
    return JSON.parse(v) as T;
  } catch {
    return fallback;
  }
}

function setLS(key: string, value: any) {
  localStorage.setItem(key, JSON.stringify(value));
}

function cycleSelectValue<T extends { value: string }>(options: T[], currentValue: string, callback: (value: string) => void, direction: 1 | -1) {
  const idx = options.findIndex(o => o.value === currentValue);
  if (idx === -1) return;
  const newIdx = (idx + direction + options.length) % options.length;
  callback(options[newIdx].value);
}

export default function DspWindows() {
  const { isLight } = useThemeSync();
  const [language, setLanguage] = useState(() => {
    const saved = localStorage.getItem('language');
    if (saved) return saved;
    const sysLang = window.navigator.language.split('-')[0];
    return translations[sysLang] ? sysLang : 'en';
  });

  const t = (key: keyof typeof translations['en']) => {
    return translations[language]?.[key] || translations['en']?.[key] || key;
  };

  useEffect(() => {
    const handleStorage = (e: StorageEvent) => {
      if (e.key === 'language' && e.newValue) setLanguage(e.newValue);
    };
    window.addEventListener('storage', handleStorage);
    return () => window.removeEventListener('storage', handleStorage);
  }, []);

  // Poll localStorage for state changes from other windows (effects windows, App.tsx)
  useEffect(() => {
    const syncFromStorage = () => {
      // Window-open states
      const newShowHighsExciter = localStorage.getItem('showHighsExciter') === 'true';
      const newShowReverb = localStorage.getItem('showReverb') === 'true';
      const newShowAgc = localStorage.getItem('showAgc') === 'true';
      const newShowEqualizer = localStorage.getItem('showEqualizer') === 'true';
      const newShowDigitalToReel = localStorage.getItem('showDigitalToReel') === 'true';
      const newShowLimiterWindow = localStorage.getItem('showLimiterWindow') === 'true';
      const newShowAdvancedBass = localStorage.getItem('showAdvancedBassWindow') === 'true';
      const newShowAdvancedStereo = localStorage.getItem('showAdvancedStereoWindow') === 'true';
      const newShowNaturalDynamics = localStorage.getItem('showNaturalDynamics') === 'true';
      const newShowOaNature = localStorage.getItem('showOaNature') === 'true';
      setShowHighsExciter(prev => prev !== newShowHighsExciter ? newShowHighsExciter : prev);
      setShowReverb(prev => prev !== newShowReverb ? newShowReverb : prev);
      setShowAgc(prev => prev !== newShowAgc ? newShowAgc : prev);
      setShowEqualizer(prev => prev !== newShowEqualizer ? newShowEqualizer : prev);
      setShowDigitalToReel(prev => prev !== newShowDigitalToReel ? newShowDigitalToReel : prev);
      setShowLimiterWindow(prev => prev !== newShowLimiterWindow ? newShowLimiterWindow : prev);
      setShowAdvancedBassWindow(prev => prev !== newShowAdvancedBass ? newShowAdvancedBass : prev);
      setShowAdvancedStereoWindow(prev => prev !== newShowAdvancedStereo ? newShowAdvancedStereo : prev);
      setShowNaturalDynamics(prev => prev !== newShowNaturalDynamics ? newShowNaturalDynamics : prev);
      setShowOaNature(prev => prev !== newShowOaNature ? newShowOaNature : prev);

      // Effect-enabled states
      const newHighsExciterEnabled = localStorage.getItem('highsExciterEnabled') === 'true';
      const newReverbEnabled = localStorage.getItem('reverbEnabled') === 'true';
      const newAgcEnabled = localStorage.getItem('agcEnabled') === 'true';
      const newEqEnabled = localStorage.getItem('eqEnabled') === 'true';
      const newDigitalToReelEnabled = localStorage.getItem('digitalToReelEnabled') === 'true';
      const newMasterLimiterEnabled = localStorage.getItem('masterLimiterEnabled') === 'true';
      const newAdvancedBassEnabled = localStorage.getItem('advancedBassEnabled') !== 'false';
      const newAdvancedStereoEnabled = localStorage.getItem('advancedStereoEnabled') !== 'false';
      const newNaturalDynamicsEnabled = localStorage.getItem('naturalDynamicsEnabled') === 'true';
      const newOaNatureEnabled = localStorage.getItem('oaNatureEnabled') === 'true';
      setHighsExciterEnabled(prev => prev !== newHighsExciterEnabled ? newHighsExciterEnabled : prev);
      setReverbEnabled(prev => prev !== newReverbEnabled ? newReverbEnabled : prev);
      setAgcEnabled(prev => prev !== newAgcEnabled ? newAgcEnabled : prev);
      setEqEnabled(prev => prev !== newEqEnabled ? newEqEnabled : prev);
      setDigitalToReelEnabled(prev => prev !== newDigitalToReelEnabled ? newDigitalToReelEnabled : prev);
      setMasterLimiterEnabled(prev => prev !== newMasterLimiterEnabled ? newMasterLimiterEnabled : prev);
      setAdvancedBassEnabled(prev => prev !== newAdvancedBassEnabled ? newAdvancedBassEnabled : prev);
      setAdvancedStereoEnabled(prev => prev !== newAdvancedStereoEnabled ? newAdvancedStereoEnabled : prev);
      setNaturalDynamicsEnabled(prev => prev !== newNaturalDynamicsEnabled ? newNaturalDynamicsEnabled : prev);
      setOaNatureEnabled(prev => prev !== newOaNatureEnabled ? newOaNatureEnabled : prev);
    };
    const interval = setInterval(syncFromStorage, 300);
    return () => clearInterval(interval);
  }, []);

  useEffect(() => {
    const savedOpacity = localStorage.getItem('opacity');
    document.documentElement.style.setProperty('--bg-alpha', savedOpacity || '0.95');
  }, []);

  useEffect(() => {
    window.ipcRenderer.send('dsp-window-ready');
  }, []);

  const closeWindow = () => {
    window.ipcRenderer.send('close-dsp');
  };

  // ====== STATE FROM LOCALSTORAGE ======
  const [dspTab, setDspTab] = useState<'fx' | 'texture' | 'vinyl' | 'cassette' | 'master'>(() => getLS('dspTab', 'fx'));

  const [dspPresets, setDspPresets] = useState<DspPreset[]>(() => {
    const saved = getLS<DspPreset[] | null>(USER_DSP_PRESETS_STORAGE_KEY, null);
    if (saved && Array.isArray(saved) && saved.length > 0) return saved;
    return DEFAULT_DSP_PRESETS;
  });

  const [selectedDspPresetId, setSelectedDspPresetId] = useState<string>(() => localStorage.getItem(SELECTED_DSP_PRESET_STORAGE_KEY) || SELECTED_DSP_PRESET_STORAGE_KEY_DEFAULT);

  const [dspPresetNameInput, setDspPresetNameInput] = useState('');
  const [showDspPresetNameModal, setShowDspPresetNameModal] = useState(false);
  const [showDspPresetDeleteModal, setShowDspPresetDeleteModal] = useState(false);
  const [showAdvancedBassWindow, setShowAdvancedBassWindow] = useState(() => localStorage.getItem('showAdvancedBassWindow') === 'true');
  const [showAdvancedStereoWindow, setShowAdvancedStereoWindow] = useState(() => localStorage.getItem('showAdvancedStereoWindow') === 'true');
  const [showNaturalDynamics, setShowNaturalDynamics] = useState(() => localStorage.getItem('showNaturalDynamics') === 'true');
  const [showHighsExciter, setShowHighsExciter] = useState(() => localStorage.getItem('showHighsExciter') === 'true');
  const [showReverb, setShowReverb] = useState(() => localStorage.getItem('showReverb') === 'true');
  const [showAgc, setShowAgc] = useState(() => localStorage.getItem('showAgc') === 'true');
  const [showEqualizer, setShowEqualizer] = useState(() => localStorage.getItem('showEqualizer') === 'true');
  const [showDigitalToReel, setShowDigitalToReel] = useState(() => localStorage.getItem('showDigitalToReel') === 'true');
  const [showLimiterWindow, setShowLimiterWindow] = useState(() => localStorage.getItem('showLimiterWindow') === 'true');

  // Texture
  const [textureEffect, setTextureEffect] = useState<'clean' | 'vinyl' | 'cassette'>(() => (localStorage.getItem('textureEffect') as any) || 'clean');
  const [textureMix, setTextureMix] = useState<number>(() => parseFloat(localStorage.getItem('textureMix') || '35'));
  const [vinylNoiseVol, setVinylNoiseVol] = useState<number>(() => parseFloat(localStorage.getItem('vinylNoiseVol') || '0.02'));
  const [vinylClicksVol, setVinylClicksVol] = useState<number>(() => parseFloat(localStorage.getItem('vinylClicksVol') || '0.6'));
  const [vinylCrackleVol, setVinylCrackleVol] = useState<number>(() => parseFloat(localStorage.getItem('vinylCrackleVol') || '0.01'));
  const [vinylModulationEnabled, setVinylModulationEnabled] = useState<boolean>(() => localStorage.getItem('vinylModulationEnabled') === 'true');
  const [vinylWowRate, setVinylWowRate] = useState<number>(() => parseFloat(localStorage.getItem('vinylWowRate') || '0.75'));
  const [vinylWowDepth, setVinylWowDepth] = useState<number>(() => parseFloat(localStorage.getItem('vinylWowDepth') || '1'));
  const [vinylFlutterRate, setVinylFlutterRate] = useState<number>(() => parseFloat(localStorage.getItem('vinylFlutterRate') || '1.3'));
  const [vinylFlutterDepth, setVinylFlutterDepth] = useState<number>(() => parseFloat(localStorage.getItem('vinylFlutterDepth') || '0.5'));

  // Vinyl
  const [vinylCartridge, setVinylCartridge] = useState<string>(() => localStorage.getItem('vinylCartridge') || 'retro');
  const [vinylCrackleType, setVinylCrackleType] = useState<string>(() => localStorage.getItem('vinylCrackleType') || 'MC');
  const [vinylPreamp, setVinylPreamp] = useState<string>(() => localStorage.getItem('vinylPreamp') || 'digital');
  const [vinylSubTab, setVinylSubTab] = useState<'cartridge' | 'preamp'>(() => (localStorage.getItem('vinylSubTab') as any) || 'cartridge');

  // Cassette
  const [cassetteType, setCassetteType] = useState<string>(() => localStorage.getItem('cassetteType') || 'type1');
  const [cassetteHead, setCassetteHead] = useState<string>(() => localStorage.getItem('cassetteHead') || 'standard');
  const [cassetteSubTab, setCassetteSubTab] = useState<'tape' | 'heads'>(() => (localStorage.getItem('cassetteSubTab') as any) || 'tape');

  // OA Nature
  const [showOaNature, setShowOaNature] = useState<boolean>(() => localStorage.getItem('showOaNature') === 'true');
  const [oaNatureEnabled, setOaNatureEnabled] = useState<boolean>(() => localStorage.getItem('oaNatureEnabled') === 'true');
  const [oaNatureMusicDepth, setOaNatureMusicDepth] = useState<number>(() => parseFloat(localStorage.getItem('oaNatureMusicDepth') || '0'));
  const [oaNatureMasterVolume, setOaNatureMasterVolume] = useState<number>(() => parseFloat(localStorage.getItem('oaNatureMasterVolume') || '0.3'));
  const [oaNatureRainVolume, setOaNatureRainVolume] = useState<number>(() => parseFloat(localStorage.getItem('oaNatureRainVolume') || '0.75'));
  const [oaNatureWindVolume, setOaNatureWindVolume] = useState<number>(() => parseFloat(localStorage.getItem('oaNatureWindVolume') || '0.24'));
  const [oaNatureRainTone, setOaNatureRainTone] = useState<number>(() => parseFloat(localStorage.getItem('oaNatureRainTone') || '920'));
  const [oaNatureWindIntensity, setOaNatureWindIntensity] = useState<number>(() => parseFloat(localStorage.getItem('oaNatureWindIntensity') || '0.18'));
  const [oaNatureWindowClosed, setOaNatureWindowClosed] = useState<boolean>(() => localStorage.getItem('oaNatureWindowClosed') === 'true');
  const [oaNatureStereoWidth, setOaNatureStereoWidth] = useState<number>(() => parseFloat(localStorage.getItem('oaNatureStereoWidth') || '1'));
  const [oaNatureAeroPhaseDepth, setOaNatureAeroPhaseDepth] = useState<number>(() => parseFloat(localStorage.getItem('oaNatureAeroPhaseDepth') || '0'));
  const [oaNatureAeroPhaseRate, setOaNatureAeroPhaseRate] = useState<number>(() => parseFloat(localStorage.getItem('oaNatureAeroPhaseRate') || '0.35'));
  const [oaNatureAeroPhaseWaveform, setOaNatureAeroPhaseWaveform] = useState<string>(() => localStorage.getItem('oaNatureAeroPhaseWaveform') || 'sine');
  const [oaNatureRainLoopMode, setOaNatureRainLoopMode] = useState<string>(() => localStorage.getItem('oaNatureRainLoopMode') || 'loop1');
  const [oaNatureDropDensities, setOaNatureDropDensities] = useState<number[]>(() => {
    try {
      const v = localStorage.getItem('oaNatureDropDensities');
      return v ? JSON.parse(v) : [0, 0, 0, 0, 0];
    } catch { return [0, 0, 0, 0, 0]; }
  });
  const [oaNatureThunderVolume, setOaNatureThunderVolume] = useState<number>(() => parseFloat(localStorage.getItem('oaNatureThunderVolume') || '0'));
  const [oaNatureThunderDensity, setOaNatureThunderDensity] = useState<number>(() => parseFloat(localStorage.getItem('oaNatureThunderDensity') || '0'));

  // Master
  const [masterSourceGain, setMasterSourceGain] = useState<number>(() => parseFloat(localStorage.getItem('masterSourceGain') || '0'));
  const [sourceGainPeak, setSourceGainPeak] = useState<number>(-60);
  const [balance, setBalance] = useState<number>(() => parseFloat(localStorage.getItem('balance') || '0'));
  const [bassBoost, setBassBoost] = useState<number>(() => parseFloat(localStorage.getItem('bassBoost') || '0'));
  const [stereoEnhancement, setStereoEnhancement] = useState<number>(() => parseFloat(localStorage.getItem('stereoEnhancement') || '0'));
  const [advancedBassEnabled, setAdvancedBassEnabled] = useState<boolean>(() => localStorage.getItem('advancedBassEnabled') === 'true');
  const [advancedStereoEnabled, setAdvancedStereoEnabled] = useState<boolean>(() => localStorage.getItem('advancedStereoEnabled') === 'true');
  const [pitch432Enabled, setPitch432Enabled] = useState<boolean>(() => localStorage.getItem('pitch432Enabled') === 'true');
  const [naturalDynamicsEnabled, setNaturalDynamicsEnabled] = useState<boolean>(() => localStorage.getItem('naturalDynamicsEnabled') === 'true');
  const [agcEnabled, setAgcEnabled] = useState<boolean>(() => localStorage.getItem('agcEnabled') === 'true');
  const [eqEnabled, setEqEnabled] = useState<boolean>(() => localStorage.getItem('eqEnabled') === 'true');
  const [highsExciterEnabled, setHighsExciterEnabled] = useState<boolean>(() => localStorage.getItem('highsExciterEnabled') === 'true');
  const [masterLimiterEnabled, setMasterLimiterEnabled] = useState<boolean>(() => localStorage.getItem('masterLimiterEnabled') === 'true');
  const [reverbEnabled, setReverbEnabled] = useState<boolean>(() => localStorage.getItem('reverbEnabled') === 'true');
  const [digitalToReelEnabled, setDigitalToReelEnabled] = useState<boolean>(() => localStorage.getItem('digitalToReelEnabled') === 'true');

  // Advanced Bass parameters
  const [advancedBassPlacement, setAdvancedBassPlacement] = useState<string>(() => localStorage.getItem('advancedBassPlacement') || 'post-texture');
  const [hpfCleaner, setHpfCleaner] = useState<number>(() => parseFloat(localStorage.getItem('hpfCleaner') || '0'));
  const [bassEq60, setBassEq60] = useState<number>(() => parseFloat(localStorage.getItem('bassEq60') || '0'));
  const [bassEq100, setBassEq100] = useState<number>(() => parseFloat(localStorage.getItem('bassEq100') || '0'));
  const [bassEq300, setBassEq300] = useState<number>(() => parseFloat(localStorage.getItem('bassEq300') || '0'));
  const [trueBass1Hz, setTrueBass1Hz] = useState<number>(() => parseFloat(localStorage.getItem('trueBass1Hz') || '55'));
  const [trueBass1Strength, setTrueBass1Strength] = useState<number>(() => parseFloat(localStorage.getItem('trueBass1Strength') || '0'));
  const [trueBass2Hz, setTrueBass2Hz] = useState<number>(() => parseFloat(localStorage.getItem('trueBass2Hz') || '95'));
  const [trueBass2Strength, setTrueBass2Strength] = useState<number>(() => parseFloat(localStorage.getItem('trueBass2Strength') || '0'));

  // Advanced Stereo parameters
  const [stereoImage, setStereoImage] = useState<number>(() => parseFloat(localStorage.getItem('stereoImage') || '0'));
  const [stereoPhase, setStereoPhase] = useState<number>(() => parseFloat(localStorage.getItem('stereoPhase') || '0'));
  const [stereoDelay, setStereoDelay] = useState<number>(() => parseFloat(localStorage.getItem('stereoDelay') || '0'));
  const [stereoAmbience, setStereoAmbience] = useState<number>(() => parseFloat(localStorage.getItem('stereoAmbience') || '0'));
  const [fakeStereo, setFakeStereo] = useState<boolean>(() => localStorage.getItem('fakeStereo') === 'true');
  const [centerBassFreq, setCenterBassFreq] = useState<number>(() => parseFloat(localStorage.getItem('centerBassFreq') || '0'));

  // Highs Exciter parameters
  const [highsExciterStrength, setHighsExciterStrength] = useState<number>(() => parseFloat(localStorage.getItem('highsExciterStrength') || '0'));
  const [highsExciterNoEffectBelow, setHighsExciterNoEffectBelow] = useState<number>(() => parseFloat(localStorage.getItem('highsExciterNoEffectBelow') || '2000'));
  const [highsExciterFullEffectAbove, setHighsExciterFullEffectAbove] = useState<number>(() => parseFloat(localStorage.getItem('highsExciterFullEffectAbove') || '6000'));
  const [highsExciterLpf, setHighsExciterLpf] = useState<number>(() => parseFloat(localStorage.getItem('highsExciterLpf') || '20000'));
  const [highsExciterInvertPhase, setHighsExciterInvertPhase] = useState<boolean>(() => localStorage.getItem('highsExciterInvertPhase') === 'true');
  const [highsExciterSwapChannels, setHighsExciterSwapChannels] = useState<boolean>(() => localStorage.getItem('highsExciterSwapChannels') === 'true');

  // Master Limiter parameters
  const [masterLimiterThreshold, setMasterLimiterThreshold] = useState<number>(() => parseFloat(localStorage.getItem('masterLimiterThreshold') || '-1'));
  const [masterLimiterRatio, setMasterLimiterRatio] = useState<number>(() => parseFloat(localStorage.getItem('masterLimiterRatio') || '4'));
  const [masterLimiterAttack, setMasterLimiterAttack] = useState<number>(() => parseFloat(localStorage.getItem('masterLimiterAttack') || '0.5'));
  const [masterMaximizer, setMasterMaximizer] = useState<boolean>(() => localStorage.getItem('masterMaximizer') === 'true');

  // Reverb parameters
  const [reverbMix, setReverbMix] = useState<number>(() => parseFloat(localStorage.getItem('reverbMix') || '0.3'));
  const [reverbSize, setReverbSize] = useState<number>(() => parseFloat(localStorage.getItem('reverbSize') || '0.5'));
  const [reverbDecay, setReverbDecay] = useState<number>(() => parseFloat(localStorage.getItem('reverbDecay') || '0.5'));
  const [reverbDamping, setReverbDamping] = useState<number>(() => parseFloat(localStorage.getItem('reverbDamping') || '0.5'));
  const [reverbWide, setReverbWide] = useState<number>(() => {
    const val = localStorage.getItem('reverbWide');
    if (val === 'true') return 1.0;
    if (val === 'false') return 0.0;
    const parsed = parseFloat(val || '');
    return isNaN(parsed) ? 0.1 : parsed;
  });

  // AGC parameters
  const [agcPreEq, setAgcPreEq] = useState<boolean>(() => localStorage.getItem('agcPreEq') === 'true');
  const [agcThreshold, setAgcThreshold] = useState<number>(() => parseFloat(localStorage.getItem('agcThreshold') || '-12'));
  const [agcKnee, setAgcKnee] = useState<number>(() => parseFloat(localStorage.getItem('agcKnee') || '40'));
  const [agcRatio, setAgcRatio] = useState<number>(() => parseFloat(localStorage.getItem('agcRatio') || '4'));
  const [agcAttack, setAgcAttack] = useState<number>(() => parseFloat(localStorage.getItem('agcAttack') || '0.42'));
  const [agcRelease, setAgcRelease] = useState<number>(() => parseFloat(localStorage.getItem('agcRelease') || '1.05'));

  // EQ parameters
  const [eqGains, setEqGains] = useState<number[]>(() => {
    try {
      const v = localStorage.getItem('eqGains');
      return v ? JSON.parse(v) : Array(10).fill(0);
    } catch { return Array(10).fill(0); }
  });
  const [eqMode, setEqMode] = useState<number>(() => parseInt(localStorage.getItem('eqMode') || '10', 10));

  // Natural Dynamics parameters
  const [naturalDynamicsMultiplier, setNaturalDynamicsMultiplier] = useState<number>(() => parseFloat(localStorage.getItem('naturalDynamicsGlobalMultiplier') || '0.8'));
  const [naturalDynamicsThreshold, setNaturalDynamicsThreshold] = useState<number>(() => parseFloat(localStorage.getItem('naturalDynamicsThreshold') || '-12'));
  const [naturalDynamicsAttack, setNaturalDynamicsAttack] = useState<number>(() => parseFloat(localStorage.getItem('naturalDynamicsAttack') || '10'));
  const [naturalDynamicsRelease, setNaturalDynamicsRelease] = useState<number>(() => parseFloat(localStorage.getItem('naturalDynamicsRelease') || '100'));
  const [naturalDynamicsCrossovers, setNaturalDynamicsCrossovers] = useState<number[]>(() => {
    try {
      const v = localStorage.getItem('naturalDynamicsCrossovers');
      return v ? JSON.parse(v) : [60, 150, 400, 1000, 2500, 6000];
    } catch { return [60, 150, 400, 1000, 2500, 6000]; }
  });
  const [naturalDynamicsIntensities, setNaturalDynamicsIntensities] = useState<number[]>(() => {
    try {
      const v = localStorage.getItem('naturalDynamicsIntensities');
      return v ? JSON.parse(v) : Array(6).fill(0);
    } catch { return Array(6).fill(0); }
  });
  const [naturalDynamicsPlacement, setNaturalDynamicsPlacement] = useState<string>(() => localStorage.getItem('naturalDynamicsPlacement') || 'pre-tone');

  // DTR parameters
  const [dtrDrive, setDtrDrive] = useState<number>(() => parseFloat(localStorage.getItem('dtrDrive') || '0.5'));
  const [dtrTapeHiss, setDtrTapeHiss] = useState<number>(() => parseFloat(localStorage.getItem('dtrTapeHiss') || '0.3'));
  const [dtrWowFreq, setDtrWowFreq] = useState<number>(() => parseFloat(localStorage.getItem('dtrWowFreq') || '0.5'));
  const [dtrWowDepth, setDtrWowDepth] = useState<number>(() => parseFloat(localStorage.getItem('dtrWowDepth') || '0.3'));
  const [dtrFlutterFreq, setDtrFlutterFreq] = useState<number>(() => parseFloat(localStorage.getItem('dtrFlutterFreq') || '5'));
  const [dtrFlutterDepth, setDtrFlutterDepth] = useState<number>(() => parseFloat(localStorage.getItem('dtrFlutterDepth') || '0.2'));
  const [dtrTapeSpeed, setDtrTapeSpeed] = useState<string>(() => localStorage.getItem('dtrTapeSpeed') || '15ips');
  const [dtrTapeWidth, setDtrTapeWidth] = useState<string>(() => localStorage.getItem('dtrTapeWidth') || '1/4');
  const [dtrAeroPhaseDepth, setDtrAeroPhaseDepth] = useState<number>(() => parseFloat(localStorage.getItem('dtrAeroPhaseDepth') || '0'));
  const [dtrAeroPhaseRate, setDtrAeroPhaseRate] = useState<number>(() => parseFloat(localStorage.getItem('dtrAeroPhaseRate') || '0.5'));
  const [dtrAeroPhaseWaveform, setDtrAeroPhaseWaveform] = useState<string>(() => localStorage.getItem('dtrAeroPhaseWaveform') || 'sine');

  const [vinylSpeed, setVinylSpeed] = useState<'33' | '45'>(() => (localStorage.getItem('vinylSpeed') as any) || '33');
  const [vuMeterStyle, setVuMeterStyle] = useState<'classic' | 'cyber' | 'aurora'>(() => (localStorage.getItem('vuMeterStyle') as any) || 'classic');

  // ====== PERSIST STATE TO LOCALSTORAGE ======
  useEffect(() => { setLS('dspTab', dspTab); }, [dspTab]);

  useEffect(() => {
    const isMaster = dspTab === 'master';
    const isTextureVinyl = dspTab === 'texture' && textureEffect === 'vinyl';
    const isTextureNarrow = dspTab === 'texture' && (textureEffect === 'clean' || textureEffect === 'cassette');
    const isNarrowTab = dspTab === 'fx' || dspTab === 'vinyl' || dspTab === 'cassette';
    let width = 630;
    if (isMaster || isTextureVinyl) width = Math.round(630 * 1.1);
    else if (isTextureNarrow) width = Math.round(630 * 0.85);
    else if (isNarrowTab) width = Math.round(630 * 0.80);
    window.ipcRenderer.send('resize-dsp', width, 550);
  }, [dspTab, textureEffect]);

  // Sync window-open state with the actual effect windows
  useEffect(() => {
    const cleanups: Array<() => void> = [];
    cleanups.push(window.ipcRenderer.on('equalizer-closed', () => setShowEqualizer(false)));
    cleanups.push(window.ipcRenderer.on('reverb-closed', () => setShowReverb(false)));
    cleanups.push(window.ipcRenderer.on('agc-closed', () => setShowAgc(false)));
    cleanups.push(window.ipcRenderer.on('highs-exciter-closed', () => setShowHighsExciter(false)));
    cleanups.push(window.ipcRenderer.on('digital-to-reel-closed', () => setShowDigitalToReel(false)));
    cleanups.push(window.ipcRenderer.on('limiter-closed', () => setShowLimiterWindow(false)));
    cleanups.push(window.ipcRenderer.on('advanced-bass-closed', () => setShowAdvancedBassWindow(false)));
    cleanups.push(window.ipcRenderer.on('advanced-stereo-closed', () => setShowAdvancedStereoWindow(false)));
    cleanups.push(window.ipcRenderer.on('natural-dynamics-closed', () => setShowNaturalDynamics(false)));
    cleanups.push(window.ipcRenderer.on('oa-nature-closed', () => setShowOaNature(false)));
    return () => { cleanups.forEach(fn => fn()); };
  }, []);
  useEffect(() => { setLS(USER_DSP_PRESETS_STORAGE_KEY, dspPresets); }, [dspPresets]);
  useEffect(() => { localStorage.setItem(SELECTED_DSP_PRESET_STORAGE_KEY, selectedDspPresetId); }, [selectedDspPresetId]);
  useEffect(() => { localStorage.setItem('showAdvancedBassWindow', String(showAdvancedBassWindow)); }, [showAdvancedBassWindow]);
  useEffect(() => { localStorage.setItem('showAdvancedStereoWindow', String(showAdvancedStereoWindow)); }, [showAdvancedStereoWindow]);
  useEffect(() => { localStorage.setItem('showNaturalDynamics', String(showNaturalDynamics)); }, [showNaturalDynamics]);
  useEffect(() => { localStorage.setItem('showHighsExciter', String(showHighsExciter)); }, [showHighsExciter]);
  useEffect(() => { localStorage.setItem('showReverb', String(showReverb)); }, [showReverb]);
  useEffect(() => { localStorage.setItem('showAgc', String(showAgc)); }, [showAgc]);
  useEffect(() => { localStorage.setItem('showEqualizer', String(showEqualizer)); }, [showEqualizer]);
  useEffect(() => { localStorage.setItem('showDigitalToReel', String(showDigitalToReel)); }, [showDigitalToReel]);
  useEffect(() => { localStorage.setItem('showLimiterWindow', String(showLimiterWindow)); }, [showLimiterWindow]);
  useEffect(() => { localStorage.setItem('showOaNature', String(showOaNature)); }, [showOaNature]);
  useEffect(() => { localStorage.setItem('textureEffect', textureEffect); }, [textureEffect]);
  useEffect(() => { localStorage.setItem('textureMix', String(textureMix)); }, [textureMix]);
  useEffect(() => { localStorage.setItem('vinylNoiseVol', String(vinylNoiseVol)); }, [vinylNoiseVol]);
  useEffect(() => { localStorage.setItem('vinylClicksVol', String(vinylClicksVol)); }, [vinylClicksVol]);
  useEffect(() => { localStorage.setItem('vinylCrackleVol', String(vinylCrackleVol)); }, [vinylCrackleVol]);
  useEffect(() => { localStorage.setItem('vinylModulationEnabled', String(vinylModulationEnabled)); }, [vinylModulationEnabled]);
  useEffect(() => { localStorage.setItem('vinylWowRate', String(vinylWowRate)); }, [vinylWowRate]);
  useEffect(() => { localStorage.setItem('vinylWowDepth', String(vinylWowDepth)); }, [vinylWowDepth]);
  useEffect(() => { localStorage.setItem('vinylFlutterRate', String(vinylFlutterRate)); }, [vinylFlutterRate]);
  useEffect(() => { localStorage.setItem('vinylFlutterDepth', String(vinylFlutterDepth)); }, [vinylFlutterDepth]);
  useEffect(() => { localStorage.setItem('vinylCartridge', vinylCartridge); }, [vinylCartridge]);
  useEffect(() => { localStorage.setItem('vinylCrackleType', vinylCrackleType); }, [vinylCrackleType]);
  useEffect(() => { localStorage.setItem('vinylPreamp', vinylPreamp); }, [vinylPreamp]);
  useEffect(() => { localStorage.setItem('vinylSubTab', vinylSubTab); }, [vinylSubTab]);
  useEffect(() => { localStorage.setItem('cassetteType', cassetteType); }, [cassetteType]);
  useEffect(() => { localStorage.setItem('cassetteHead', cassetteHead); }, [cassetteHead]);
  useEffect(() => { localStorage.setItem('cassetteSubTab', cassetteSubTab); }, [cassetteSubTab]);
  useEffect(() => { localStorage.setItem('oaNatureEnabled', String(oaNatureEnabled)); }, [oaNatureEnabled]);
  useEffect(() => { localStorage.setItem('oaNatureMusicDepth', String(oaNatureMusicDepth)); }, [oaNatureMusicDepth]);
  useEffect(() => { localStorage.setItem('oaNatureMasterVolume', String(oaNatureMasterVolume)); }, [oaNatureMasterVolume]);
  useEffect(() => { localStorage.setItem('oaNatureRainVolume', String(oaNatureRainVolume)); }, [oaNatureRainVolume]);
  useEffect(() => { localStorage.setItem('oaNatureWindVolume', String(oaNatureWindVolume)); }, [oaNatureWindVolume]);
  useEffect(() => { localStorage.setItem('oaNatureRainTone', String(oaNatureRainTone)); }, [oaNatureRainTone]);
  useEffect(() => { localStorage.setItem('oaNatureWindIntensity', String(oaNatureWindIntensity)); }, [oaNatureWindIntensity]);
  useEffect(() => { localStorage.setItem('oaNatureWindowClosed', String(oaNatureWindowClosed)); }, [oaNatureWindowClosed]);
  useEffect(() => { localStorage.setItem('oaNatureStereoWidth', String(oaNatureStereoWidth)); }, [oaNatureStereoWidth]);
  useEffect(() => { localStorage.setItem('oaNatureAeroPhaseDepth', String(oaNatureAeroPhaseDepth)); }, [oaNatureAeroPhaseDepth]);
  useEffect(() => { localStorage.setItem('oaNatureAeroPhaseRate', String(oaNatureAeroPhaseRate)); }, [oaNatureAeroPhaseRate]);
  useEffect(() => { localStorage.setItem('oaNatureAeroPhaseWaveform', oaNatureAeroPhaseWaveform); }, [oaNatureAeroPhaseWaveform]);
  useEffect(() => { localStorage.setItem('oaNatureRainLoopMode', oaNatureRainLoopMode); }, [oaNatureRainLoopMode]);
  useEffect(() => { localStorage.setItem('oaNatureDropDensities', JSON.stringify(oaNatureDropDensities)); }, [oaNatureDropDensities]);
  useEffect(() => { localStorage.setItem('oaNatureThunderVolume', String(oaNatureThunderVolume)); }, [oaNatureThunderVolume]);
  useEffect(() => { localStorage.setItem('oaNatureThunderDensity', String(oaNatureThunderDensity)); }, [oaNatureThunderDensity]);
  useEffect(() => { localStorage.setItem('masterSourceGain', String(masterSourceGain)); }, [masterSourceGain]);

  // Poll source gain peak from localStorage (updated by App.tsx)
  useEffect(() => {
    const interval = setInterval(() => {
      const peak = parseFloat(localStorage.getItem('sourceGainPeak') || '-100');
      setSourceGainPeak(peak);
    }, 60);
    return () => clearInterval(interval);
  }, []);
  useEffect(() => { localStorage.setItem('balance', String(balance)); }, [balance]);
  useEffect(() => { localStorage.setItem('bassBoost', String(bassBoost)); }, [bassBoost]);
  useEffect(() => { localStorage.setItem('stereoEnhancement', String(stereoEnhancement)); }, [stereoEnhancement]);
  useEffect(() => { localStorage.setItem('advancedBassEnabled', String(advancedBassEnabled)); }, [advancedBassEnabled]);
  useEffect(() => { localStorage.setItem('advancedStereoEnabled', String(advancedStereoEnabled)); }, [advancedStereoEnabled]);
  useEffect(() => { localStorage.setItem('pitch432Enabled', String(pitch432Enabled)); }, [pitch432Enabled]);
  useEffect(() => { localStorage.setItem('naturalDynamicsEnabled', String(naturalDynamicsEnabled)); }, [naturalDynamicsEnabled]);
  useEffect(() => { localStorage.setItem('agcEnabled', String(agcEnabled)); }, [agcEnabled]);
  useEffect(() => { localStorage.setItem('eqEnabled', String(eqEnabled)); }, [eqEnabled]);
  useEffect(() => { localStorage.setItem('highsExciterEnabled', String(highsExciterEnabled)); }, [highsExciterEnabled]);
  useEffect(() => { localStorage.setItem('masterLimiterEnabled', String(masterLimiterEnabled)); }, [masterLimiterEnabled]);
  useEffect(() => { localStorage.setItem('reverbEnabled', String(reverbEnabled)); }, [reverbEnabled]);
  useEffect(() => { localStorage.setItem('digitalToReelEnabled', String(digitalToReelEnabled)); }, [digitalToReelEnabled]);

  // Persist new states
  useEffect(() => { localStorage.setItem('advancedBassPlacement', advancedBassPlacement); }, [advancedBassPlacement]);
  useEffect(() => { localStorage.setItem('hpfCleaner', String(hpfCleaner)); }, [hpfCleaner]);
  useEffect(() => { localStorage.setItem('bassEq60', String(bassEq60)); }, [bassEq60]);
  useEffect(() => { localStorage.setItem('bassEq100', String(bassEq100)); }, [bassEq100]);
  useEffect(() => { localStorage.setItem('bassEq300', String(bassEq300)); }, [bassEq300]);
  useEffect(() => { localStorage.setItem('trueBass1Hz', String(trueBass1Hz)); }, [trueBass1Hz]);
  useEffect(() => { localStorage.setItem('trueBass1Strength', String(trueBass1Strength)); }, [trueBass1Strength]);
  useEffect(() => { localStorage.setItem('trueBass2Hz', String(trueBass2Hz)); }, [trueBass2Hz]);
  useEffect(() => { localStorage.setItem('trueBass2Strength', String(trueBass2Strength)); }, [trueBass2Strength]);
  useEffect(() => { localStorage.setItem('stereoImage', String(stereoImage)); }, [stereoImage]);
  useEffect(() => { localStorage.setItem('stereoPhase', String(stereoPhase)); }, [stereoPhase]);
  useEffect(() => { localStorage.setItem('stereoDelay', String(stereoDelay)); }, [stereoDelay]);
  useEffect(() => { localStorage.setItem('stereoAmbience', String(stereoAmbience)); }, [stereoAmbience]);
  useEffect(() => { localStorage.setItem('fakeStereo', String(fakeStereo)); }, [fakeStereo]);
  useEffect(() => { localStorage.setItem('centerBassFreq', String(centerBassFreq)); }, [centerBassFreq]);
  useEffect(() => { localStorage.setItem('highsExciterStrength', String(highsExciterStrength)); }, [highsExciterStrength]);
  useEffect(() => { localStorage.setItem('highsExciterNoEffectBelow', String(highsExciterNoEffectBelow)); }, [highsExciterNoEffectBelow]);
  useEffect(() => { localStorage.setItem('highsExciterFullEffectAbove', String(highsExciterFullEffectAbove)); }, [highsExciterFullEffectAbove]);
  useEffect(() => { localStorage.setItem('highsExciterLpf', String(highsExciterLpf)); }, [highsExciterLpf]);
  useEffect(() => { localStorage.setItem('highsExciterInvertPhase', String(highsExciterInvertPhase)); }, [highsExciterInvertPhase]);
  useEffect(() => { localStorage.setItem('highsExciterSwapChannels', String(highsExciterSwapChannels)); }, [highsExciterSwapChannels]);
  useEffect(() => { localStorage.setItem('masterLimiterThreshold', String(masterLimiterThreshold)); }, [masterLimiterThreshold]);
  useEffect(() => { localStorage.setItem('masterLimiterRatio', String(masterLimiterRatio)); }, [masterLimiterRatio]);
  useEffect(() => { localStorage.setItem('masterLimiterAttack', String(masterLimiterAttack)); }, [masterLimiterAttack]);
  useEffect(() => { localStorage.setItem('masterMaximizer', String(masterMaximizer)); }, [masterMaximizer]);
  useEffect(() => { localStorage.setItem('reverbMix', String(reverbMix)); }, [reverbMix]);
  useEffect(() => { localStorage.setItem('reverbSize', String(reverbSize)); }, [reverbSize]);
  useEffect(() => { localStorage.setItem('reverbDecay', String(reverbDecay)); }, [reverbDecay]);
  useEffect(() => { localStorage.setItem('reverbDamping', String(reverbDamping)); }, [reverbDamping]);
  useEffect(() => { localStorage.setItem('reverbWide', String(reverbWide)); }, [reverbWide]);
  useEffect(() => { localStorage.setItem('agcPreEq', String(agcPreEq)); }, [agcPreEq]);
  useEffect(() => { localStorage.setItem('agcThreshold', String(agcThreshold)); }, [agcThreshold]);
  useEffect(() => { localStorage.setItem('agcKnee', String(agcKnee)); }, [agcKnee]);
  useEffect(() => { localStorage.setItem('agcRatio', String(agcRatio)); }, [agcRatio]);
  useEffect(() => { localStorage.setItem('agcAttack', String(agcAttack)); }, [agcAttack]);
  useEffect(() => { localStorage.setItem('agcRelease', String(agcRelease)); }, [agcRelease]);
  useEffect(() => { localStorage.setItem('eqGains', JSON.stringify(eqGains)); }, [eqGains]);
  useEffect(() => { localStorage.setItem('eqMode', String(eqMode)); }, [eqMode]);
  useEffect(() => { localStorage.setItem('naturalDynamicsGlobalMultiplier', String(naturalDynamicsMultiplier)); }, [naturalDynamicsMultiplier]);
  useEffect(() => { localStorage.setItem('naturalDynamicsThreshold', String(naturalDynamicsThreshold)); }, [naturalDynamicsThreshold]);
  useEffect(() => { localStorage.setItem('naturalDynamicsAttack', String(naturalDynamicsAttack)); }, [naturalDynamicsAttack]);
  useEffect(() => { localStorage.setItem('naturalDynamicsRelease', String(naturalDynamicsRelease)); }, [naturalDynamicsRelease]);
  useEffect(() => { localStorage.setItem('naturalDynamicsCrossovers', JSON.stringify(naturalDynamicsCrossovers)); }, [naturalDynamicsCrossovers]);
  useEffect(() => { localStorage.setItem('naturalDynamicsIntensities', JSON.stringify(naturalDynamicsIntensities)); }, [naturalDynamicsIntensities]);
  useEffect(() => { localStorage.setItem('naturalDynamicsPlacement', naturalDynamicsPlacement); }, [naturalDynamicsPlacement]);
  useEffect(() => { localStorage.setItem('dtrDrive', String(dtrDrive)); }, [dtrDrive]);
  useEffect(() => { localStorage.setItem('dtrTapeHiss', String(dtrTapeHiss)); }, [dtrTapeHiss]);
  useEffect(() => { localStorage.setItem('dtrWowFreq', String(dtrWowFreq)); }, [dtrWowFreq]);
  useEffect(() => { localStorage.setItem('dtrWowDepth', String(dtrWowDepth)); }, [dtrWowDepth]);
  useEffect(() => { localStorage.setItem('dtrFlutterFreq', String(dtrFlutterFreq)); }, [dtrFlutterFreq]);
  useEffect(() => { localStorage.setItem('dtrFlutterDepth', String(dtrFlutterDepth)); }, [dtrFlutterDepth]);
  useEffect(() => { localStorage.setItem('dtrTapeSpeed', dtrTapeSpeed); }, [dtrTapeSpeed]);
  useEffect(() => { localStorage.setItem('dtrTapeWidth', dtrTapeWidth); }, [dtrTapeWidth]);
  useEffect(() => { localStorage.setItem('dtrAeroPhaseDepth', String(dtrAeroPhaseDepth)); }, [dtrAeroPhaseDepth]);
  useEffect(() => { localStorage.setItem('dtrAeroPhaseRate', String(dtrAeroPhaseRate)); }, [dtrAeroPhaseRate]);
  useEffect(() => { localStorage.setItem('dtrAeroPhaseWaveform', dtrAeroPhaseWaveform); }, [dtrAeroPhaseWaveform]);

  // ====== PRESET HANDLERS ======
  const applyDspPresetSettings = (settings: any) => {
    if (!settings || typeof settings !== 'object') return;
    try {
    if (settings.textureEffect) setTextureEffect(settings.textureEffect);
    if (typeof settings.textureMix === 'number') setTextureMix(settings.textureMix);
    if (typeof settings.vinylNoiseVol === 'number') setVinylNoiseVol(settings.vinylNoiseVol);
    if (typeof settings.vinylClicksVol === 'number') setVinylClicksVol(settings.vinylClicksVol);
    if (typeof settings.vinylCrackleVol === 'number') setVinylCrackleVol(settings.vinylCrackleVol);
    if (typeof settings.vinylWowRate === 'number') setVinylWowRate(settings.vinylWowRate);
    if (typeof settings.vinylWowDepth === 'number') setVinylWowDepth(settings.vinylWowDepth);
    if (typeof settings.vinylFlutterRate === 'number') setVinylFlutterRate(settings.vinylFlutterRate);
    if (typeof settings.vinylFlutterDepth === 'number') setVinylFlutterDepth(settings.vinylFlutterDepth);
    if (typeof settings.vinylModulationEnabled === 'boolean') setVinylModulationEnabled(settings.vinylModulationEnabled);
    if (settings.vinylCartridge) setVinylCartridge(settings.vinylCartridge);
    if (settings.vinylCrackleType) setVinylCrackleType(settings.vinylCrackleType);
    if (settings.vinylPreamp) setVinylPreamp(settings.vinylPreamp);
    if (settings.cassetteType) setCassetteType(settings.cassetteType);
    if (settings.cassetteHead) setCassetteHead(settings.cassetteHead);
    if (typeof settings.balance === 'number') setBalance(settings.balance);
    if (typeof settings.bassBoost === 'number') setBassBoost(settings.bassBoost);
    if (typeof settings.stereoEnhancement === 'number') setStereoEnhancement(settings.stereoEnhancement);
    if (typeof settings.advancedBassEnabled === 'boolean') setAdvancedBassEnabled(settings.advancedBassEnabled);
    if (typeof settings.advancedStereoEnabled === 'boolean') setAdvancedStereoEnabled(settings.advancedStereoEnabled);
    if (typeof settings.pitch432Enabled === 'boolean') setPitch432Enabled(settings.pitch432Enabled);
    if (typeof settings.advancedBassPlacement === 'string') setAdvancedBassPlacement(settings.advancedBassPlacement);
    if (typeof settings.hpfCleaner === 'number') setHpfCleaner(settings.hpfCleaner);
    if (typeof settings.bassEq60 === 'number') setBassEq60(settings.bassEq60);
    if (typeof settings.bassEq100 === 'number') setBassEq100(settings.bassEq100);
    if (typeof settings.bassEq300 === 'number') setBassEq300(settings.bassEq300);
    if (typeof settings.trueBass1Hz === 'number') setTrueBass1Hz(settings.trueBass1Hz);
    if (typeof settings.trueBass1Strength === 'number') setTrueBass1Strength(settings.trueBass1Strength);
    if (typeof settings.trueBass2Hz === 'number') setTrueBass2Hz(settings.trueBass2Hz);
    if (typeof settings.trueBass2Strength === 'number') setTrueBass2Strength(settings.trueBass2Strength);
    if (typeof settings.stereoImage === 'number') setStereoImage(settings.stereoImage);
    if (typeof settings.stereoPhase === 'number') setStereoPhase(settings.stereoPhase);
    if (typeof settings.stereoDelay === 'number') setStereoDelay(settings.stereoDelay);
    if (typeof settings.stereoAmbience === 'number') setStereoAmbience(settings.stereoAmbience);
    if (typeof settings.fakeStereo === 'boolean') setFakeStereo(settings.fakeStereo);
    if (typeof settings.centerBassFreq === 'number') setCenterBassFreq(settings.centerBassFreq);
    if (typeof settings.highsExciterStrength === 'number') setHighsExciterStrength(settings.highsExciterStrength);
    if (typeof settings.highsExciterNoEffectBelow === 'number') setHighsExciterNoEffectBelow(settings.highsExciterNoEffectBelow);
    if (typeof settings.highsExciterFullEffectAbove === 'number') setHighsExciterFullEffectAbove(settings.highsExciterFullEffectAbove);
    if (typeof settings.highsExciterLpf === 'number') setHighsExciterLpf(settings.highsExciterLpf);
    if (typeof settings.highsExciterInvertPhase === 'boolean') setHighsExciterInvertPhase(settings.highsExciterInvertPhase);
    if (typeof settings.highsExciterSwapChannels === 'boolean') setHighsExciterSwapChannels(settings.highsExciterSwapChannels);
    if (typeof settings.masterLimiterThreshold === 'number') setMasterLimiterThreshold(settings.masterLimiterThreshold);
    if (typeof settings.masterLimiterRatio === 'number') setMasterLimiterRatio(settings.masterLimiterRatio);
    if (typeof settings.masterLimiterAttack === 'number') setMasterLimiterAttack(settings.masterLimiterAttack);
    if (typeof settings.masterMaximizer === 'boolean') setMasterMaximizer(settings.masterMaximizer);
    if (typeof settings.reverbMix === 'number') setReverbMix(settings.reverbMix);
    if (typeof settings.reverbSize === 'number') setReverbSize(settings.reverbSize);
    if (typeof settings.reverbDecay === 'number') setReverbDecay(settings.reverbDecay);
    if (typeof settings.reverbDamping === 'number') setReverbDamping(settings.reverbDamping);
    if (typeof settings.reverbWide === 'number') setReverbWide(settings.reverbWide);
    else if (typeof settings.reverbWide === 'boolean') setReverbWide(settings.reverbWide ? 1.0 : 0.0);
    if (typeof settings.agcPreEq === 'boolean') setAgcPreEq(settings.agcPreEq);
    if (typeof settings.agcThreshold === 'number') setAgcThreshold(settings.agcThreshold);
    if (typeof settings.agcKnee === 'number') setAgcKnee(settings.agcKnee);
    if (typeof settings.agcRatio === 'number') setAgcRatio(settings.agcRatio);
    if (typeof settings.agcAttack === 'number') setAgcAttack(settings.agcAttack);
    if (typeof settings.agcRelease === 'number') setAgcRelease(settings.agcRelease);
    if (Array.isArray(settings.eqGains)) setEqGains(settings.eqGains);
    if (typeof settings.eqMode === 'number') setEqMode(settings.eqMode);
    if (typeof settings.naturalDynamicsMultiplier === 'number') setNaturalDynamicsMultiplier(settings.naturalDynamicsMultiplier);
    if (typeof settings.naturalDynamicsThreshold === 'number') setNaturalDynamicsThreshold(settings.naturalDynamicsThreshold);
    if (typeof settings.naturalDynamicsAttack === 'number') setNaturalDynamicsAttack(settings.naturalDynamicsAttack);
    if (typeof settings.naturalDynamicsRelease === 'number') setNaturalDynamicsRelease(settings.naturalDynamicsRelease);
    if (Array.isArray(settings.naturalDynamicsCrossovers)) setNaturalDynamicsCrossovers(settings.naturalDynamicsCrossovers);
    if (Array.isArray(settings.naturalDynamicsIntensities)) setNaturalDynamicsIntensities(settings.naturalDynamicsIntensities);
    if (typeof settings.naturalDynamicsPlacement === 'string') setNaturalDynamicsPlacement(settings.naturalDynamicsPlacement);
    if (typeof settings.dtrDrive === 'number') setDtrDrive(settings.dtrDrive);
    if (typeof settings.dtrTapeHiss === 'number') setDtrTapeHiss(settings.dtrTapeHiss);
    if (typeof settings.dtrWowFreq === 'number') setDtrWowFreq(settings.dtrWowFreq);
    if (typeof settings.dtrWowDepth === 'number') setDtrWowDepth(settings.dtrWowDepth);
    if (typeof settings.dtrFlutterFreq === 'number') setDtrFlutterFreq(settings.dtrFlutterFreq);
    if (typeof settings.dtrFlutterDepth === 'number') setDtrFlutterDepth(settings.dtrFlutterDepth);
    if (typeof settings.dtrTapeSpeed === 'string') setDtrTapeSpeed(settings.dtrTapeSpeed);
    if (typeof settings.dtrTapeWidth === 'string') setDtrTapeWidth(settings.dtrTapeWidth);
    if (typeof settings.dtrAeroPhaseDepth === 'number') setDtrAeroPhaseDepth(settings.dtrAeroPhaseDepth);
    if (typeof settings.dtrAeroPhaseRate === 'number') setDtrAeroPhaseRate(settings.dtrAeroPhaseRate);
    if (typeof settings.dtrAeroPhaseWaveform === 'string') setDtrAeroPhaseWaveform(settings.dtrAeroPhaseWaveform);
    if (typeof settings.masterSourceGain === 'number') setMasterSourceGain(settings.masterSourceGain);
    if (typeof settings.naturalDynamicsEnabled === 'boolean') setNaturalDynamicsEnabled(settings.naturalDynamicsEnabled);
    if (typeof settings.agcEnabled === 'boolean') setAgcEnabled(settings.agcEnabled);
    if (typeof settings.eqEnabled === 'boolean') setEqEnabled(settings.eqEnabled);
    if (typeof settings.highsExciterEnabled === 'boolean') setHighsExciterEnabled(settings.highsExciterEnabled);
    if (typeof settings.masterLimiterEnabled === 'boolean') setMasterLimiterEnabled(settings.masterLimiterEnabled);
    if (typeof settings.reverbEnabled === 'boolean') setReverbEnabled(settings.reverbEnabled);
    if (typeof settings.digitalToReelEnabled === 'boolean') setDigitalToReelEnabled(settings.digitalToReelEnabled);
    if (typeof settings.oaNatureEnabled === 'boolean') setOaNatureEnabled(settings.oaNatureEnabled);
    if (typeof settings.oaNatureMusicDepth === 'number') setOaNatureMusicDepth(settings.oaNatureMusicDepth);
    if (typeof settings.oaNatureMasterVolume === 'number') setOaNatureMasterVolume(settings.oaNatureMasterVolume);
    if (typeof settings.oaNatureRainVolume === 'number') setOaNatureRainVolume(settings.oaNatureRainVolume);
    if (typeof settings.oaNatureWindVolume === 'number') setOaNatureWindVolume(settings.oaNatureWindVolume);
    if (typeof settings.oaNatureRainTone === 'number') setOaNatureRainTone(settings.oaNatureRainTone);
    if (typeof settings.oaNatureWindIntensity === 'number') setOaNatureWindIntensity(settings.oaNatureWindIntensity);
    if (typeof settings.oaNatureWindowClosed === 'boolean') setOaNatureWindowClosed(settings.oaNatureWindowClosed);
    if (typeof settings.oaNatureStereoWidth === 'number') setOaNatureStereoWidth(settings.oaNatureStereoWidth);
    if (typeof settings.oaNatureAeroPhaseDepth === 'number') setOaNatureAeroPhaseDepth(settings.oaNatureAeroPhaseDepth);
    if (typeof settings.oaNatureAeroPhaseRate === 'number') setOaNatureAeroPhaseRate(settings.oaNatureAeroPhaseRate);
    if (typeof settings.oaNatureAeroPhaseWaveform === 'string') setOaNatureAeroPhaseWaveform(settings.oaNatureAeroPhaseWaveform);
    if (typeof settings.oaNatureRainLoopMode === 'string') setOaNatureRainLoopMode(settings.oaNatureRainLoopMode);
    if (Array.isArray(settings.oaNatureDropDensities)) setOaNatureDropDensities(settings.oaNatureDropDensities);
    if (typeof settings.oaNatureThunderVolume === 'number') setOaNatureThunderVolume(settings.oaNatureThunderVolume);
    if (typeof settings.oaNatureThunderDensity === 'number') setOaNatureThunderDensity(settings.oaNatureThunderDensity);

    // 1. Primero configuramos la estructura física del ecualizador (Cuántas bandas son)
    if (settings.eqMode !== undefined) {
      setEqMode(settings.eqMode === 16 || settings.eqMode === 32 ? settings.eqMode : 10);
    }
    // 2. Segundo, inyectamos el vector numérico de las ganancias
    if (Array.isArray(settings.eqGains)) {
      setEqGains(settings.eqGains.map(Number));
    }
    // 3. Tercero, le asignamos el nombre del preset de ecualización
    if (settings.selectedEqPreset !== undefined) {
      localStorage.setItem('selectedEqPreset', String(settings.selectedEqPreset));
    }
    // 4. AL FINAL DEL TODO, encendemos el ecualizador con un micro-retraso
    if (settings.eqEnabled !== undefined) {
      const eqEnabledVal = Boolean(settings.eqEnabled);
      setTimeout(() => {
        setEqEnabled(eqEnabledVal);
      }, 15);
    }
    } catch (err) {
      console.error('Error applying DSP preset settings:', err);
    }
  };

  const handleReset = () => {
    if (dspTab === 'fx') {
      const flatPreset = dspPresets.find(p => p.id === 'factory-flat');
      if (flatPreset) { applyDspPresetSettings(flatPreset.settings); }
      setSelectedDspPresetId('factory-flat');
    } else if (dspTab === 'texture') {
      if (textureEffect !== 'clean') setTextureMix(35);
      setVinylNoiseVol(0.02); setVinylClicksVol(0.6); setVinylCrackleVol(0.01);
      setVinylWowRate(0.75); setVinylWowDepth(1); setVinylFlutterRate(1.3); setVinylFlutterDepth(0.5);
      setVinylModulationEnabled(false);
    } else if (dspTab === 'vinyl') {
      setVinylCartridge('retro'); setVinylCrackleType('MC'); setVinylPreamp('digital');
      setVinylWowRate(0.75); setVinylWowDepth(1); setVinylFlutterRate(1.3); setVinylFlutterDepth(0.5);
    } else if (dspTab === 'cassette') {
      setCassetteType('type1'); setCassetteHead('standard');
    } else if (dspTab === 'master') {
      setBalance(0); setBassBoost(0); setStereoEnhancement(0);
      setAdvancedBassEnabled(false); setAdvancedStereoEnabled(false);
      setPitch432Enabled(false);
      setMasterSourceGain(0);
      window.ipcRenderer.send('audio-peak-state', 'off');
      setNaturalDynamicsEnabled(false); setAgcEnabled(false);
      setEqEnabled(false); setHighsExciterEnabled(false); setMasterLimiterEnabled(false);
      setReverbEnabled(false); setDigitalToReelEnabled(false);
      setOaNatureEnabled(false);
      window.dispatchEvent(new StorageEvent('storage', { key: 'reverbEnabled', newValue: 'false' }));
      window.dispatchEvent(new StorageEvent('storage', { key: 'digitalToReelEnabled', newValue: 'false' }));
      window.dispatchEvent(new StorageEvent('storage', { key: 'oaNatureEnabled', newValue: 'false' }));
    }
  };

  const handleSaveDspPreset = () => {
    setShowDspPresetNameModal(true);
  };

  const handleConfirmSaveDspPreset = () => {
    const name = dspPresetNameInput.trim() || 'Untitled';
    const newPreset: DspPreset = {
      id: `user-${Date.now()}`,
      name,
      readonly: false,
      settings: {
        textureEffect, textureMix,
        vinylNoiseVol, vinylClicksVol, vinylCrackleVol, vinylModulationEnabled,
        vinylWowRate, vinylWowDepth, vinylFlutterRate, vinylFlutterDepth,
        vinylCartridge, vinylCrackleType, vinylPreamp,
        cassetteType, cassetteHead,
        balance, bassBoost, stereoEnhancement,
        advancedBassEnabled, advancedStereoEnabled, pitch432Enabled,
        masterSourceGain, naturalDynamicsEnabled, agcEnabled, eqEnabled,
        highsExciterEnabled, masterLimiterEnabled, reverbEnabled, digitalToReelEnabled,
        oaNatureEnabled, oaNatureMusicDepth, oaNatureMasterVolume, oaNatureRainVolume,
        oaNatureWindVolume, oaNatureRainTone, oaNatureWindIntensity,
        oaNatureWindowClosed, oaNatureStereoWidth, oaNatureAeroPhaseDepth,
        oaNatureAeroPhaseRate, oaNatureAeroPhaseWaveform, oaNatureRainLoopMode,
        oaNatureDropDensities, oaNatureThunderVolume, oaNatureThunderDensity,
        advancedBassPlacement, hpfCleaner, bassEq60, bassEq100, bassEq300,
        trueBass1Hz, trueBass1Strength, trueBass2Hz, trueBass2Strength,
        stereoImage, stereoPhase, stereoDelay, stereoAmbience, fakeStereo, centerBassFreq,
        highsExciterStrength, highsExciterNoEffectBelow, highsExciterFullEffectAbove,
        highsExciterLpf, highsExciterInvertPhase, highsExciterSwapChannels,
        masterLimiterThreshold, masterLimiterRatio, masterLimiterAttack, masterMaximizer,
        reverbMix, reverbSize, reverbDecay, reverbDamping, reverbWide,
        agcPreEq, agcThreshold, agcKnee, agcRatio, agcAttack, agcRelease,
        eqGains, eqMode,
        naturalDynamicsMultiplier, naturalDynamicsThreshold, naturalDynamicsAttack,
        naturalDynamicsRelease, naturalDynamicsCrossovers, naturalDynamicsIntensities,
        naturalDynamicsPlacement,
        dtrDrive, dtrTapeHiss, dtrWowFreq, dtrWowDepth, dtrFlutterFreq, dtrFlutterDepth,
        dtrTapeSpeed, dtrTapeWidth, dtrAeroPhaseDepth, dtrAeroPhaseRate, dtrAeroPhaseWaveform
      }
    };
    setDspPresets(prev => [...prev, newPreset]);
    setSelectedDspPresetId(newPreset.id);
    setShowDspPresetNameModal(false);
    setDspPresetNameInput('');
  };

  const handleDeleteDspPreset = () => {
    const current = dspPresets.find(p => p.id === selectedDspPresetId);
    if (!current || current.readonly) return;
    setShowDspPresetDeleteModal(true);
  };

  const handleConfirmDeleteDspPreset = () => {
    setDspPresets(prev => prev.filter(p => p.id !== selectedDspPresetId));
    setSelectedDspPresetId(SELECTED_DSP_PRESET_STORAGE_KEY_DEFAULT);
    setShowDspPresetDeleteModal(false);
  };

  const handleExportDspPreset = () => {
    const current = dspPresets.find(p => p.id === selectedDspPresetId);
    if (!current) return;
    const blob = new Blob([JSON.stringify(current, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `${current.name}.dsp.json`;
    a.click();
    URL.revokeObjectURL(url);
  };

  return (
    <div
      style={{
        background: 'transparent',
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
        height: '100vh',
        width: '100vw',
        padding: '16px',
        overflow: 'hidden',
        boxSizing: 'border-box',
        userSelect: 'none',
        WebkitUserSelect: 'none'
      }}
    >
      <div
        className="settings-modal glass"
        style={{
          width: (dspTab === 'master' || (dspTab === 'texture' && textureEffect === 'vinyl')) ? Math.round(630 * 1.1) : ((dspTab === 'texture' && (textureEffect === 'clean' || textureEffect === 'cassette')) ? Math.round(630 * 0.85) : ((dspTab === 'fx' || dspTab === 'vinyl' || dspTab === 'cassette') ? Math.round(630 * 0.80) : 630)),
          height: 550,
          display: 'flex',
          flexDirection: 'column',
          overflow: 'hidden',
          userSelect: 'none',
          WebkitUserSelect: 'none'
        }}
      >
        <div className="settings-header" style={{ flexShrink: 0, WebkitAppRegion: 'drag' } as any}>
          <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
            <Sliders size={14} style={{ color: 'var(--accent)' }} />
            <h2 style={{ fontSize: '13px', fontWeight: 800, letterSpacing: '0.05em' }}>{t('digitalSignalProcessing').toUpperCase()}</h2>
          </div>
          <div style={{ display: 'flex', gap: '8px', WebkitAppRegion: 'no-drag' } as any}>
            <button onClick={handleReset} className="control-btn"><RefreshCw size={14} /></button>
            <button onClick={closeWindow} className="control-btn"><X size={16} /></button>
          </div>
        </div>

        <div style={{ display: 'flex', flexDirection: 'column', flex: 1, minHeight: 0, minWidth: 0, overflow: 'hidden' }}>
          {/* Tabs - Fixed at top, always same size/position */}
          <div style={{ display: 'flex', gap: '4px', padding: '14px 14px 0 14px', flexShrink: 0, minWidth: 0, overflow: 'hidden' }}>
            {(['fx', 'texture', 'vinyl', 'cassette', 'master'] as const).map(tab => (
              <button
                key={tab}
                onClick={() => setDspTab(tab)}
                className="secondary-btn"
                style={{
                  flex: 1,
                  minWidth: 0,
                  justifyContent: 'center',
                  background: dspTab === tab ? 'var(--accent)' : 'var(--bg-card)',
                  color: dspTab === tab ? ('var(--text-on-accent)') : 'var(--text-main)',
                  borderRadius: '6px',
                  fontSize: '10px',
                  fontWeight: 800
                }}
              >
                {tab === 'fx' ? (t('effects')?.toUpperCase() || 'EFFECTS') :
                  tab === 'texture' ? (t('texture')?.toUpperCase() || 'TEXTURE') :
                    tab === 'vinyl' ? (t('vinylTab')?.toUpperCase() || 'VINYL') :
                      tab === 'cassette' ? (t('cassetteTab')?.toUpperCase() || 'CASSETTE') :
                        'MASTER'}
              </button>
            ))}
          </div>

          {/* Main content area with optional right column for texture+vinyl mechanical modulation */}
          <div style={{ display: 'flex', gap: '20px', flex: 1, minHeight: 0, padding: '14px', overflow: 'hidden' }}>
            {/* Left Column - Original Content */}
            <div style={{ flex: 1, display: 'flex', flexDirection: 'column', minHeight: 0, minWidth: 0, overflow: 'hidden' }}>
              <div style={{ flex: 1, overflowY: 'auto', overflowX: 'hidden', display: 'flex', flexDirection: 'column', gap: '12px', paddingRight: '6px', minWidth: 0 }} className="custom-scrollbar">

                {/* FX Tab */}
                <div style={{ display: dspTab === 'fx' ? 'flex' : 'none', flexDirection: 'column', gap: '12px', padding: '14px', background: 'rgba(0,0,0,0.16)', borderRadius: '8px', border: '1px solid rgba(255,255,255,0.05)', maxWidth: 'calc(100% - 36px)', width: '99%', margin: '0 auto', alignSelf: 'center' }}>
                  <div style={{ display: 'flex', flexDirection: 'column', gap: '8px', paddingBottom: '2px' }}>
                    <div style={{ fontSize: '10px', fontWeight: 800, opacity: 0.55, letterSpacing: '0.08em', textTransform: 'uppercase' }}>{t('dspPresets')}</div>
                    <div style={{ display: 'flex', flexDirection: 'column', gap: '8px', background: 'rgba(0,0,0,0.2)', padding: '8px', borderRadius: '8px', border: '1px solid rgba(255,255,255,0.05)' }}>
                      <div style={{ height: '202px', background: 'linear-gradient(180deg, #2a0000 0%, #0a0000 100%)', border: '2px solid #000', borderRadius: '4px', boxShadow: 'inset 0 4px 15px rgba(0,0,0,0.9), 0 1px 0 rgba(255,255,255,0.05)', position: 'relative', overflow: 'hidden', userSelect: 'none' }}>
                        <div style={{ position: 'absolute', top: 0, left: 0, right: 0, height: '40%', background: 'linear-gradient(180deg, rgba(255,255,255,0.12) 0%, rgba(255,255,255,0) 100%)', pointerEvents: 'none', zIndex: 1 }} />
                        <div style={{ width: '100%', height: '100%', overflowY: 'auto', overflowX: 'hidden', display: 'flex', flexDirection: 'column', padding: '4px 0', position: 'relative', zIndex: 2 }} className="custom-scrollbar">
                          {dspPresets.map(preset => {
                            const isSelected = preset.id === selectedDspPresetId;
                            return (
                              <div
                                key={preset.id}
                                onClick={() => {
                                  setSelectedDspPresetId(preset.id);
                                  const foundPreset = dspPresets.find(p => p.id === preset.id);
                                  if (foundPreset) applyDspPresetSettings(foundPreset.settings);
                                }}
                                style={{
                                  fontFamily: "'Courier New', Courier, monospace",
                                  color: isSelected ? '#ffffff' : '#ffaaaa',
                                  fontSize: '11px',
                                  fontWeight: 'bold',
                                  textShadow: isSelected ? '0 0 4px rgba(255,255,255,0.9), 0 0 10px rgba(255,255,255,0.7)' : '0 0 4px #ffaaaa',
                                  padding: '2px 8px',
                                  cursor: 'pointer',
                                  whiteSpace: 'nowrap',
                                  overflow: 'hidden',
                                  textOverflow: 'ellipsis',
                                  flexShrink: 0,
                                  background: isSelected ? 'rgba(255,255,255,0.1)' : 'transparent',
                                  display: 'flex',
                                  justifyContent: 'space-between',
                                  alignItems: 'center'
                                }}
                              >
                                <span style={{ overflow: 'hidden', textOverflow: 'ellipsis' }}>
                                  {isSelected ? '> ' : '  '}{preset.name.toUpperCase()}
                                </span>
                                <span style={{ fontSize: '9px', opacity: 0.8, marginLeft: '8px', flexShrink: 0 }}>
                                  {preset.readonly ? 'F' : 'U'}
                                </span>
                              </div>
                            );
                          })}
                        </div>
                      </div>
                    </div>
                    <div style={{ display: 'flex', gap: '8px' }}>
                      <button onClick={handleDeleteDspPreset} disabled={dspPresets.find(item => item.id === selectedDspPresetId)?.readonly !== false} className="secondary-btn" title={t('delete')} style={{ width: '30px', minWidth: '30px', justifyContent: 'center', padding: 0, borderRadius: '6px', background: 'rgba(255,255,255,0.06)', color: dspPresets.find(item => item.id === selectedDspPresetId)?.readonly === false ? '#ef4444' : 'var(--text-dim)', opacity: dspPresets.find(item => item.id === selectedDspPresetId)?.readonly === false ? 1 : 0.35, cursor: dspPresets.find(item => item.id === selectedDspPresetId)?.readonly === false ? 'pointer' : 'not-allowed' }}>
                        <Trash2 size={12} />
                      </button>
                      <button className="control-btn" onClick={() => { const options = dspPresets.map(p => ({ value: p.id, label: p.name })); cycleSelectValue(options, selectedDspPresetId, (id) => { setSelectedDspPresetId(id); const preset = dspPresets.find(p => p.id === id); if (preset) applyDspPresetSettings(preset.settings); }, -1); }} style={{ flex: 1, height: '26px', borderRadius: '4px', background: 'rgba(255,255,255,0.05)', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
                        <ChevronLeft size={16} />
                      </button>
                      <button className="control-btn" onClick={() => { const options = dspPresets.map(p => ({ value: p.id, label: p.name })); cycleSelectValue(options, selectedDspPresetId, (id) => { setSelectedDspPresetId(id); const preset = dspPresets.find(p => p.id === id); if (preset) applyDspPresetSettings(preset.settings); }, 1); }} style={{ flex: 1, height: '26px', borderRadius: '4px', background: 'rgba(255,255,255,0.05)', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
                        <ChevronRight size={16} />
                      </button>
                      <button onClick={handleSaveDspPreset} className="secondary-btn" style={{ flex: 1, justifyContent: 'center', gap: '7px', fontSize: '10px', fontWeight: 900, padding: '7px 10px', borderRadius: '6px', background: 'rgba(255,255,255,0.06)' }}>
                        <Save size={12} />
                        {t('saveDspPreset').toUpperCase()}
                      </button>
                    </div>
                    {IS_DEV_BUILD && (
                      <button onClick={handleExportDspPreset} className="secondary-btn" style={{ justifyContent: 'center', gap: '7px', fontSize: '10px', fontWeight: 900, padding: '7px 10px', borderRadius: '6px', background: 'rgba(255,255,255,0.06)', color: 'var(--accent)' }}>
                        <Download size={12} />
                        {t('exportDspPreset').toUpperCase()}
                      </button>
                    )}
                  </div>
                </div>

                {/* Texture Tab */}
                <div style={{ display: dspTab === 'texture' ? 'flex' : 'none', flexDirection: 'column', gap: '10px', padding: '14px', background: 'rgba(0,0,0,0.16)', borderRadius: '8px', border: '1px solid rgba(255,255,255,0.05)', maxWidth: 'calc(100% - 32px)', width: '100%', margin: '0 auto', alignSelf: 'center' }}>
                  <div>
                    <div style={{ fontSize: '10px', fontWeight: 800, opacity: 0.55, letterSpacing: '0.08em', textTransform: 'uppercase', marginBottom: '10px' }}>{t('soundTexture')}</div>
                    <div style={{ display: 'flex', gap: '8px' }}>
                      {(['clean', 'vinyl', 'cassette'] as const).map(type => (
                        <motion.button
                          key={type}
                          onClick={() => setTextureEffect(type)}
                          whileHover={{ scale: 1.02 }}
                          whileTap={{ scale: 0.98 }}
                          style={{
                            flex: 1,
                            padding: '12px 8px',
                            borderRadius: '10px',
                            background: textureEffect === type ? 'var(--accent)' : 'rgba(255,255,255,0.03)',
                            border: `1px solid ${textureEffect === type ? 'transparent' : 'rgba(255,255,255,0.05)'}`,
                            cursor: 'pointer',
                            display: 'flex',
                            flexDirection: 'column',
                            alignItems: 'center',
                            gap: '6px',
                            transition: 'all 0.3s ease',
                            boxShadow: textureEffect === type ? '0 4px 12px rgba(0,0,0,0.3)' : 'none',
                            outline: 'none'
                          }}
                        >
                          <div style={{ color: textureEffect === type ? ('var(--text-on-accent)') : 'var(--text-main)', opacity: textureEffect === type ? 1 : 0.4 }}>
                            {type === 'clean' && (
                              <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                                <path d="M12 2v2M12 20v2M4.93 4.93l1.41 1.41M17.66 17.66l1.41 1.41M2 12h2M20 12h2M6.34 17.66l-1.41 1.41M19.07 4.93l-1.41 1.41" />
                              </svg>
                            )}
                            {type === 'vinyl' && (
                              <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                                <circle cx="12" cy="12" r="10" />
                                <circle cx="12" cy="12" r="3" />
                              </svg>
                            )}
                            {type === 'cassette' && (
                              <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                                <rect x="2" y="4" width="20" height="16" rx="2" />
                                <circle cx="8" cy="12" r="2" />
                                <circle cx="16" cy="12" r="2" />
                                <path d="M6 4v4h12V4" />
                              </svg>
                            )}
                          </div>
                          <span style={{ fontSize: '8px', fontWeight: 800, textTransform: 'uppercase', letterSpacing: '0.05em', color: textureEffect === type ? ('var(--text-on-accent)') : 'var(--text-dim)' }}>
                            {type === 'clean' ? t('cleanSound') : type === 'vinyl' ? t('vinylEffect') : t('cassetteNoise')}
                          </span>
                        </motion.button>
                      ))}
                    </div>
                  </div>
                  {textureEffect === 'vinyl' ? (
                    <div style={{ display: 'flex', flexDirection: 'column', gap: '10px', marginTop: '10px' }}>
                      <div>
                        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', maxWidth: '300px', marginBottom: '4px' }}>
                          <span style={{ fontSize: '10px', fontWeight: 800, opacity: 0.55, letterSpacing: '0.08em', textTransform: 'uppercase' }}>{t('phonoNoise')}</span>
                          <span style={{ fontSize: '10px', fontWeight: 700, color: 'var(--accent)' }}>{Math.round(vinylNoiseVol * 100)}%</span>
                        </div>
                        <input type="range" min="0" max="1" step="0.01" value={vinylNoiseVol} onContextMenu={(e) => { e.preventDefault(); setVinylNoiseVol(0.3); }} onChange={(e) => setVinylNoiseVol(parseFloat(e.target.value))} style={{ width: '100%', accentColor: 'var(--accent)' }} className="settings-slider" />
                      </div>
                      <div>
                        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', maxWidth: '300px', marginBottom: '4px' }}>
                          <span style={{ fontSize: '10px', fontWeight: 800, opacity: 0.55, letterSpacing: '0.08em', textTransform: 'uppercase' }}>{t('vinylCrackle')}</span>
                          <span style={{ fontSize: '10px', fontWeight: 700, color: 'var(--accent)' }}>{Math.round(vinylCrackleVol * 100)}%</span>
                        </div>
                        <input type="range" min="0" max="1" step="0.01" value={vinylCrackleVol} onContextMenu={(e) => { e.preventDefault(); setVinylCrackleVol(0.2); }} onChange={(e) => setVinylCrackleVol(parseFloat(e.target.value))} style={{ width: '100%', accentColor: 'var(--accent)' }} className="settings-slider" />
                      </div>
                      <div>
                        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', maxWidth: '300px', marginBottom: '4px' }}>
                          <span style={{ fontSize: '10px', fontWeight: 800, opacity: 0.55, letterSpacing: '0.08em', textTransform: 'uppercase' }}>{t('vinylClicks')}</span>
                          <span style={{ fontSize: '10px', fontWeight: 700, color: 'var(--accent)' }}>{Math.round(vinylClicksVol * 100)}%</span>
                        </div>
                        <input type="range" min="0" max="1" step="0.01" value={vinylClicksVol} onContextMenu={(e) => { e.preventDefault(); setVinylClicksVol(0.15); }} onChange={(e) => setVinylClicksVol(parseFloat(e.target.value))} style={{ width: '100%', accentColor: 'var(--accent)' }} className="settings-slider" />
                      </div>
                    </div>
                  ) : (
                    <div style={{ marginTop: '10px' }}>
                      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', maxWidth: '300px', marginBottom: '6px' }}>
                        <span style={{ fontSize: '10px', fontWeight: 800, opacity: 0.55, letterSpacing: '0.08em', textTransform: 'uppercase' }}>{t('textureMix')}</span>
                        <span style={{ fontSize: '10px', fontWeight: 700, color: 'var(--accent)' }}>{Math.round(textureMix)}%</span>
                      </div>
                      <input type="range" min="0" max="100" step="1" value={textureMix} disabled={textureEffect === 'clean'} onContextMenu={(e) => { e.preventDefault(); if (textureEffect !== 'clean') setTextureMix(35); }} onChange={(e) => setTextureMix(parseFloat(e.target.value))} style={{ width: '100%', accentColor: 'var(--accent)', opacity: textureEffect === 'clean' ? 0.35 : 1 }} className="settings-slider" />
                    </div>
                  )}
                </div>

                {/* Vinyl Tab */}
                <div style={{ display: dspTab === 'vinyl' ? 'block' : 'none', maxWidth: 'calc(100% - 12px)', width: '100%', margin: '0 auto', alignSelf: 'center' }}>
                  <div style={{ display: 'flex', gap: '4px', marginBottom: '12px' }}>
                    <button onClick={() => setVinylSubTab('cartridge')} className="secondary-btn" style={{ flex: 1, justifyContent: 'center', background: vinylSubTab === 'cartridge' ? 'var(--accent)' : 'rgba(255,255,255,0.03)', color: vinylSubTab === 'cartridge' ? ('var(--text-on-accent)') : 'var(--text-main)', fontSize: '9px', fontWeight: 800, padding: '6px', borderRadius: '4px' }}>
                      {t('cartridgesTab').toUpperCase()}
                    </button>
                    <button onClick={() => setVinylSubTab('preamp')} className="secondary-btn" style={{ flex: 1, justifyContent: 'center', background: vinylSubTab === 'preamp' ? 'var(--accent)' : 'rgba(255,255,255,0.03)', color: vinylSubTab === 'preamp' ? ('var(--text-on-accent)') : 'var(--text-main)', fontSize: '9px', fontWeight: 800, padding: '6px', borderRadius: '4px' }}>
                      {t('preampTab').toUpperCase()}
                    </button>
                  </div>
                  <div style={{ display: vinylSubTab === 'cartridge' ? 'block' : 'none' }}>
                    <CartridgeSelector t={t as any} selectedId={vinylCartridge} onSelect={setVinylCartridge} crackleType={vinylCrackleType} onCrackleTypeChange={setVinylCrackleType} />
                  </div>
                  <div style={{ display: vinylSubTab === 'preamp' ? 'block' : 'none' }}>
                    <PreampsSelector t={t as any} selectedId={vinylPreamp} onSelect={setVinylPreamp} />
                  </div>
                </div>

                {/* Cassette Tab */}
                <div style={{ display: dspTab === 'cassette' ? 'block' : 'none', maxWidth: 'calc(100% - 12px)', width: '100%', margin: '0 auto', alignSelf: 'center' }}>
                  <div style={{ display: 'flex', gap: '4px', marginBottom: '12px' }}>
                    <button onClick={() => setCassetteSubTab('tape')} className="secondary-btn" style={{ flex: 1, justifyContent: 'center', background: cassetteSubTab === 'tape' ? 'var(--accent)' : 'rgba(255,255,255,0.03)', color: cassetteSubTab === 'tape' ? ('var(--text-on-accent)') : 'var(--text-main)', fontSize: '9px', fontWeight: 800, padding: '6px', borderRadius: '4px' }}>
                      {t('tapeTab').toUpperCase()}
                    </button>
                    <button onClick={() => setCassetteSubTab('heads')} className="secondary-btn" style={{ flex: 1, justifyContent: 'center', background: cassetteSubTab === 'heads' ? 'var(--accent)' : 'rgba(255,255,255,0.03)', color: cassetteSubTab === 'heads' ? ('var(--text-on-accent)') : 'var(--text-main)', fontSize: '9px', fontWeight: 800, padding: '6px', borderRadius: '4px' }}>
                      {t('headsTab').toUpperCase()}
                    </button>
                  </div>
                  <div style={{ display: cassetteSubTab === 'tape' ? 'block' : 'none' }}>
                    <CassetteSelector t={t as any} selectedId={cassetteType} onSelect={setCassetteType} />
                  </div>
                  <div style={{ display: cassetteSubTab === 'heads' ? 'block' : 'none' }}>
                    <HeadsSelector t={t as any} selectedId={cassetteHead} onSelect={setCassetteHead} />
                  </div>
                </div>

                {/* OA Nature row */}
                <div style={{ display: dspTab === 'texture' ? 'flex' : 'none', justifyContent: 'space-between', alignItems: 'center', marginTop: '8px' }}>
                  <button onClick={() => { if (showOaNature) { window.ipcRenderer.send('close-oa-nature'); setShowOaNature(false); } else { setShowOaNature(true); window.ipcRenderer.send('open-oa-nature'); } }} className={`secondary-btn ${showOaNature ? 'active' : ''}`} style={{ justifyContent: 'center', fontSize: '10px', fontWeight: 900, padding: '8px 10px', borderRadius: '6px', background: showOaNature ? 'var(--accent)' : 'var(--btn-bg)', color: showOaNature ? ('var(--text-on-accent)') : 'var(--text-main)', opacity: 1, flex: 1 }}>
                    OA NATURE
                  </button>
                  <button onClick={() => setOaNatureEnabled(!oaNatureEnabled)} className={`secondary-btn ${oaNatureEnabled ? 'active' : ''}`} style={{ width: '30px', height: '30px', padding: 0, justifyContent: 'center', borderRadius: '50%', background: oaNatureEnabled ? 'var(--accent)' : 'rgba(255,255,255,0.06)', color: oaNatureEnabled ? ('var(--text-on-accent)') : 'var(--text-main)', opacity: 1, flexShrink: 0, marginLeft: '8px' }}>
                    <Power size={14} />
                  </button>
                </div>

                {/* Master Tab */}
                <div style={{ display: dspTab === 'master' ? 'flex' : 'none', gap: 0, padding: '14px', background: 'rgba(0,0,0,0.16)', borderRadius: '8px', border: '1px solid rgba(255,255,255,0.05)', minHeight: 0, flex: 1, flexDirection: 'column' }}>
                  <div style={{ display: 'flex', gap: '16px', flex: 1, minHeight: 0 }}>
                    {/* Left Column - Source Gain, Balance, 432, Bass, Stereo, Dynamics */}
                    <div style={{ flex: 1, display: 'flex', flexDirection: 'column', gap: '12px', minHeight: 0 }}>
                      <div>
                        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '6px' }}>
                          <span style={{ fontSize: '10px', fontWeight: 800, opacity: 0.55, letterSpacing: '0.08em', textTransform: 'uppercase' }}>{t('sourceGain').toUpperCase()}</span>
                          <span style={{ fontSize: '10px', fontWeight: 700, color: 'var(--accent)' }}>{masterSourceGain.toFixed(1)} dB</span>
                        </div>
                        <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                          <input type="range" min="-20" max="0" step="0.1" value={masterSourceGain} onChange={(e) => setMasterSourceGain(parseFloat(e.target.value))} style={{ flex: 1, accentColor: 'var(--accent)' }} className="settings-slider" />
                          <div style={{ display: 'flex', gap: '3px' }}>
                            {[
                              { threshold: -60, color: (LED_COLORS[vuMeterStyle] || LED_COLORS.classic).normal },
                              { threshold: -12, color: (LED_COLORS[vuMeterStyle] || LED_COLORS.classic).normal },
                              { threshold: -6, color: (LED_COLORS[vuMeterStyle] || LED_COLORS.classic).mid },
                              { threshold: -3, color: (LED_COLORS[vuMeterStyle] || LED_COLORS.classic).warning },
                              { threshold: -1, color: (LED_COLORS[vuMeterStyle] || LED_COLORS.classic).peak }
                            ].map((led, i) => {
                              const isActive = sourceGainPeak >= led.threshold;
                              return (
                                <div key={i} style={{
                                  width: '8px',
                                  height: '14px',
                                  borderRadius: '2px',
                                  background: isActive ? led.color : 'rgba(255,255,255,0.1)',
                                  boxShadow: isActive ? `0 0 6px ${led.color}` : 'none',
                                  transition: 'all 0.05s'
                                }} />
                              );
                            })}
                          </div>
                        </div>
                      </div>
                      <div style={{ height: '1px', background: 'rgba(255,255,255,0.05)' }} />
                      <div>
                        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '6px' }}>
                          <span style={{ fontSize: '10px', fontWeight: 800, opacity: 0.55, letterSpacing: '0.08em', textTransform: 'uppercase' }}>{t('balance')}</span>
                          <span style={{ fontSize: '10px', fontWeight: 700, color: 'var(--accent)' }}>{balance === 0 ? t('centerLabel') : balance < 0 ? `${t('leftLabel')} ${Math.round(Math.abs(balance) * 100)}` : `${t('rightLabel')} ${Math.round(balance * 100)}`}</span>
                        </div>
                        <input type="range" min="-1" max="1" step="0.01" value={balance} onContextMenu={(e) => { e.preventDefault(); setBalance(0); }} onChange={(e) => setBalance(parseFloat(e.target.value))} style={{ width: '100%', accentColor: 'var(--accent)' }} className="settings-slider" />
                      </div>
                      <div style={{ display: 'flex', gap: '8px', width: '100%' }}>
                        <div style={{ display: 'flex', alignItems: 'center', gap: '8px', fontSize: '10px', fontWeight: 900, padding: '8px 10px', borderRadius: '6px', background: 'rgba(255,255,255,0.06)', color: 'var(--text-main)', flex: 1 }}>
                          {t('pitchShifter432').toUpperCase()} <span style={{ fontWeight: 'normal', color: 'rgba(255,255,255,0.6)' }}>{t(pitch432Enabled ? 'pitchShifterOn' : 'pitchShifterOff')}</span>
                        </div>
                        <button onClick={() => setPitch432Enabled(!pitch432Enabled)} className={`secondary-btn ${pitch432Enabled ? 'active' : ''}`} style={{ width: '30px', height: '30px', padding: 0, justifyContent: 'center', borderRadius: '50%', background: pitch432Enabled ? 'var(--accent)' : 'rgba(255,255,255,0.06)', color: pitch432Enabled ? ('var(--text-on-accent)') : 'var(--text-main)', flexShrink: 0 }}>
                          <Power size={14} />
                        </button>
                      </div>
                      <div style={{ display: 'flex', gap: '8px', width: '100%' }}>
                        <button onClick={() => { if (showAdvancedBassWindow) { window.ipcRenderer.send('close-advanced-bass'); setShowAdvancedBassWindow(false); } else { setShowAdvancedBassWindow(true); window.ipcRenderer.send('open-advanced-bass'); } }} className={`secondary-btn ${showAdvancedBassWindow ? 'active' : ''}`} style={{ justifyContent: 'center', gap: '8px', fontSize: '10px', fontWeight: 900, padding: '8px 10px', borderRadius: '6px', background: showAdvancedBassWindow ? 'var(--accent)' : 'var(--btn-bg)', color: showAdvancedBassWindow ? ('var(--text-on-accent)') : 'var(--text-main)', flex: 1 }}>
                          <SettingsIcon size={13} />
                          {t('advancedBass').toUpperCase()}
                        </button>
                        <button onClick={() => setAdvancedBassEnabled(!advancedBassEnabled)} className={`secondary-btn ${advancedBassEnabled ? 'active' : ''}`} style={{ width: '30px', height: '30px', padding: 0, justifyContent: 'center', borderRadius: '50%', background: advancedBassEnabled ? 'var(--accent)' : 'rgba(255,255,255,0.06)', color: advancedBassEnabled ? ('var(--text-on-accent)') : 'var(--text-main)', flexShrink: 0 }}>
                          <Power size={14} />
                        </button>
                      </div>
                      <div style={{ display: 'flex', gap: '8px', width: '100%' }}>
                        <button onClick={() => { if (showAdvancedStereoWindow) { window.ipcRenderer.send('close-advanced-stereo'); setShowAdvancedStereoWindow(false); } else { setShowAdvancedStereoWindow(true); window.ipcRenderer.send('open-advanced-stereo'); } }} className={`secondary-btn ${showAdvancedStereoWindow ? 'active' : ''}`} style={{ justifyContent: 'center', gap: '8px', fontSize: '10px', fontWeight: 900, padding: '8px 10px', borderRadius: '6px', background: showAdvancedStereoWindow ? 'var(--accent)' : 'var(--btn-bg)', color: showAdvancedStereoWindow ? ('var(--text-on-accent)') : 'var(--text-main)', flex: 1 }}>
                          <SettingsIcon size={13} />
                          {t('advancedStereo').toUpperCase()}
                        </button>
                        <button onClick={() => setAdvancedStereoEnabled(!advancedStereoEnabled)} className={`secondary-btn ${advancedStereoEnabled ? 'active' : ''}`} style={{ width: '30px', height: '30px', padding: 0, justifyContent: 'center', borderRadius: '50%', background: advancedStereoEnabled ? 'var(--accent)' : 'rgba(255,255,255,0.06)', color: advancedStereoEnabled ? ('var(--text-on-accent)') : 'var(--text-main)', flexShrink: 0 }}>
                          <Power size={14} />
                        </button>
                      </div>
                      <div style={{ display: 'flex', gap: '8px', width: '100%' }}>
                        <button onClick={() => { if (showNaturalDynamics) { window.ipcRenderer.send('close-natural-dynamics'); setShowNaturalDynamics(false); } else { setShowNaturalDynamics(true); window.ipcRenderer.send('open-natural-dynamics'); } }} className={`secondary-btn ${showNaturalDynamics ? 'active' : ''}`} style={{ justifyContent: 'center', fontSize: '10px', fontWeight: 900, padding: '8px 10px', borderRadius: '6px', background: showNaturalDynamics ? 'var(--accent)' : 'var(--btn-bg)', color: showNaturalDynamics ? ('var(--text-on-accent)') : 'var(--text-main)', flex: 1 }}>
                          {t('naturalDynamics').toUpperCase()}
                        </button>
                        <button onClick={() => setNaturalDynamicsEnabled(!naturalDynamicsEnabled)} className={`secondary-btn ${naturalDynamicsEnabled ? 'active' : ''}`} style={{ width: '30px', height: '30px', padding: 0, justifyContent: 'center', borderRadius: '50%', background: naturalDynamicsEnabled ? 'var(--accent)' : 'rgba(255,255,255,0.06)', color: naturalDynamicsEnabled ? ('var(--text-on-accent)') : 'var(--text-main)', flexShrink: 0 }}>
                          <Power size={14} />
                        </button>
                      </div>
                    </div>

                    {/* Right Column - Master Output (Highs, Reverb, AGC, EQ, DTR, Limiter) */}
                    <div style={{ flex: 1, display: 'flex', flexDirection: 'column', gap: '12px', minHeight: 0, minWidth: 0, overflow: 'hidden', paddingLeft: '16px', borderLeft: '1px solid rgba(255,255,255,0.05)' }}>
                      <div style={{ display: 'flex', alignItems: 'center', gap: '8px', borderBottom: '1px solid rgba(255,255,255,0.05)', paddingBottom: '8px' }}>
                        <Activity size={12} style={{ color: 'var(--accent)' }} />
                        <div style={{ flex: 1, minWidth: 0 }}>
                          <h3 style={{ fontSize: '10px', fontWeight: 800, letterSpacing: '0.05em', margin: 0 }}>MASTER OUTPUT</h3>
                          <span style={{ fontSize: '8px', opacity: 0.5, textTransform: 'uppercase' }}>Final Processing Chain</span>
                        </div>
                      </div>
                      <div style={{ display: 'flex', gap: '8px', width: '100%' }}>
                        <button onClick={() => { if (showHighsExciter) { window.ipcRenderer.send('close-highs-exciter'); setShowHighsExciter(false); } else { setShowHighsExciter(true); window.ipcRenderer.send('open-highs-exciter'); } }} className={`secondary-btn ${showHighsExciter ? 'active' : ''}`} style={{ justifyContent: 'center', fontSize: '10px', fontWeight: 900, padding: '8px 10px', borderRadius: '6px', background: showHighsExciter ? 'var(--accent)' : 'var(--btn-bg)', color: showHighsExciter ? ('var(--text-on-accent)') : 'var(--text-main)', flex: 1 }}>
                          {t('highsExciter').toUpperCase()}
                        </button>
                        <button onClick={() => setHighsExciterEnabled(!highsExciterEnabled)} className={`secondary-btn ${highsExciterEnabled ? 'active' : ''}`} style={{ width: '30px', height: '30px', padding: 0, justifyContent: 'center', borderRadius: '50%', background: highsExciterEnabled ? 'var(--accent)' : 'rgba(255,255,255,0.06)', color: highsExciterEnabled ? ('var(--text-on-accent)') : 'var(--text-main)', flexShrink: 0 }}>
                          <Power size={14} />
                        </button>
                      </div>
                      <div style={{ display: 'flex', gap: '8px', width: '100%' }}>
                        <button onClick={() => { if (showReverb) { window.ipcRenderer.send('close-reverb'); setShowReverb(false); } else { setShowReverb(true); window.ipcRenderer.send('open-reverb'); } }} className={`secondary-btn ${showReverb ? 'active' : ''}`} style={{ justifyContent: 'center', fontSize: '10px', fontWeight: 900, padding: '8px 10px', borderRadius: '6px', background: showReverb ? 'var(--accent)' : 'var(--btn-bg)', color: showReverb ? ('var(--text-on-accent)') : 'var(--text-main)', flex: 1 }}>
                          {t('reverbTab').toUpperCase()}
                        </button>
                        <button onClick={() => setReverbEnabled(!reverbEnabled)} className={`secondary-btn ${reverbEnabled ? 'active' : ''}`} style={{ width: '30px', height: '30px', padding: 0, justifyContent: 'center', borderRadius: '50%', background: reverbEnabled ? 'var(--accent)' : 'rgba(255,255,255,0.06)', color: reverbEnabled ? ('var(--text-on-accent)') : 'var(--text-main)', flexShrink: 0 }}>
                          <Power size={14} />
                        </button>
                      </div>
                      <div style={{ display: 'flex', gap: '8px', width: '100%' }}>
                        <button onClick={() => { if (showAgc) { window.ipcRenderer.send('close-agc'); setShowAgc(false); } else { setShowAgc(true); window.ipcRenderer.send('open-agc'); } }} className={`secondary-btn ${showAgc ? 'active' : ''}`} style={{ justifyContent: 'center', fontSize: '10px', fontWeight: 900, padding: '8px 10px', borderRadius: '6px', background: showAgc ? 'var(--accent)' : 'var(--btn-bg)', color: showAgc ? ('var(--text-on-accent)') : 'var(--text-main)', flex: 1 }}>
                          {t('agcTab').toUpperCase()}
                        </button>
                        <button onClick={() => setAgcEnabled(!agcEnabled)} className={`secondary-btn ${agcEnabled ? 'active' : ''}`} style={{ width: '30px', height: '30px', padding: 0, justifyContent: 'center', borderRadius: '50%', background: agcEnabled ? 'var(--accent)' : 'rgba(255,255,255,0.06)', color: agcEnabled ? ('var(--text-on-accent)') : 'var(--text-main)', flexShrink: 0 }}>
                          <Power size={14} />
                        </button>
                      </div>
                      <div style={{ display: 'flex', gap: '8px', width: '100%' }}>
                        <button onClick={() => { if (showEqualizer) { window.ipcRenderer.send('close-equalizer'); setShowEqualizer(false); } else { setShowEqualizer(true); window.ipcRenderer.send('open-equalizer'); } }} className={`secondary-btn ${showEqualizer ? 'active' : ''}`} style={{ justifyContent: 'center', fontSize: '10px', fontWeight: 900, padding: '8px 10px', borderRadius: '6px', background: showEqualizer ? 'var(--accent)' : 'var(--btn-bg)', color: showEqualizer ? ('var(--text-on-accent)') : 'var(--text-main)', flex: 1 }}>
                          {t('equalizer').toUpperCase()}
                        </button>
                        <button onClick={() => setEqEnabled(!eqEnabled)} className={`secondary-btn ${eqEnabled ? 'active' : ''}`} style={{ width: '30px', height: '30px', padding: 0, justifyContent: 'center', borderRadius: '50%', background: eqEnabled ? 'var(--accent)' : 'rgba(255,255,255,0.06)', color: eqEnabled ? ('var(--text-on-accent)') : 'var(--text-main)', flexShrink: 0 }}>
                          <Power size={14} />
                        </button>
                      </div>
                      <div style={{ display: 'flex', gap: '8px', width: '100%' }}>
                        <button onClick={() => { if (showDigitalToReel) { window.ipcRenderer.send('close-digital-to-reel'); setShowDigitalToReel(false); } else { setShowDigitalToReel(true); window.ipcRenderer.send('open-digital-to-reel'); } }} className={`secondary-btn ${showDigitalToReel ? 'active' : ''}`} style={{ justifyContent: 'center', fontSize: '10px', fontWeight: 900, padding: '8px 10px', borderRadius: '6px', background: showDigitalToReel ? 'var(--accent)' : 'var(--btn-bg)', color: showDigitalToReel ? ('var(--text-on-accent)') : 'var(--text-main)', flex: 1 }}>
                          {t('digitalToReelTab').toUpperCase()}
                        </button>
                        <button onClick={() => setDigitalToReelEnabled(!digitalToReelEnabled)} className={`secondary-btn ${digitalToReelEnabled ? 'active' : ''}`} style={{ width: '30px', height: '30px', padding: 0, justifyContent: 'center', borderRadius: '50%', background: digitalToReelEnabled ? 'var(--accent)' : 'rgba(255,255,255,0.06)', color: digitalToReelEnabled ? ('var(--text-on-accent)') : 'var(--text-main)', flexShrink: 0 }}>
                          <Power size={14} />
                        </button>
                      </div>
                      <div style={{ display: 'flex', gap: '8px', width: '100%' }}>
                        <button onClick={() => { if (showLimiterWindow) { window.ipcRenderer.send('close-limiter'); setShowLimiterWindow(false); } else { setShowLimiterWindow(true); window.ipcRenderer.send('open-limiter'); } }} className={`secondary-btn ${showLimiterWindow ? 'active' : ''}`} style={{ justifyContent: 'center', fontSize: '10px', fontWeight: 900, padding: '8px 10px', borderRadius: '6px', background: showLimiterWindow ? 'var(--accent)' : 'var(--btn-bg)', color: showLimiterWindow ? ('var(--text-on-accent)') : 'var(--text-main)', flex: 1 }}>
                          {t('limiterTab').toUpperCase()}
                        </button>
                        <button onClick={() => setMasterLimiterEnabled(!masterLimiterEnabled)} className={`secondary-btn ${masterLimiterEnabled ? 'active' : ''}`} style={{ width: '30px', height: '30px', padding: 0, justifyContent: 'center', borderRadius: '50%', background: masterLimiterEnabled ? 'var(--accent)' : 'rgba(255,255,255,0.06)', color: masterLimiterEnabled ? ('var(--text-on-accent)') : 'var(--text-main)', flexShrink: 0 }}>
                          <Power size={14} />
                        </button>
                      </div>
                    </div>
                  </div>
                </div>

              </div>
            </div>

            {/* Right Column - Wow & Flutter (Mechanical Modulation) */}
            {dspTab === 'texture' && textureEffect === 'vinyl' && (
              <div style={{
                flex: 1,
                display: 'flex',
                flexDirection: 'column',
                background: 'rgba(0,0,0,0.18)',
                borderRadius: '12px',
                border: '1px solid rgba(255,255,255,0.06)',
                padding: '14px',
                minHeight: 0,
                minWidth: 0,
                marginLeft: '8px',
                overflow: 'hidden',
                position: 'relative',
                justifyContent: 'space-between',
                transition: 'all 0.3s ease'
              }}>
                <div>
                  <div style={{ display: 'flex', alignItems: 'center', gap: '8px', marginBottom: '14px', borderBottom: '1px solid rgba(255,255,255,0.05)', paddingBottom: '10px' }}>
                    <Activity size={14} style={{ color: vinylModulationEnabled ? 'var(--accent)' : 'var(--text-dim)' }} />
                    <div style={{ flex: 1, minWidth: 0 }}>
                      <h3 style={{ fontSize: '11px', fontWeight: 800, letterSpacing: '0.05em', margin: 0 }}>MECHANICAL MODULATION</h3>
                      <span style={{ fontSize: '8px', opacity: 0.5, textTransform: 'uppercase' }}>Analog Recorder Simulator</span>
                    </div>
                    <button
                      onClick={() => setVinylModulationEnabled(prev => !prev)}
                      title="Bypass Mechanical Modulation"
                      aria-label="Bypass Mechanical Modulation"
                      style={{
                        width: '28px',
                        height: '28px',
                        borderRadius: '50%',
                        border: `1px solid ${vinylModulationEnabled ? 'var(--accent)' : 'rgba(255,255,255,0.12)'}`,
                        background: vinylModulationEnabled ? 'var(--accent)' : 'rgba(255,255,255,0.04)',
                        color: vinylModulationEnabled ? ('var(--text-on-accent)') : 'var(--text-dim)',
                        display: 'flex',
                        alignItems: 'center',
                        justifyContent: 'center',
                        cursor: 'pointer',
                        boxShadow: vinylModulationEnabled ? '0 0 10px var(--accent-glow)' : 'none',
                        flexShrink: 0
                      }}
                    >
                      <Power size={13} />
                    </button>
                  </div>

                  <div style={{ display: 'flex', flexDirection: 'column', gap: '14px', opacity: vinylModulationEnabled ? 1 : 0.45 }}>
                    <div>
                      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '4px' }}>
                        <span style={{ fontSize: '10px', fontWeight: 800, opacity: 0.55, letterSpacing: '0.08em', textTransform: 'uppercase' }}>{t('wowRate')}</span>
                        <span style={{ fontSize: '10px', fontWeight: 700, color: 'var(--accent)' }}>{vinylWowRate.toFixed(2)} Hz</span>
                      </div>
                      <input type="range" min={WOW_RATE_MIN} max={WOW_RATE_MAX} step={WOW_RATE_STEP} value={vinylWowRate} onContextMenu={(e) => { e.preventDefault(); setVinylWowRate(0.75); }} onChange={(e) => setVinylWowRate(parseFloat(e.target.value))} style={{ width: '100%', accentColor: 'var(--accent)' }} className="settings-slider" />
                      <span style={{ fontSize: '8px', opacity: 0.4 }}>Right-click to reset to default</span>
                    </div>

                    <div>
                      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '4px' }}>
                        <span style={{ fontSize: '10px', fontWeight: 800, opacity: 0.55, letterSpacing: '0.08em', textTransform: 'uppercase' }}>{t('wowDepth')}</span>
                        <span style={{ fontSize: '10px', fontWeight: 700, color: 'var(--accent)' }}>{vinylWowDepth.toFixed(1)}%</span>
                      </div>
                      <input type="range" min={WOW_DEPTH_MIN} max={WOW_DEPTH_MAX} step={WOW_DEPTH_STEP} value={vinylWowDepth} onContextMenu={(e) => { e.preventDefault(); setVinylWowDepth(1); }} onChange={(e) => setVinylWowDepth(parseFloat(e.target.value))} style={{ width: '100%', accentColor: 'var(--accent)' }} className="settings-slider" />
                      <span style={{ fontSize: '8px', opacity: 0.4 }}>Adjusts low frequency cyclic pitch variations</span>
                    </div>

                    <div>
                      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '4px' }}>
                        <span style={{ fontSize: '10px', fontWeight: 800, opacity: 0.55, letterSpacing: '0.08em', textTransform: 'uppercase' }}>{t('flutterRate')}</span>
                        <span style={{ fontSize: '10px', fontWeight: 700, color: 'var(--accent)' }}>{vinylFlutterRate.toFixed(1)} Hz</span>
                      </div>
                      <input type="range" min={FLUTTER_RATE_MIN} max={FLUTTER_RATE_MAX} step={FLUTTER_RATE_STEP} value={vinylFlutterRate} onContextMenu={(e) => { e.preventDefault(); setVinylFlutterRate(1.3); }} onChange={(e) => setVinylFlutterRate(parseFloat(e.target.value))} style={{ width: '100%', accentColor: 'var(--accent)' }} className="settings-slider" />
                      <span style={{ fontSize: '8px', opacity: 0.4 }}>Right-click to reset to default</span>
                    </div>

                    <div>
                      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '4px' }}>
                        <span style={{ fontSize: '10px', fontWeight: 800, opacity: 0.55, letterSpacing: '0.08em', textTransform: 'uppercase' }}>{t('flutterDepth')}</span>
                        <span style={{ fontSize: '10px', fontWeight: 700, color: 'var(--accent)' }}>{vinylFlutterDepth.toFixed(1)}%</span>
                      </div>
                      <input type="range" min={FLUTTER_DEPTH_MIN} max={FLUTTER_DEPTH_MAX} step={FLUTTER_DEPTH_STEP} value={vinylFlutterDepth} onContextMenu={(e) => { e.preventDefault(); setVinylFlutterDepth(0.5); }} onChange={(e) => setVinylFlutterDepth(parseFloat(e.target.value))} style={{ width: '100%', accentColor: 'var(--accent)' }} className="settings-slider" />
                      <span style={{ fontSize: '8px', opacity: 0.4 }}>Adjusts rapid, fluttery pitch fluctuations</span>
                    </div>
                  </div>
                </div>
              </div>
            )}
          </div>
        </div>
      </div>

      {/* Save preset name modal */}
      <AnimatePresence>
        {showDspPresetNameModal && (
          <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} style={{ position: 'fixed', inset: 0, background: 'rgba(0,0,0,0.5)', display: 'flex', alignItems: 'center', justifyContent: 'center', zIndex: 10000 }}>
            <motion.div initial={{ scale: 0.9 }} animate={{ scale: 1 }} className="settings-modal glass" style={{ width: '320px', padding: '20px' }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '12px' }}>
                <h3 style={{ fontSize: '13px', fontWeight: 800 }}>{t('saveDspPreset').toUpperCase()}</h3>
                <button onClick={() => setShowDspPresetNameModal(false)} className="control-btn"><X size={14} /></button>
              </div>
              <input
                type="text"
                value={dspPresetNameInput}
                onChange={(e) => setDspPresetNameInput(e.target.value)}
                maxLength={40}
                onKeyDown={(e) => { if (e.key === 'Enter') handleConfirmSaveDspPreset(); if (e.key === 'Escape') setShowDspPresetNameModal(false); }}
                style={{ width: '100%', padding: '8px', background: 'rgba(0,0,0,0.2)', color: 'var(--text-main)', border: '1px solid rgba(255,255,255,0.1)', borderRadius: '4px', marginBottom: '12px' }}
                placeholder={t('dspPresetNamePlaceholder') || 'Preset name'}
                autoFocus
              />
              <div style={{ display: 'flex', gap: '8px' }}>
                <button onClick={handleConfirmSaveDspPreset} className="primary-btn" style={{ flex: 1, padding: '8px', background: 'var(--accent)', color: 'var(--text-on-accent)', border: 'none', borderRadius: '4px', fontWeight: 700, cursor: 'pointer' }}>{t('save')}</button>
                <button onClick={() => setShowDspPresetNameModal(false)} className="primary-btn" style={{ flex: 1, padding: '8px', background: 'var(--bg-card)', color: 'var(--text-main)', border: '1px solid var(--border)', borderRadius: '4px', fontWeight: 700, cursor: 'pointer' }}>{t('cancel')}</button>
              </div>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>

      {/* Delete preset modal */}
      <AnimatePresence>
        {showDspPresetDeleteModal && (
          <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} style={{ position: 'fixed', inset: 0, background: 'rgba(0,0,0,0.5)', display: 'flex', alignItems: 'center', justifyContent: 'center', zIndex: 10000 }}>
            <motion.div initial={{ scale: 0.9 }} animate={{ scale: 1 }} className="settings-modal glass" style={{ width: '320px', padding: '20px', textAlign: 'center' }}>
              <h3 style={{ fontSize: '13px', fontWeight: 800, marginBottom: '8px' }}>{t('deleteDspPresetConfirm') || 'Delete preset?'}</h3>
              <p style={{ fontSize: '11px', opacity: 0.7, marginBottom: '16px' }}>{t('deleteDspPresetWarning') || 'This cannot be undone.'}</p>
              <div style={{ display: 'flex', gap: '8px' }}>
                <button onClick={handleConfirmDeleteDspPreset} className="primary-btn" style={{ flex: 1, padding: '8px', background: '#ef4444', color: 'white', border: 'none', borderRadius: '4px', fontWeight: 700, cursor: 'pointer' }}>{t('delete')}</button>
                <button onClick={() => setShowDspPresetDeleteModal(false)} className="primary-btn" style={{ flex: 1, padding: '8px', background: 'var(--bg-card)', color: 'var(--text-main)', border: '1px solid var(--border)', borderRadius: '4px', fontWeight: 700, cursor: 'pointer' }}>{t('cancel')}</button>
              </div>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}
