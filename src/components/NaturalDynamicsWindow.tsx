import React, { useEffect, useState, useRef, useMemo } from 'react';
import { useThemeSync } from '../hooks/useThemeSync';
import { motion } from 'framer-motion';
import { Activity, Gauge, Power, SlidersHorizontal, X } from 'lucide-react';
import { translations } from '../translations';

const DEFAULT_CROSSOVERS = [60, 250, 1000, 4000, 8000];
const DEFAULT_INTENSITIES = new Array(6).fill(0);

function readNumber(key: string, fallback: number) {
  const saved = localStorage.getItem(key);
  if (saved === null) return fallback;
  const parsed = parseFloat(saved);
  return Number.isFinite(parsed) ? parsed : fallback;
}

function readArray(key: string, fallback: number[]) {
  try {
    const saved = localStorage.getItem(key);
    if (!saved) return fallback;
    const parsed = JSON.parse(saved);
    return Array.isArray(parsed) ? parsed : fallback;
  } catch (_) {
    return fallback;
  }
}

function formatFrequency(value: number) {
  return value >= 1000 ? `${(value / 1000).toFixed(value >= 10000 ? 0 : 1)} kHz` : `${Math.round(value)} Hz`;
}

function sanitizeCrossovers(values: number[]) {
  const next = [...DEFAULT_CROSSOVERS];
  values.slice(0, 5).forEach((value, index) => {
    next[index] = Number.isFinite(value) ? value : DEFAULT_CROSSOVERS[index];
  });
  next[0] = Math.max(30, Math.min(180, next[0]));
  next[1] = Math.max(next[0] + 20, Math.min(600, next[1]));
  next[2] = Math.max(next[1] + 80, Math.min(2400, next[2]));
  next[3] = Math.max(next[2] + 250, Math.min(7000, next[3]));
  next[4] = Math.max(next[3] + 500, Math.min(16000, next[4]));
  return next;
}

const LED_COLORS = {
  classic: {
    normal: '#22c55e',
    mid: '#eab308',
    warning: '#f97316',
    peak: '#ef4444'
  },
  cyber: {
    normal: '#3b82f6',
    mid: '#00f0ff',
    warning: '#a855f7',
    peak: '#d946ef'
  },
  aurora: {
    normal: '#00f5d4',
    mid: '#8b5cf6',
    warning: '#ec4899',
    peak: '#facc15'
  }
};

function ActivityLeds({ value, styleName = 'classic' }: { value: number; styleName?: 'classic' | 'cyber' | 'aurora' }) {
  const colors = LED_COLORS[styleName] || LED_COLORS.classic;
  return (
    <div style={{ display: 'flex', gap: '3px' }}>
      {[1, 2, 3, 4, 5].map((step) => {
        const color =
          step === 5 ? colors.peak :
            step === 4 ? colors.warning :
              step === 3 ? colors.mid :
                colors.normal;
        const active = value >= step;
        return (
          <div
            key={step}
            style={{
              width: '15px',
              height: '8px',
              borderRadius: '2px',
              background: active ? color : 'rgba(255,255,255,0.1)',
              boxShadow: active ? `0 0 6px ${color}` : 'none',
              transition: 'all 0.05s'
            }}
          />
        );
      })}
    </div>
  );
}

export default function NaturalDynamicsWindow() {
  const { isLight, isLightAccent } = useThemeSync();
  const [language, setLanguage] = useState(() => {
    const saved = localStorage.getItem('language');
    if (saved) return saved;
    const sysLang = window.navigator.language.split('-')[0];
    return translations[sysLang] ? sysLang : 'en';
  });

  const t = (key: keyof typeof translations['en']) => translations[language]?.[key] || translations.en?.[key] || key;


  const [tab, setTab] = useState<'global' | 'crossover' | 'intensity'>('global');
  const [enabled, setEnabled] = useState(() => localStorage.getItem('naturalDynamicsEnabled') === 'true');
  const [multiplier, setMultiplier] = useState(() => readNumber('naturalDynamicsGlobalMultiplier', 1));
  const [threshold, setThreshold] = useState(() => readNumber('naturalDynamicsThreshold', -16));
  const [attack, setAttack] = useState(() => readNumber('naturalDynamicsAttack', 20));
  const [release, setRelease] = useState(() => readNumber('naturalDynamicsRelease', 180));
  const [crossovers, setCrossovers] = useState(() => sanitizeCrossovers(readArray('naturalDynamicsCrossovers', DEFAULT_CROSSOVERS)));
  const [intensities, setIntensities] = useState(() => readArray('naturalDynamicsIntensities', DEFAULT_INTENSITIES).slice(0, 6));
  const [activity, setActivity] = useState<number[]>(() => readArray('naturalDynamicsActivity', DEFAULT_INTENSITIES).slice(0, 6));
  const [placement, setPlacement] = useState<'pre-tone' | 'post-stereo'>(() => {
    return localStorage.getItem('naturalDynamicsPlacement') === 'post-stereo' ? 'post-stereo' : 'pre-tone';
  });

  const [vuMeterStyle, setVuMeterStyle] = useState<'classic' | 'cyber' | 'aurora'>(() => {
    return (localStorage.getItem('vuMeterStyle') as any) || 'classic';
  });

  const bandRanges = useMemo(() => {
    const edges = [20, ...crossovers, 20000];
    return Array.from({ length: 6 }, (_, index) => `${formatFrequency(edges[index])} - ${formatFrequency(edges[index + 1])}`);
  }, [crossovers]);

  useEffect(() => {
    const handleStorage = (e: StorageEvent) => {
      if (e.key === 'language' && e.newValue) setLanguage(e.newValue);
      if (e.key === 'vuMeterStyle' && e.newValue) setVuMeterStyle(e.newValue as any);
      if (e.key === 'naturalDynamicsEnabled' && e.newValue !== null) setEnabled(e.newValue === 'true');
      if (e.key === 'naturalDynamicsGlobalMultiplier' && e.newValue) setMultiplier(parseFloat(e.newValue));
      if (e.key === 'naturalDynamicsThreshold' && e.newValue) setThreshold(parseFloat(e.newValue));
      if (e.key === 'naturalDynamicsAttack' && e.newValue) setAttack(parseFloat(e.newValue));
      if (e.key === 'naturalDynamicsRelease' && e.newValue) setRelease(parseFloat(e.newValue));
      if (e.key === 'naturalDynamicsCrossovers' && e.newValue) setCrossovers(sanitizeCrossovers(JSON.parse(e.newValue)));
      if (e.key === 'naturalDynamicsIntensities' && e.newValue) setIntensities(JSON.parse(e.newValue).slice(0, 6));
      if (e.key === 'naturalDynamicsActivity' && e.newValue) setActivity(JSON.parse(e.newValue).slice(0, 6));
      if (e.key === 'naturalDynamicsPlacement' && e.newValue) setPlacement(e.newValue === 'post-stereo' ? 'post-stereo' : 'pre-tone');
    };

    window.addEventListener('storage', handleStorage);
    const timer = window.setInterval(() => {
      setActivity(readArray('naturalDynamicsActivity', DEFAULT_INTENSITIES).slice(0, 6));
    }, 80);
    return () => {
      window.removeEventListener('storage', handleStorage);
      window.clearInterval(timer);
    };
  }, []);

  useEffect(() => {
    const savedOpacity = localStorage.getItem('opacity');
    document.documentElement.style.setProperty('--bg-alpha', savedOpacity || '0.95');
    const handleOpacityStorage = (e: StorageEvent) => {
      if (e.key === 'opacity' && e.newValue) {
        document.documentElement.style.setProperty('--bg-alpha', e.newValue);
      }
    };
    window.addEventListener('storage', handleOpacityStorage);
    return () => window.removeEventListener('storage', handleOpacityStorage);
  }, []);


  useEffect(() => {
    const dif = 80;
    let targetWidth = 560 - dif;
    let targetHeight = 560;
    if (tab === 'global') {
      targetHeight = 618;
    } else if (tab === 'crossover') {
      targetHeight = 588;
    }
    window.ipcRenderer.send('resize-natural-dynamics', targetWidth, targetHeight);
  }, [tab]);

  const writeNumber = (key: string, value: number, setter: (value: number) => void) => {
    setter(value);
    localStorage.setItem(key, value.toString());
  };

  const updateCrossover = (index: number, value: number) => {
    const next = sanitizeCrossovers(crossovers.map((current, i) => i === index ? value : current));
    setCrossovers(next);
    localStorage.setItem('naturalDynamicsCrossovers', JSON.stringify(next));
  };

  const updateIntensity = (index: number, value: number) => {
    const next = Array.from({ length: 6 }, (_, i) => Math.max(0, Math.min(100, i === index ? value : intensities[i] ?? 0)));
    setIntensities(next);
    localStorage.setItem('naturalDynamicsIntensities', JSON.stringify(next));
  };

  const resetGlobal = () => {
    setMultiplier(1);
    setThreshold(-16);
    setAttack(20);
    setRelease(180);
    setPlacement('pre-tone');
    localStorage.setItem('naturalDynamicsGlobalMultiplier', '1');
    localStorage.setItem('naturalDynamicsThreshold', '-16');
    localStorage.setItem('naturalDynamicsAttack', '20');
    localStorage.setItem('naturalDynamicsRelease', '180');
    localStorage.setItem('naturalDynamicsPlacement', 'pre-tone');
  };

  const resetCrossover = () => {
    setCrossovers(DEFAULT_CROSSOVERS);
    localStorage.setItem('naturalDynamicsCrossovers', JSON.stringify(DEFAULT_CROSSOVERS));
  };

  const resetIntensity = () => {
    const valoresPorDefecto = [65, 55, 50, 55, 64, 72];
    setIntensities(valoresPorDefecto);
    localStorage.setItem('naturalDynamicsIntensities', JSON.stringify(valoresPorDefecto));
  };

  const sliderRow = (label: string, valueLabel: string, value: number, min: number, max: number, step: number, onChange: (value: number) => void) => (
    <div>
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '6px' }}>
        <span style={{ fontSize: '10px', fontWeight: 800, opacity: 0.55, letterSpacing: '0.08em', textTransform: 'uppercase' }}>{label}</span>
        <span style={{ fontSize: '10px', fontWeight: 700, color: 'var(--accent)' }}>{valueLabel}</span>
      </div>
      <input type="range" min={min} max={max} step={step} value={value} onChange={(e) => onChange(parseFloat(e.target.value))} style={{ width: '100%', accentColor: 'var(--accent)' }} className="settings-slider" />
    </div>
  );

  return (
    <div style={{ background: 'transparent', display: 'flex', alignItems: 'center', justifyContent: 'center', height: '100vh', width: '100vw', padding: '20px', overflow: 'hidden', boxSizing: 'border-box' }}>
      <motion.div initial={{ scale: 0.9, opacity: 0 }} animate={{ scale: 1, opacity: 1 }} className="settings-modal glass" style={{ width: '500px', margin: 0, display: 'block', position: 'relative', zIndex: 100, boxShadow: '0 8px 32px rgba(0,0,0,0.10)', overflow: 'hidden' }}>
        <div className="settings-header" style={{ WebkitAppRegion: 'drag', position: 'relative', zIndex: 50, userSelect: 'none', WebkitUserSelect: 'none' } as any}>
          <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
            <Activity size={14} style={{ color: 'var(--accent)' }} />
            <h2 style={{ fontSize: '13px', fontWeight: 800, letterSpacing: '0.05em' }}>{t('naturalDynamics').toUpperCase()}</h2>
          </div>
          <div style={{ display: 'flex', gap: '8px', WebkitAppRegion: 'no-drag' } as any}>
            <button
              onClick={() => {
                const next = !enabled;
                setEnabled(next);
                localStorage.setItem('naturalDynamicsEnabled', next.toString());
              }}
              className={`secondary-btn ${enabled ? 'active' : ''}`}
              title={t('ndBypass')}
              style={{
                width: '28px',
                height: '28px',
                background: enabled ? 'var(--accent)' : isLight ? 'rgba(31,41,55,0.18)' : 'rgba(255,255,255,0.05)',
                color: enabled ? 'var(--text-on-accent)' : 'var(--text-disabled)',
                opacity: 1
              }}
            >
              <Power size={14} />
            </button>
            <button onClick={() => window.ipcRenderer.send('close-natural-dynamics')} className="control-btn"><X size={16} /></button>
          </div>
        </div>

        <div style={{ display: 'flex', gap: '4px', marginBottom: '12px' }}>
          {[
            { id: 'global', label: t('ndGlobalControls'), icon: Gauge },
            { id: 'crossover', label: t('ndCrossover'), icon: SlidersHorizontal },
            { id: 'intensity', label: t('ndBandIntensity'), icon: Activity }
          ].map((item) => {
            const Icon = item.icon;
            return (
              <button
                key={item.id}
                onClick={() => setTab(item.id as any)}
                className="secondary-btn"
                style={{
                  flex: 1,
                  justifyContent: 'center',
                  gap: '6px',
                  background: tab === item.id ? 'var(--accent)' : 'rgba(255,255,255,0.03)',
                  color: tab === item.id ? 'var(--text-on-accent)' : 'var(--text-main)',
                  fontSize: '9px',
                  fontWeight: 900,
                  padding: '7px',
                  borderRadius: '4px'
                }}
              >
                <Icon size={12} />
                {item.label.toUpperCase()}
              </button>
            );
          })}
        </div>

        <div style={{ display: tab === 'global' ? 'flex' : 'none', flexDirection: 'column', gap: '14px', padding: '14px', background: 'rgba(0,0,0,0.16)', borderRadius: '8px', border: '1px solid rgba(255,255,255,0.05)' }}>
          <div>
            <div style={{ fontSize: '10px', fontWeight: 800, opacity: 0.55, letterSpacing: '0.08em', textTransform: 'uppercase', marginBottom: '6px' }}>{t('ndPlacement')}</div>
            <div style={{ display: 'flex', gap: '4px' }}>
              {[
                { id: 'pre-tone', label: t('ndPlacementPreTone') },
                { id: 'post-stereo', label: t('ndPlacementPostStereo') }
              ].map((option) => (
                <button
                  key={option.id}
                  onClick={() => {
                    const next = option.id as 'pre-tone' | 'post-stereo';
                    setPlacement(next);
                    localStorage.setItem('naturalDynamicsPlacement', next);
                  }}
                  className="secondary-btn"
                  style={{
                    flex: 1,
                    justifyContent: 'center',
                    background: placement === option.id ? 'var(--accent)' : 'rgba(255,255,255,0.03)',
                    color: placement === option.id ? 'var(--text-on-accent)' : 'var(--text-main)',
                    fontSize: '9px',
                    fontWeight: 900,
                    padding: '7px',
                    borderRadius: '4px'
                  }}
                >
                  {option.label.toUpperCase()}
                </button>
              ))}
            </div>
          </div>
          {sliderRow(t('ndGlobalMultiplier'), `${multiplier.toFixed(1)}x`, multiplier, 1, 4, 0.1, (value) => writeNumber('naturalDynamicsGlobalMultiplier', value, setMultiplier))}
          {sliderRow(t('thresholdLabel'), `${threshold.toFixed(1)} dB`, threshold, -60, -12, 0.5, (value) => writeNumber('naturalDynamicsThreshold', value, setThreshold))}
          {sliderRow(t('attackLabel'), `${Math.round(attack)} ms`, attack, 1, 200, 1, (value) => writeNumber('naturalDynamicsAttack', value, setAttack))}
          {sliderRow(t('releaseLabel'), `${Math.round(release)} ms`, release, 20, 1000, 5, (value) => writeNumber('naturalDynamicsRelease', value, setRelease))}
          <div style={{ height: '1px', background: 'rgba(255,255,255,0.05)' }} />
          <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '8px' }}>
            {activity.map((level, index) => (
              <div key={index} style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', padding: '7px 8px', background: 'rgba(255,255,255,0.03)', borderRadius: '6px', border: '1px solid rgba(255,255,255,0.04)' }}>
                <span style={{ fontSize: '9px', fontWeight: 800, opacity: 0.65 }}>{t('ndBand')} {index + 1}</span>
                <ActivityLeds value={level} styleName={vuMeterStyle} />
              </div>
            ))}
          </div>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginTop: '6px' }}>
            <button
              onClick={resetGlobal}
              className="secondary-btn"
              style={{ fontSize: '10px', padding: '4px 12px', borderRadius: '4px', background: 'rgba(255,255,255,0.05)' }}
            >
              {t('reset').toUpperCase()}
            </button>
            <div style={{ fontSize: '9px', opacity: 0.3, fontWeight: 800 }}>{enabled ? t('onLabel') : t('offLabel')}</div>
          </div>
        </div>

        <div style={{ display: tab === 'crossover' ? 'flex' : 'none', flexDirection: 'column', gap: '12px', padding: '14px', background: 'rgba(0,0,0,0.16)', borderRadius: '8px', border: '1px solid rgba(255,255,255,0.05)' }}>
          {crossovers.map((value, index) => sliderRow(`${t('ndCutoff')} ${index + 1}`, formatFrequency(value), value, [30, 80, 300, 1200, 5000][index], [180, 600, 2400, 7000, 16000][index], 1, (next) => updateCrossover(index, next)))}
          <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '6px', marginTop: '2px' }}>
            {bandRanges.map((range: any, index: any) => (
              <div key={index} style={{ padding: '6px 8px', background: 'rgba(255,255,255,0.03)', borderRadius: '4px', fontSize: '9px', color: 'var(--text-dim)', fontWeight: 700 }}>
                {t('ndBand')} {index + 1}: <span style={{ color: 'var(--accent)' }}>{range}</span>
              </div>
            ))}
          </div>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginTop: '6px' }}>
            <button
              onClick={resetCrossover}
              className="secondary-btn"
              style={{ fontSize: '10px', padding: '4px 12px', borderRadius: '4px', background: 'rgba(255,255,255,0.05)' }}
            >
              {t('reset').toUpperCase()}
            </button>
            <div style={{ fontSize: '9px', opacity: 0.3, fontWeight: 800 }}>{enabled ? t('onLabel') : t('offLabel')}</div>
          </div>
        </div>

        <div style={{ display: tab === 'intensity' ? 'flex' : 'none', flexDirection: 'column', gap: '16px', padding: '14px', background: 'rgba(0,0,0,0.16)', borderRadius: '8px', border: '1px solid rgba(255,255,255,0.05)' }}>
          {intensities.map((value, index) => (
            <div key={index} style={{ display: 'flex', flexDirection: 'column', gap: '6px' }}>

              {/* FILA SUPERIOR: Nombre de la banda a la izquierda y Porcentaje a la derecha */}
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                <span style={{ fontSize: '10px', fontWeight: 800, opacity: 0.65, textTransform: 'uppercase', letterSpacing: '0.05em', paddingLeft: '18px' }}>
                  {t('ndBand')} {index + 1}
                </span>

                <span style={{ fontSize: '10px', fontWeight: 700, color: 'var(--accent)' }}>
                  {Math.round(value ?? 0)}%
                </span>
              </div>

              {/* FILA INFERIOR: Barra deslizadora (50%) centrada y LEDs alineados a la derecha */}
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', width: '100%' }}>

                {/* Contenedor invisible para mantener el slider centrado en su sección */}
                <div style={{ display: 'flex', justifyContent: 'center', flex: 1 }}>
                  <input
                    type="range"
                    min="0"
                    max="100"
                    step="1"
                    value={value ?? 0}
                    onChange={(e) => updateIntensity(index, parseFloat(e.target.value))}
                    className="settings-slider"
                    style={{
                      width: '88%',
                      accentColor: 'var(--accent)',
                      margin: 0,
                      display: 'block'
                    }}
                  />
                </div>

                {/* Los LEDs ahora viven aquí abajo, a la derecha de la barra */}
                <div style={{ display: 'flex', alignItems: 'center', minWidth: '87px', justifyContent: 'flex-end' }}>
                  <ActivityLeds value={activity[index] || 0} styleName={vuMeterStyle} />
                </div>

              </div>

            </div>
          ))}

          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginTop: '6px' }}>
            <button
              onClick={resetIntensity}
              className="secondary-btn"
              style={{ fontSize: '10px', padding: '4px 12px', borderRadius: '4px', background: 'rgba(255,255,255,0.05)' }}
            >
              {t('reset').toUpperCase()}
            </button>
            <div style={{ fontSize: '9px', opacity: 0.3, fontWeight: 800 }}>{enabled ? t('onLabel') : t('offLabel')}</div>
          </div>
        </div>
      </motion.div>
    </div>
  );
}
