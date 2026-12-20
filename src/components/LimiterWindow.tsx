import React, { useEffect, useState, useRef, useMemo } from 'react';
import { useThemeSync } from '../hooks/useThemeSync';
import { motion } from 'framer-motion';
import { Power, X, RefreshCw, Zap, ShieldAlert } from 'lucide-react';
import { translations } from '../translations';

function readNumber(key: string, fallback: number) {
  const saved = localStorage.getItem(key);
  if (saved === null) return fallback;
  const parsed = parseFloat(saved);
  return Number.isFinite(parsed) ? parsed : fallback;
}

export default function LimiterWindow() {
  const { isLight, isLightAccent } = useThemeSync();
  const [language, setLanguage] = useState(() => {
    const saved = localStorage.getItem('language');
    if (saved) return saved;
    const sysLang = window.navigator.language.split('-')[0];
    return translations[sysLang] ? sysLang : 'en';
  });

  const t = (key: keyof typeof translations['en']) => translations[language]?.[key] || translations.en?.[key] || key;


  const [masterLedState, setMasterLedState] = useState<'off' | 'green' | 'orange' | 'red'>('off');
  const [enabled, setEnabled] = useState(() => localStorage.getItem('masterLimiterEnabled') !== 'false');
  const [threshold, setThreshold] = useState(() => readNumber('masterLimiterThreshold', -6));
  const [ratio, setRatio] = useState(() => readNumber('masterLimiterRatio', 10));
  const [attack, setAttack] = useState(() => readNumber('masterLimiterAttack', 0.002));
  const [maximizer, setMaximizer] = useState(() => localStorage.getItem('masterMaximizer') === 'true');

  useEffect(() => {
    const handleStorage = (e: StorageEvent) => {
      if (e.key === 'language' && e.newValue) setLanguage(e.newValue);
      if (e.key === 'masterLimiterEnabled' && e.newValue !== null) setEnabled(e.newValue !== 'false');
      if (e.key === 'masterLimiterThreshold' && e.newValue) setThreshold(parseFloat(e.newValue));
      if (e.key === 'masterLimiterRatio' && e.newValue) setRatio(parseFloat(e.newValue));
      if (e.key === 'masterLimiterAttack' && e.newValue) setAttack(parseFloat(e.newValue));
      if (e.key === 'masterMaximizer' && e.newValue !== null) setMaximizer(e.newValue === 'true');
    };

    window.addEventListener('storage', handleStorage);
    return () => {
      window.removeEventListener('storage', handleStorage);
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
    window.ipcRenderer.send('resize-limiter', 420, 380);
  }, []);

  const writeNumber = (key: string, value: number, setter: (value: number) => void) => {
    setter(value);
    localStorage.setItem(key, value.toString());
  };

  const writeBool = (key: string, value: boolean, setter: (value: boolean) => void) => {
    setter(value);
    localStorage.setItem(key, value.toString());
  };

  const handleReset = () => {
    writeNumber('masterLimiterThreshold', -6, setThreshold);
    writeNumber('masterLimiterRatio', 10, setRatio);
    writeNumber('masterLimiterAttack', 0.002, setAttack);
    writeBool('masterMaximizer', false, setMaximizer);
  };

  useEffect(() => {
    // Leer estado inicial desde localStorage
    const saved = localStorage.getItem('peakLedState') as 'off' | 'green' | 'orange' | 'red' | null;
    if (saved) setMasterLedState(saved);

    // Escuchar cambios en localStorage ( App.tsx escribe peakLedState )
    const handleStorage = (e: StorageEvent) => {
      if (e.key === 'peakLedState' && e.newValue) {
        setMasterLedState(e.newValue as 'off' | 'green' | 'orange' | 'red');
      }
    };
    window.addEventListener('storage', handleStorage);
    return () => window.removeEventListener('storage', handleStorage);
  }, []);

  return (
    <div style={{ background: 'transparent', display: 'flex', alignItems: 'center', justifyContent: 'center', height: '100vh', width: '100vw', padding: '16px', overflow: 'hidden', boxSizing: 'border-box' }}>
      <motion.div initial={{ scale: 0.95, opacity: 0 }} animate={{ scale: 1, opacity: 1 }} className="settings-modal glass" style={{ width: '100%', height: '100%', margin: 0, display: 'flex', flexDirection: 'column', position: 'relative', zIndex: 100, boxShadow: '0 8px 32px rgba(0,0,0,0.15)', overflow: 'hidden' }}>

        {/* Header */}
        <div className="settings-header" style={{ WebkitAppRegion: 'drag', position: 'relative', zIndex: 50, userSelect: 'none', WebkitUserSelect: 'none', display: 'flex', justifyContent: 'space-between', alignItems: 'center' } as any}>
          <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
            <ShieldAlert size={14} style={{ color: 'var(--accent)' }} />
            <h2 style={{ fontSize: '12px', fontWeight: 900, letterSpacing: '0.08em' }}>{t('limiterTab').toUpperCase()}</h2>
          </div>
          <div style={{ display: 'flex', gap: '8px', WebkitAppRegion: 'no-drag' } as any}>
            <button
              onClick={() => {
                const next = !enabled;
                setEnabled(next);
                localStorage.setItem('masterLimiterEnabled', next.toString());
              }}
              className={`secondary-btn ${enabled ? 'active' : ''}`}
              title="Bypass Limiter"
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
            <button onClick={() => window.ipcRenderer.send('close-limiter')} className="control-btn"><X size={16} /></button>
          </div>
        </div>

        {/* Content Body */}
        <div style={{ display: 'flex', flexDirection: 'column', gap: '14px', padding: '14px', background: 'rgba(0,0,0,0.16)', borderRadius: '8px', border: '1px solid rgba(255,255,255,0.05)', flex: 1, overflowY: 'auto' }}>

          <div>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '6px' }}>
              <span style={{ fontSize: '10px', fontWeight: 800, opacity: 0.55, letterSpacing: '0.08em', textTransform: 'uppercase' }}>{t('thresholdLabel')}</span>
              <span style={{ fontSize: '10px', fontWeight: 700, color: 'var(--accent)' }}>{threshold.toFixed(1)} dB</span>
            </div>
            <input
              type="range"
              min="-12"
              max="0"
              step="0.1"
              value={threshold}
              onContextMenu={(e) => { e.preventDefault(); writeNumber('masterLimiterThreshold', -6, setThreshold); }}
              onChange={(e) => writeNumber('masterLimiterThreshold', parseFloat(e.target.value), setThreshold)}
              style={{ width: '100%', accentColor: 'var(--accent)' }} className="settings-slider"
            />
          </div>

          <div>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '6px' }}>
              <span style={{ fontSize: '10px', fontWeight: 800, opacity: 0.55, letterSpacing: '0.08em', textTransform: 'uppercase' }}>{t('ratioLabel')}</span>
              <span style={{ fontSize: '10px', fontWeight: 700, color: 'var(--accent)' }}>{ratio.toFixed(1)}:1</span>
            </div>
            <input
              type="range"
              min="1"
              max="20"
              step="0.1"
              value={ratio}
              onContextMenu={(e) => { e.preventDefault(); writeNumber('masterLimiterRatio', 10, setRatio); }}
              onChange={(e) => writeNumber('masterLimiterRatio', parseFloat(e.target.value), setRatio)}
              style={{ width: '100%', accentColor: 'var(--accent)' }} className="settings-slider"
            />
          </div>

          <div>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '6px' }}>
              <span style={{ fontSize: '10px', fontWeight: 800, opacity: 0.55, letterSpacing: '0.08em', textTransform: 'uppercase' }}>{t('attackLabel')}</span>
              <span style={{ fontSize: '10px', fontWeight: 700, color: 'var(--accent)' }}>{attack.toFixed(3)} s</span>
            </div>
            <input
              type="range"
              min="0.001"
              max="0.1"
              step="0.001"
              value={attack}
              onContextMenu={(e) => { e.preventDefault(); writeNumber('masterLimiterAttack', 0.002, setAttack); }}
              onChange={(e) => writeNumber('masterLimiterAttack', parseFloat(e.target.value), setAttack)}
              style={{ width: '100%', accentColor: 'var(--accent)' }} className="settings-slider"
            />
          </div>

          {/* Contenedor del PEAK LED blindado con SVG Nativo */}
          <div style={{ display: 'flex', alignItems: 'center', gap: '8px', marginLeft: 'auto', marginRight: '8px' }}>
            <span style={{ fontSize: '9px', fontWeight: 800, opacity: 0.55, letterSpacing: '0.08em', textTransform: 'uppercase' }}>
              {t('peakLabel')}
            </span>

            <svg
              width="14"
              height="14"
              viewBox="0 0 14 14"
              style={{
                overflow: 'visible',
                // El aura exterior (boxShadow) la mantenemos en el contenedor del SVG
                boxShadow: masterLedState !== 'off' ? `0 0 12px ${masterLedState === 'red' ? '#ef4444' :
                  masterLedState === 'orange' ? '#f59e0b' : '#10b981'
                  }` : 'none',
                borderRadius: '50%',
                transition: 'all 0.1s ease'
              }}
            >
              <circle
                cx="7"
                cy="7"
                r="7"
                // 🚀 Usamos el atributo 'fill' nativo de vectores. Esto es inmune al CSS general.
                fill={
                  masterLedState === 'red' ? '#ef4444' :
                    masterLedState === 'orange' ? '#f59e0b' :
                      masterLedState === 'green' ? '#10b981' : 'rgba(255,255,255,0.1)'
                }
                style={{ transition: 'fill 0.1s ease' }}
              />
            </svg>
          </div>

          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginTop: '4px' }}>
            <button
              onClick={() => writeBool('masterMaximizer', !maximizer, setMaximizer)}
              className={`secondary-btn ${maximizer ? 'active' : ''}`}
              style={{
                justifyContent: 'space-between',
                fontSize: '10px',
                fontWeight: 900,
                padding: '8px 10px',
                borderRadius: '6px',
                background: maximizer ? 'var(--accent)' : 'rgba(255,255,255,0.06)',
                color: maximizer ? 'var(--text-on-accent)' : 'var(--text-main)',
                minWidth: '120px',
                gap: '6px'
              }}
            >
              <span>{t('maximizerLabel').toUpperCase()}</span>
              <span>{maximizer ? t('onLabel') : t('offLabel')}</span>
            </button>
            <button
              onClick={handleReset}
              className="secondary-btn"
              style={{
                fontSize: '9px',
                padding: '5px 12px',
                borderRadius: '4px',
                background: 'rgba(255,255,255,0.05)',
                display: 'flex',
                alignItems: 'center',
                gap: '6px'
              }}
            >
              <RefreshCw size={10} />
              {t('reset').toUpperCase()}
            </button>
          </div>



        </div>

      </motion.div>
    </div>
  );
}