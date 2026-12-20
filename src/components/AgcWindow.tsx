import React, { useEffect, useState, useRef, useMemo } from 'react';
import { useThemeSync } from '../hooks/useThemeSync';
import { motion } from 'framer-motion';
import { Power, X, RefreshCw, Zap, Sliders } from 'lucide-react';
import { translations } from '../translations';

function readNumber(key: string, fallback: number) {
  const saved = localStorage.getItem(key);
  if (saved === null) return fallback;
  const parsed = parseFloat(saved);
  return Number.isFinite(parsed) ? parsed : fallback;
}

export default function AgcWindow() {
  const { isLight, isLightAccent } = useThemeSync();
  const [language, setLanguage] = useState(() => {
    const saved = localStorage.getItem('language');
    if (saved) return saved;
    const sysLang = window.navigator.language.split('-')[0];
    return translations[sysLang] ? sysLang : 'en';
  });

  const t = (key: keyof typeof translations['en']) => translations[language]?.[key] || translations.en?.[key] || key;



  const [enabled, setEnabled] = useState(() => localStorage.getItem('agcEnabled') === 'true');
  const [preEq, setPreEq] = useState(() => localStorage.getItem('agcPreEq') !== 'false');
  const [threshold, setThreshold] = useState(() => readNumber('agcThreshold', -12.0));
  const [knee, setKnee] = useState(() => readNumber('agcKnee', 40.0));
  const [ratio, setRatio] = useState(() => readNumber('agcRatio', 4.0));
  const [attack, setAttack] = useState(() => readNumber('agcAttack', 0.42));
  const [release, setRelease] = useState(() => readNumber('agcRelease', 1.05));

  useEffect(() => {
    const handleStorage = (e: StorageEvent) => {
      if (e.key === 'language' && e.newValue) setLanguage(e.newValue);
      if (e.key === 'agcEnabled' && e.newValue !== null) setEnabled(e.newValue === 'true');
      if (e.key === 'agcPreEq' && e.newValue !== null) setPreEq(e.newValue !== 'false');
      if (e.key === 'agcThreshold' && e.newValue) setThreshold(parseFloat(e.newValue));
      if (e.key === 'agcKnee' && e.newValue) setKnee(parseFloat(e.newValue));
      if (e.key === 'agcRatio' && e.newValue) setRatio(parseFloat(e.newValue));
      if (e.key === 'agcAttack' && e.newValue) setAttack(parseFloat(e.newValue));
      if (e.key === 'agcRelease' && e.newValue) setRelease(parseFloat(e.newValue));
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
    // Resize Electron window for AGC
    window.ipcRenderer.send('resize-agc', 440, 500);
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
    writeNumber('agcThreshold', -12.0, setThreshold);
    writeNumber('agcKnee', 40.0, setKnee);
    writeNumber('agcRatio', 4.0, setRatio);
    writeNumber('agcAttack', 0.42, setAttack);
    writeNumber('agcRelease', 1.05, setRelease);
    writeBool('agcPreEq', true, setPreEq);
  };

  return (
    <div style={{ background: 'transparent', display: 'flex', alignItems: 'center', justifyContent: 'center', height: '100vh', width: '100vw', padding: '16px', overflow: 'hidden', boxSizing: 'border-box' }}>
      <motion.div initial={{ scale: 0.95, opacity: 0 }} animate={{ scale: 1, opacity: 1 }} className="settings-modal glass" style={{ width: '100%', height: '100%', margin: 0, display: 'flex', flexDirection: 'column', position: 'relative', zIndex: 100, boxShadow: '0 8px 32px rgba(0,0,0,0.15)', overflow: 'hidden' }}>

        {/* Header */}
        <div className="settings-header" style={{ WebkitAppRegion: 'drag', position: 'relative', zIndex: 50, userSelect: 'none', WebkitUserSelect: 'none', display: 'flex', justifyContent: 'space-between', alignItems: 'center' } as any}>
          <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
            <Zap size={14} style={{ color: 'var(--accent)' }} />
            <h2 style={{ fontSize: '12px', fontWeight: 900, letterSpacing: '0.08em' }}>{t('agcTab').toUpperCase()}</h2>
          </div>
          <div style={{ display: 'flex', gap: '8px', WebkitAppRegion: 'no-drag' } as any}>
            <button
              onClick={() => {
                const next = !enabled;
                setEnabled(next);
                localStorage.setItem('agcEnabled', next.toString());
              }}
              className={`secondary-btn ${enabled ? 'active' : ''}`}
              title="Bypass AGC"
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
            <button
              onClick={handleReset}
              className="control-btn"
              title="Reset to Stereo Tool presets"
              style={{ color: 'var(--text-main)', opacity: 0.7 }}
            >
              <RefreshCw size={14} />
            </button>
            <button onClick={() => window.ipcRenderer.send('close-agc')} className="control-btn"><X size={16} /></button>
          </div>
        </div>

        {/* Content Body */}
        <div style={{ display: 'flex', flexDirection: 'column', gap: '14px', padding: '14px', background: 'rgba(0,0,0,0.16)', borderRadius: '8px', border: '1px solid rgba(255,255,255,0.05)', flex: 1, overflowY: 'auto' }}>

          {/* Routing Control */}
          <div style={{ display: 'flex', flexDirection: 'column', gap: '6px' }}>
            <span style={{ fontSize: '10px', fontWeight: 800, opacity: 0.55, letterSpacing: '0.08em', textTransform: 'uppercase' }}>{t('agcRouting')}</span>
            <div style={{ display: 'flex', background: 'rgba(0,0,0,0.2)', padding: '3px', borderRadius: '6px', border: '1px solid rgba(255,255,255,0.04)' }}>
              <button
                onClick={() => writeBool('agcPreEq', true, setPreEq)}
                style={{
                  flex: 1,
                  padding: '6px 8px',
                  fontSize: '9px',
                  fontWeight: 800,
                  borderRadius: '4px',
                  border: 'none',
                  cursor: 'pointer',
                  background: preEq ? 'var(--accent)' : 'transparent',
                  color: preEq ? 'var(--text-on-accent)' : 'var(--text-main)',
                  transition: 'all 0.2s',
                  textTransform: 'uppercase'
                }}
              >
                {t('agcPreEq')}
              </button>
              <button
                onClick={() => writeBool('agcPreEq', false, setPreEq)}
                style={{
                  flex: 1,
                  padding: '6px 8px',
                  fontSize: '9px',
                  fontWeight: 800,
                  borderRadius: '4px',
                  border: 'none',
                  cursor: 'pointer',
                  background: !preEq ? 'var(--accent)' : 'transparent',
                  color: !preEq ? 'var(--text-on-accent)' : 'var(--text-main)',
                  transition: 'all 0.2s',
                  textTransform: 'uppercase'
                }}
              >
                {t('agcPostEq')}
              </button>
            </div>
          </div>

          <div style={{ height: '1px', background: 'rgba(255,255,255,0.05)', margin: '4px 0' }} />

          {/* Threshold */}
          <div>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '6px' }}>
              <span style={{ fontSize: '10px', fontWeight: 800, opacity: 0.55, letterSpacing: '0.08em', textTransform: 'uppercase' }}>{t('agcThreshold')}</span>
              <span style={{ fontSize: '10px', fontWeight: 700, color: 'var(--accent)' }}>{threshold.toFixed(1)} dB</span>
            </div>
            <input
              type="range"
              min="-36"
              max="0"
              step="0.5"
              value={threshold}
              onContextMenu={(e) => { e.preventDefault(); writeNumber('agcThreshold', -12.0, setThreshold); }}
              onChange={(e) => writeNumber('agcThreshold', parseFloat(e.target.value), setThreshold)}
              style={{ width: '100%', accentColor: 'var(--accent)' }} className="settings-slider"
            />
          </div>

          {/* Knee */}
          <div>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '6px' }}>
              <span style={{ fontSize: '10px', fontWeight: 800, opacity: 0.55, letterSpacing: '0.08em', textTransform: 'uppercase' }}>{t('agcKnee')}</span>
              <span style={{ fontSize: '10px', fontWeight: 700, color: 'var(--accent)' }}>{knee.toFixed(1)} dB</span>
            </div>
            <input
              type="range"
              min="0"
              max="40"
              step="1"
              value={knee}
              onContextMenu={(e) => { e.preventDefault(); writeNumber('agcKnee', 40.0, setKnee); }}
              onChange={(e) => writeNumber('agcKnee', parseFloat(e.target.value), setKnee)}
              style={{ width: '100%', accentColor: 'var(--accent)' }} className="settings-slider"
            />
          </div>

          {/* Ratio */}
          <div>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '6px' }}>
              <span style={{ fontSize: '10px', fontWeight: 800, opacity: 0.55, letterSpacing: '0.08em', textTransform: 'uppercase' }}>{t('agcRatio')}</span>
              <span style={{ fontSize: '10px', fontWeight: 700, color: 'var(--accent)' }}>{ratio.toFixed(1)}:1</span>
            </div>
            <input
              type="range"
              min="1"
              max="12"
              step="0.1"
              value={ratio}
              onContextMenu={(e) => { e.preventDefault(); writeNumber('agcRatio', 4.0, setRatio); }}
              onChange={(e) => writeNumber('agcRatio', parseFloat(e.target.value), setRatio)}
              style={{ width: '100%', accentColor: 'var(--accent)' }} className="settings-slider"
            />
          </div>

          {/* Attack */}
          <div>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '6px' }}>
              <span style={{ fontSize: '10px', fontWeight: 800, opacity: 0.55, letterSpacing: '0.08em', textTransform: 'uppercase' }}>{t('agcAttack')}</span>
              <span style={{ fontSize: '10px', fontWeight: 700, color: 'var(--accent)' }}>{(attack * 1000).toFixed(0)} ms</span>
            </div>
            <input
              type="range"
              min="0.01"
              max="2.0"
              step="0.01"
              value={attack}
              onContextMenu={(e) => { e.preventDefault(); writeNumber('agcAttack', 0.42, setAttack); }}
              onChange={(e) => writeNumber('agcAttack', parseFloat(e.target.value), setAttack)}
              style={{ width: '100%', accentColor: 'var(--accent)' }} className="settings-slider"
            />
          </div>

          {/* Release */}
          <div>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '6px' }}>
              <span style={{ fontSize: '10px', fontWeight: 800, opacity: 0.55, letterSpacing: '0.08em', textTransform: 'uppercase' }}>{t('agcRelease')}</span>
              <span style={{ fontSize: '10px', fontWeight: 700, color: 'var(--accent)' }}>{(release * 1000).toFixed(0)} ms</span>
            </div>
            <input
              type="range"
              min="0.1"
              max="3.0"
              step="0.05"
              value={release}
              onContextMenu={(e) => { e.preventDefault(); writeNumber('agcRelease', 1.05, setRelease); }}
              onChange={(e) => writeNumber('agcRelease', parseFloat(e.target.value), setRelease)}
              style={{ width: '100%', accentColor: 'var(--accent)' }} className="settings-slider"
            />
          </div>

        </div>

      </motion.div>
    </div>
  );
}
