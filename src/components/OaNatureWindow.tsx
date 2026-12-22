import React, { useEffect, useState } from 'react';
import { useThemeSync } from '../hooks/useThemeSync';
import { motion } from 'framer-motion';
import { CloudRain, Droplets, Power, RefreshCw, Waves, Wind, X, Sliders, Zap, Music } from 'lucide-react';
import { NATURE_PALETTES, OaNatureDisplay } from './OaNatureDisplay';
import { translations } from '../translations';
import { OA_NATURE_DEFAULTS, setThunderFlashCallback } from '../audio/OaNature';

const LANGUAGES = ['en', 'es', 'pt', 'fr', 'it', 'de', 'ru'] as const;
type Language = (typeof LANGUAGES)[number];
const DEFAULT_LANG: Language = 'en';

type NatureState = {
  enabled: boolean;
  masterVolume: number;
  rainVolume: number;
  windVolume: number;
  rainTone: number;
  windIntensity: number;
  windowClosed: boolean;
  stereoWidth: number;
  aeroPhaseDepth: number;
  aeroPhaseRate: number;
  aeroPhaseWaveform: string;
  rainLoopMode: string;
  dropDensities: number[];
  thunderVolume: number;
  thunderDensity: number;
  masterSourceGain: number;
  musicDepth: number;
};

function getLanguage(): Language {
  const saved = typeof window !== 'undefined' ? localStorage.getItem('language') : null;
  if (saved && LANGUAGES.includes(saved as Language)) return saved as Language;
  return DEFAULT_LANG;
}

const readState = (): NatureState => ({
  enabled: localStorage.getItem('oaNatureEnabled') === 'true',
  masterVolume: parseFloat(localStorage.getItem('oaNatureMasterVolume') || OA_NATURE_DEFAULTS.masterVolume.toString()),
  rainVolume: parseFloat(localStorage.getItem('oaNatureRainVolume') || OA_NATURE_DEFAULTS.rainVolume.toString()),
  windVolume: parseFloat(localStorage.getItem('oaNatureWindVolume') || OA_NATURE_DEFAULTS.windVolume.toString()),
  rainTone: parseFloat(localStorage.getItem('oaNatureRainTone') || OA_NATURE_DEFAULTS.rainTone.toString()),
  windIntensity: parseFloat(localStorage.getItem('oaNatureWindIntensity') || OA_NATURE_DEFAULTS.windIntensity.toString()),
  windowClosed: localStorage.getItem('oaNatureWindowClosed') === 'true',
  stereoWidth: parseFloat(localStorage.getItem('oaNatureStereoWidth') || OA_NATURE_DEFAULTS.stereoWidth.toString()),
  aeroPhaseDepth: parseFloat(localStorage.getItem('oaNatureAeroPhaseDepth') || OA_NATURE_DEFAULTS.aeroPhaseDepth.toString()),
  aeroPhaseRate: parseFloat(localStorage.getItem('oaNatureAeroPhaseRate') || OA_NATURE_DEFAULTS.aeroPhaseRate.toString()),
  aeroPhaseWaveform: localStorage.getItem('oaNatureAeroPhaseWaveform') || OA_NATURE_DEFAULTS.aeroPhaseWaveform,
  rainLoopMode: localStorage.getItem('oaNatureRainLoopMode') || OA_NATURE_DEFAULTS.rainLoopMode,
  dropDensities: (() => {
    try {
      const saved = JSON.parse(localStorage.getItem('oaNatureDropDensities') || 'null');
      return Array.isArray(saved) ? saved.slice(0, 5).map(value => Math.max(0, Math.min(1, Number(value) || 0))) : OA_NATURE_DEFAULTS.dropDensities;
    } catch (_) {
      return OA_NATURE_DEFAULTS.dropDensities;
    }
  })(),
  thunderVolume: parseFloat(localStorage.getItem('oaNatureThunderVolume') || OA_NATURE_DEFAULTS.thunderVolume.toString()),
  thunderDensity: parseFloat(localStorage.getItem('oaNatureThunderDensity') || OA_NATURE_DEFAULTS.thunderDensity.toString()),
  masterSourceGain: parseFloat(localStorage.getItem('masterSourceGain') || '0'),
  musicDepth: parseFloat(localStorage.getItem('oaNatureMusicDepth') || '0'),
});

const Slider = ({
  label,
  value,
  min,
  max,
  step,
  unit,
  icon,
  onChange,
  displayFactor,
  fractionDigits
}: {
  label: string;
  value: number;
  min: number;
  max: number;
  step: number;
  unit?: string;
  icon: React.ReactNode;
  onChange: (value: number) => void;
  displayFactor?: number;
  fractionDigits?: number;
}) => (
  <div>
    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '6px' }}>
      <span style={{ display: 'flex', alignItems: 'center', gap: '6px', fontSize: '10px', fontWeight: 800, opacity: 0.62, letterSpacing: '0.08em', textTransform: 'uppercase' }}>{icon}{label}</span>
      <span style={{ fontSize: '10px', fontWeight: 800, color: 'var(--accent)' }}>{unit === '%' ? `${Math.round(value * 100)}%` : displayFactor ? `${(value * displayFactor).toFixed(fractionDigits ?? 2)}${unit || ''}` : fractionDigits !== undefined ? `${value.toFixed(fractionDigits)}${unit || ''}` : `${Math.round(value)}${unit || ''}`}</span>
    </div>
    <input type="range" min={min} max={max} step={step} value={value} onChange={e => onChange(parseFloat(e.target.value))} className="settings-slider" style={{ width: '100%' }} />
  </div>
);

export default function OaNatureWindow() {
  useThemeSync();
  const [language, setLanguage] = useState(getLanguage());
  const [displayColorIdx, setDisplayColorIdx] = useState(() => {
    const saved = localStorage.getItem('oaNatureDisplayColor');
    return saved ? parseInt(saved, 10) : 0;
  });
  const [state, setState] = useState<NatureState>(readState);
  const [showAdvanced, setShowAdvanced] = useState(false);
  const [showDrops, setShowDrops] = useState(false);
  const [showThunder, setShowThunder] = useState(false);
  const [showMusic, setShowMusic] = useState(false);
  const [flashOpacity, setFlashOpacity] = useState(0);

  const t = (key: string) => translations[language]?.[key] || translations.en?.[key] || key;
  const display = NATURE_PALETTES[displayColorIdx] || NATURE_PALETTES[0];

  const writeSetting = <K extends keyof NatureState>(key: K, value: NatureState[K]) => {
    setState(prev => ({ ...prev, [key]: value }));
    if (key === 'enabled') {
      if (value) {
        const saved = parseFloat(localStorage.getItem('oaNatureMusicDepthSaved') || '');
        const depth = Number.isFinite(saved) ? saved : state.musicDepth;
        localStorage.setItem('oaNatureMusicDepth', depth.toString());
        setState(prev => ({ ...prev, musicDepth: depth }));
        localStorage.removeItem('oaNatureMusicDepthSaved');
      } else {
        localStorage.setItem('oaNatureMusicDepthSaved', state.musicDepth.toString());
        localStorage.setItem('oaNatureMusicDepth', '0');
        setState(prev => ({ ...prev, musicDepth: 0 }));
      }
    }
    if (key === 'musicDepth' && !state.enabled) {
      localStorage.setItem('oaNatureMusicDepthSaved', String(value));
    }
    const storageKey = key === 'masterSourceGain' ? 'masterSourceGain' : `oaNature${key.charAt(0).toUpperCase()}${key.slice(1)}`;
    localStorage.setItem(storageKey, Array.isArray(value) ? JSON.stringify(value) : String(value));
  };

  const writeDropDensity = (index: number, value: number) => {
    const next = state.dropDensities.map((density, i) => i === index ? value : density);
    writeSetting('dropDensities', next);
  };

  const handleReset = () => {
    const resetState: NatureState = {
      enabled: false,
      masterVolume: OA_NATURE_DEFAULTS.masterVolume,
      rainVolume: OA_NATURE_DEFAULTS.rainVolume,
      windVolume: OA_NATURE_DEFAULTS.windVolume,
      rainTone: OA_NATURE_DEFAULTS.rainTone,
      windIntensity: OA_NATURE_DEFAULTS.windIntensity,
      windowClosed: OA_NATURE_DEFAULTS.windowClosed,
      stereoWidth: OA_NATURE_DEFAULTS.stereoWidth,
      aeroPhaseDepth: OA_NATURE_DEFAULTS.aeroPhaseDepth,
      aeroPhaseRate: OA_NATURE_DEFAULTS.aeroPhaseRate,
      aeroPhaseWaveform: OA_NATURE_DEFAULTS.aeroPhaseWaveform,
      rainLoopMode: OA_NATURE_DEFAULTS.rainLoopMode,
      dropDensities: OA_NATURE_DEFAULTS.dropDensities,
      thunderVolume: OA_NATURE_DEFAULTS.thunderVolume,
      thunderDensity: OA_NATURE_DEFAULTS.thunderDensity,
      masterSourceGain: 0,
      musicDepth: 0
    };
    setState(resetState);
    localStorage.setItem('oaNatureEnabled', 'false');
    localStorage.setItem('oaNatureMasterVolume', resetState.masterVolume.toString());
    localStorage.setItem('oaNatureRainVolume', resetState.rainVolume.toString());
    localStorage.setItem('oaNatureWindVolume', resetState.windVolume.toString());
    localStorage.setItem('oaNatureRainTone', resetState.rainTone.toString());
    localStorage.setItem('oaNatureWindIntensity', resetState.windIntensity.toString());
    localStorage.setItem('oaNatureWindowClosed', resetState.windowClosed.toString());
    localStorage.setItem('oaNatureStereoWidth', resetState.stereoWidth.toString());
    localStorage.setItem('oaNatureAeroPhaseDepth', resetState.aeroPhaseDepth.toString());
    localStorage.setItem('oaNatureAeroPhaseRate', resetState.aeroPhaseRate.toString());
    localStorage.setItem('oaNatureAeroPhaseWaveform', resetState.aeroPhaseWaveform);
    localStorage.setItem('oaNatureRainLoopMode', resetState.rainLoopMode);
    localStorage.setItem('oaNatureDropDensities', JSON.stringify(resetState.dropDensities));
    localStorage.setItem('oaNatureThunderVolume', resetState.thunderVolume.toString());
    localStorage.setItem('oaNatureThunderDensity', resetState.thunderDensity.toString());
    localStorage.setItem('masterSourceGain', '0');
    localStorage.setItem('oaNatureMusicDepth', '0');
  };

  useEffect(() => {
    const handleStorage = (e: StorageEvent) => {
      if (e.key === 'language' && e.newValue) setLanguage(e.newValue as Language);
      if ((e.key?.startsWith('oaNature') && e.key !== 'oaNatureThunderFlash') || e.key === 'masterSourceGain') {
        setState(readState());
      }
      if (e.key === 'oaNatureThunderFlash' && e.newValue) {
        const parts = e.newValue.split('|');
        if (parts.length > 1) {
          const intensity = parseFloat(parts[1]);
          setFlashOpacity(intensity);
          setTimeout(() => setFlashOpacity(0), 60 + Math.random() * 80);
          setTimeout(() => {
            if (Math.random() > 0.4) {
              setFlashOpacity(intensity * 0.6);
              setTimeout(() => setFlashOpacity(0), 40 + Math.random() * 40);
            }
          }, 150 + Math.random() * 100);
        }
      }
    };
    window.addEventListener('storage', handleStorage);
    return () => window.removeEventListener('storage', handleStorage);
  }, []);

  useEffect(() => {
    const savedOpacity = localStorage.getItem('opacity');
    document.documentElement.style.setProperty('--bg-alpha', savedOpacity || '0.95');
    const handleOpacityStorage = (e: StorageEvent) => {
      if (e.key === 'opacity' && e.newValue) document.documentElement.style.setProperty('--bg-alpha', e.newValue);
    };
    window.addEventListener('storage', handleOpacityStorage);
    return () => window.removeEventListener('storage', handleOpacityStorage);
  }, []);

  useEffect(() => {
    window.ipcRenderer.send('resize-oa-nature', 700, 480);
  }, []);

  return (
    <div style={{ background: 'transparent', display: 'flex', alignItems: 'center', justifyContent: 'center', height: '100vh', width: '100vw', padding: '16px', overflow: 'hidden', boxSizing: 'border-box' }}>
      <motion.div initial={{ scale: 0.95, opacity: 0 }} animate={{ scale: 1, opacity: 1 }} className="settings-modal glass" style={{ width: '100%', height: '100%', margin: 0, display: 'flex', flexDirection: 'column', position: 'relative', zIndex: 100, boxShadow: '0 8px 32px rgba(0,0,0,0.15)', overflow: 'hidden' }}>
        <div className="settings-header" style={{ WebkitAppRegion: 'drag', position: 'relative', zIndex: 50, userSelect: 'none', WebkitUserSelect: 'none', display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '6px' } as any}>
          <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
            <CloudRain size={14} style={{ color: 'var(--accent)' }} />
            <h2 style={{ fontSize: '12px', fontWeight: 900, letterSpacing: '0.08em' }}>OA NATURE</h2>
          </div>
          <div style={{ display: 'flex', gap: '8px', WebkitAppRegion: 'no-drag' } as any}>
            <button onClick={() => writeSetting('enabled', !state.enabled)} className={`secondary-btn ${state.enabled ? 'active' : ''}`} title={state.enabled ? t('offLabel') : t('onLabel')} style={{ width: '28px', height: '28px', background: state.enabled ? 'var(--accent)' : 'rgba(255,255,255,0.05)', color: state.enabled ? 'var(--text-on-accent)' : 'var(--text-disabled)', opacity: 1 }}>
              <Power size={14} />
            </button>
            <button onClick={handleReset} className="control-btn" title={t('reset')}><RefreshCw size={14} /></button>
            <button onClick={() => window.ipcRenderer.send('close-oa-nature')} className="control-btn"><X size={16} /></button>
          </div>
        </div>

        <div style={{ fontSize: '9px', lineHeight: 1.35, opacity: 0.58, padding: '0 14px 6px 14px', WebkitAppRegion: 'no-drag' } as any}>
          {t('oaNatureDesc')}
        </div>

        <div style={{ display: 'flex', gap: '14px', padding: '14px', background: 'rgba(0,0,0,0.16)', borderRadius: '8px', border: '1px solid rgba(255,255,255,0.05)', flex: 1, overflow: 'hidden', WebkitAppRegion: 'no-drag' } as any}>
          <div style={{ width: '265px', flexShrink: 0, display: 'flex', flexDirection: 'column', gap: '15px', padding: '0 15px', WebkitAppRegion: 'no-drag' } as any}>
            <div style={{ display: 'flex', gap: '8px' }}>
              <button onClick={() => { setShowAdvanced(!showAdvanced); setShowDrops(false); setShowThunder(false); setShowMusic(false); }} className={`secondary-btn ${showAdvanced ? 'active' : ''}`} title={t('oaNatureAdvanced')} style={{ width: '28px', flexShrink: 0, justifyContent: 'center', background: showAdvanced ? 'var(--accent)' : 'rgba(255,255,255,0.04)', color: showAdvanced ? 'var(--text-on-accent)' : 'var(--text-main)', padding: '8px', borderRadius: '5px' }}>
                <Sliders size={12} />
              </button>
              <button onClick={() => { setShowDrops(!showDrops); setShowAdvanced(false); setShowThunder(false); setShowMusic(false); }} className={`secondary-btn ${showDrops ? 'active' : ''}`} title={t('oaNatureDrops')} style={{ width: '28px', flexShrink: 0, justifyContent: 'center', background: showDrops ? 'var(--accent)' : 'rgba(255,255,255,0.04)', color: showDrops ? 'var(--text-on-accent)' : 'var(--text-main)', padding: '8px', borderRadius: '5px' }}>
                <Droplets size={12} />
              </button>
              <button onClick={() => { setShowThunder(!showThunder); setShowAdvanced(false); setShowDrops(false); setShowMusic(false); }} className={`secondary-btn ${showThunder ? 'active' : ''}`} title={t('oaNatureThunder')} style={{ width: '28px', flexShrink: 0, justifyContent: 'center', background: showThunder ? 'var(--accent)' : 'rgba(255,255,255,0.04)', color: showThunder ? 'var(--text-on-accent)' : 'var(--text-main)', padding: '8px', borderRadius: '5px' }}>
                <Zap size={12} />
              </button>
              <button onClick={() => { setShowMusic(!showMusic); setShowAdvanced(false); setShowDrops(false); setShowThunder(false); }} className={`secondary-btn ${showMusic ? 'active' : ''}`} title={t('musicControl') || 'Music Control'} style={{ width: '28px', flexShrink: 0, justifyContent: 'center', background: showMusic ? 'var(--accent)' : 'rgba(255,255,255,0.04)', color: showMusic ? 'var(--text-on-accent)' : 'var(--text-main)', padding: '8px', borderRadius: '5px' }}>
                <Music size={12} />
              </button>
              <button onClick={() => writeSetting('windowClosed', !state.windowClosed)} className={`secondary-btn ${state.windowClosed ? 'active' : ''}`} style={{ flex: 1, justifyContent: 'center', background: state.windowClosed ? 'var(--accent)' : 'rgba(255,255,255,0.04)', color: state.windowClosed ? 'var(--text-on-accent)' : 'var(--text-main)', fontSize: '10px', fontWeight: 900, padding: '8px', borderRadius: '5px' }}>
                {state.windowClosed ? t('oaNatureWindowClosed') : t('oaNatureWindowOpen')}
              </button>
            </div>

            {showDrops ? (
              <>
                <div style={{ display: 'flex', gap: '4px' }}>
                  {(['loop1', 'loop2'] as const).map((loop, index) => (
                    <button
                      key={loop}
                      onClick={() => writeSetting('rainLoopMode', loop)}
                      className={`secondary-btn ${state.rainLoopMode === loop ? 'active' : ''}`}
                      style={{ flex: 1, padding: '6px', fontSize: '9px', background: state.rainLoopMode === loop ? 'var(--accent)' : 'rgba(255,255,255,0.04)', color: state.rainLoopMode === loop ? 'var(--text-on-accent)' : 'var(--text-main)', borderRadius: '4px', fontWeight: 900 }}
                    >
                      {`${t('oaNatureRainLoop')} ${index + 1}`}
                    </button>
                  ))}
                </div>
                {state.dropDensities.map((density, index) => (
                  <Slider key={index} label={`${t('oaNatureDrop')} ${index + 1}`} value={density} min={0} max={1} step={0.01} unit="%" icon={<Droplets size={12} />} onChange={v => writeDropDensity(index, v)} />
                ))}
              </>
            ) : showThunder ? (
              <>
                <Slider label={t('oaNatureThunderVolume') || 'Thunder Volume'} value={state.thunderVolume} min={0} max={1} step={0.01} unit="%" icon={<Zap size={12} />} onChange={v => writeSetting('thunderVolume', v)} />
                <Slider label={t('oaNatureThunderDensity') || 'Thunder Density'} value={state.thunderDensity} min={0} max={1} step={0.01} unit="%" icon={<Zap size={12} />} onChange={v => writeSetting('thunderDensity', v)} />
              </>
            ) : showMusic ? (
              <>
                <Slider label={t('musicSourceVolume') || 'Source Volume'} value={state.masterSourceGain} min={-20} max={0} step={0.1} unit=" dB" icon={<Waves size={12} />} onChange={v => writeSetting('masterSourceGain', v)} fractionDigits={1} />
                <div style={{ opacity: state.enabled ? 1 : 0.5, transition: 'opacity 0.2s', pointerEvents: state.enabled ? 'auto' : 'none' }}>
                  <Slider label={t('musicDepth') || 'Music Depth'} value={state.musicDepth / 100} min={0} max={1} step={0.01} unit="%" icon={<Music size={12} />} onChange={v => writeSetting('musicDepth', v * 100)} />
                </div>
              </>
            ) : !showAdvanced ? (
              <>
                <Slider label={t('oaNatureVolume')} value={state.masterVolume} min={0} max={1} step={0.01} unit="%" icon={<Waves size={12} />} onChange={v => writeSetting('masterVolume', v)} />
                <Slider label={t('oaNatureRain')} value={state.rainVolume} min={0} max={1} step={0.01} unit="%" icon={<CloudRain size={12} />} onChange={v => writeSetting('rainVolume', v)} />
                <Slider label={t('oaNatureRainTone')} value={state.rainTone} min={200} max={2400} step={10} unit=" Hz" icon={<CloudRain size={12} />} onChange={v => writeSetting('rainTone', v)} />
                <div style={{ display: 'flex', gap: '4px' }}>
                  {(['loop1', 'loop2'] as const).map((loop, index) => (
                    <button
                      key={loop}
                      onClick={() => writeSetting('rainLoopMode', loop)}
                      className={`secondary-btn ${state.rainLoopMode === loop ? 'active' : ''}`}
                      style={{ flex: 1, padding: '5px', fontSize: '9px', background: state.rainLoopMode === loop ? 'var(--accent)' : 'rgba(255,255,255,0.04)', color: state.rainLoopMode === loop ? 'var(--text-on-accent)' : 'var(--text-main)', borderRadius: '4px', fontWeight: 900 }}
                    >
                      {`${t('oaNatureRainLoop')} ${index + 1}`}
                    </button>
                  ))}
                </div>
                <Slider label={t('oaNatureWind')} value={state.windVolume} min={0} max={1} step={0.01} unit="%" icon={<Wind size={12} />} onChange={v => writeSetting('windVolume', v)} />
                <Slider label={t('oaNatureWindGusts')} value={state.windIntensity} min={0} max={1} step={0.01} unit="%" icon={<Wind size={12} />} onChange={v => writeSetting('windIntensity', v)} />
              </>
            ) : (
              <>
                <Slider label={t('oaNatureStereoWidth') === 'oaNatureStereoWidth' ? 'STEREO WIDENER' : t('oaNatureStereoWidth')} value={state.stereoWidth} min={0} max={1} step={0.01} unit="%" icon={<Sliders size={12} />} onChange={v => writeSetting('stereoWidth', v)} />
                <Slider label={t('aeroPhaseDepth')} value={state.aeroPhaseDepth} min={0} max={1.5} step={0.01} unit=" ms" displayFactor={10} icon={<Waves size={12} />} onChange={v => writeSetting('aeroPhaseDepth', v)} />
                <Slider label={t('aeroPhaseRate')} value={state.aeroPhaseRate} min={0.1} max={3.0} step={0.01} unit=" Hz" displayFactor={1} icon={<RefreshCw size={12} />} onChange={v => writeSetting('aeroPhaseRate', v)} />

                <div style={{ display: 'flex', gap: '4px', marginTop: '4px' }}>
                  {['sine', 'triangle', 'random'].map(wave => (
                    <button
                      key={wave}
                      onClick={() => writeSetting('aeroPhaseWaveform', wave)}
                      title={t(`aeroPhaseWave${wave.charAt(0).toUpperCase() + wave.slice(1)}Desc`)}
                      className={`secondary-btn ${state.aeroPhaseWaveform === wave ? 'active' : ''}`}
                      style={{ flex: 1, padding: '4px', fontSize: '9px', background: state.aeroPhaseWaveform === wave ? 'var(--accent)' : 'rgba(255,255,255,0.04)', color: state.aeroPhaseWaveform === wave ? 'var(--text-on-accent)' : 'var(--text-main)', borderRadius: '4px' }}
                    >
                      {wave.toUpperCase()}
                    </button>
                  ))}
                </div>
              </>
            )}
          </div>

          <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', flex: 1 }}>
            <OaNatureDisplay
              palette={display}
              enabled={state.enabled}
              windowClosed={state.windowClosed}
              rainVolume={state.rainVolume}
              windVolume={state.windVolume}
              windIntensity={state.windIntensity}
              thunderVolume={state.thunderVolume}
              flashOpacity={flashOpacity}
              labels={{
                place: state.windowClosed ? t('oaNatureInterior') : t('oaNatureOpenAir'),
                rain: t('oaNatureRain'),
                wind: t('oaNatureWind'),
                thunder: t('oaNatureThunder'),
              }}
              onNextPalette={() => {
                const next = (displayColorIdx + 1) % NATURE_PALETTES.length;
                setDisplayColorIdx(next);
                localStorage.setItem('oaNatureDisplayColor', next.toString());
              }}
            />
          </div>
        </div>
      </motion.div>
    </div>
  );
}
