import React, { useEffect, useState, useRef, useMemo } from 'react';
import { useThemeSync } from '../hooks/useThemeSync';
import { motion } from 'framer-motion';
import { Power, X, RefreshCw, Zap } from 'lucide-react';
import { translations } from '../translations';

function readNumber(key: string, fallback: number) {
  const saved = localStorage.getItem(key);
  if (saved === null) return fallback;
  const parsed = parseFloat(saved);
  return Number.isFinite(parsed) ? parsed : fallback;
}

function formatFrequency(value: number) {
  return value >= 1000 ? `${(value / 1000).toFixed(value >= 10000 ? 0 : 1)} kHz` : `${Math.round(value)} Hz`;
}

export default function HighsExciterWindow() {
  const { isLight, isLightAccent } = useThemeSync();
  const [language, setLanguage] = useState(() => {
    const saved = localStorage.getItem('language');
    if (saved) return saved;
    const sysLang = window.navigator.language.split('-')[0];
    return translations[sysLang] ? sysLang : 'en';
  });

  const t = (key: keyof typeof translations['en']) => translations[language]?.[key] || translations.en?.[key] || key;



  // States mirroring Player/App states
  const [enabled, setEnabled] = useState(() => localStorage.getItem('highsExciterEnabled') === 'true');
  const [strength, setStrength] = useState(() => readNumber('highsExciterStrength', -18.5));
  const [noEffectBelow, setNoEffectBelow] = useState(() => readNumber('highsExciterNoEffectBelow', 6934));  // Default estilo Stereo Tool
  const [fullEffectAbove, setFullEffectAbove] = useState(() => readNumber('highsExciterFullEffectAbove', 16300));  // Default estilo Stereo Tool
  const [lpfCutoff, setLpfCutoff] = useState(() => readNumber('highsExciterLpf', 22100));
  const [swapChannels, setSwapChannels] = useState(() => localStorage.getItem('highsExciterSwapChannels') === 'true');
  const [invertPhase, setInvertPhase] = useState(() => localStorage.getItem('highsExciterInvertPhase') === 'true');

  useEffect(() => {
    const handleStorage = (e: StorageEvent) => {
      if (e.key === 'language' && e.newValue) setLanguage(e.newValue);
      if (e.key === 'highsExciterEnabled' && e.newValue !== null) setEnabled(e.newValue === 'true');
      if (e.key === 'highsExciterStrength' && e.newValue) setStrength(parseFloat(e.newValue));
      if (e.key === 'highsExciterNoEffectBelow' && e.newValue) setNoEffectBelow(parseFloat(e.newValue));
      if (e.key === 'highsExciterFullEffectAbove' && e.newValue) setFullEffectAbove(parseFloat(e.newValue));
      if (e.key === 'highsExciterLpf' && e.newValue) setLpfCutoff(parseFloat(e.newValue));
      if (e.key === 'highsExciterSwapChannels' && e.newValue !== null) setSwapChannels(e.newValue === 'true');
      if (e.key === 'highsExciterInvertPhase' && e.newValue !== null) setInvertPhase(e.newValue === 'true');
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
    window.ipcRenderer.send('resize-highs-exciter', 420, 440);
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
    writeNumber('highsExciterStrength', -18.5, setStrength);
    writeNumber('highsExciterNoEffectBelow', 6934, setNoEffectBelow);
    writeNumber('highsExciterFullEffectAbove', 16300, setFullEffectAbove);
    writeNumber('highsExciterLpf', 22100, setLpfCutoff);
    writeBool('highsExciterSwapChannels', false, setSwapChannels);
    writeBool('highsExciterInvertPhase', false, setInvertPhase);
  };

  return (
    <div style={{ background: 'transparent', display: 'flex', alignItems: 'center', justifyContent: 'center', height: '100vh', width: '100vw', padding: '16px', overflow: 'hidden', boxSizing: 'border-box' }}>
      <motion.div initial={{ scale: 0.95, opacity: 0 }} animate={{ scale: 1, opacity: 1 }} className="settings-modal glass" style={{ width: '100%', height: '100%', margin: 0, display: 'flex', flexDirection: 'column', position: 'relative', zIndex: 100, boxShadow: '0 8px 32px rgba(0,0,0,0.15)', overflow: 'hidden' }}>

        {/* Header (Drag area) */}
        <div className="settings-header" style={{ WebkitAppRegion: 'drag', position: 'relative', zIndex: 50, userSelect: 'none', WebkitUserSelect: 'none', display: 'flex', justifyContent: 'space-between', alignItems: 'center' } as any}>
          <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
            <Zap size={14} style={{ color: 'var(--accent)' }} />
            <h2 style={{ fontSize: '12px', fontWeight: 900, letterSpacing: '0.08em' }}>{t('highsExciter').toUpperCase()}</h2>
          </div>
          <div style={{ display: 'flex', gap: '8px', WebkitAppRegion: 'no-drag' } as any}>
            <button
              onClick={() => {
                const next = !enabled;
                setEnabled(next);
                localStorage.setItem('highsExciterEnabled', next.toString());
              }}
              className={`secondary-btn ${enabled ? 'active' : ''}`}
              title={t('heBypass')}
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
            <button onClick={() => window.ipcRenderer.send('close-highs-exciter')} className="control-btn"><X size={16} /></button>
          </div>
        </div>

        {/* Content Body */}
        <div style={{ display: 'flex', flexDirection: 'column', gap: '14px', padding: '14px', background: 'rgba(0,0,0,0.16)', borderRadius: '8px', border: '1px solid rgba(255,255,255,0.05)', flex: 1, overflowY: 'auto' }}>

          {/* Effect Strength Slider */}
          <div>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '6px' }}>
              <span style={{ fontSize: '10px', fontWeight: 800, opacity: 0.55, letterSpacing: '0.08em', textTransform: 'uppercase' }}>{t('heStrength')}</span>
              <span style={{ fontSize: '10px', fontWeight: 700, color: 'var(--accent)' }}>
                {strength <= -96.0 ? '-∞ dB' : `${strength > 0 ? '+' : ''}${strength.toFixed(1)} dB`}
              </span>
            </div>
            <input
              type="range"
              min="-96.0"
              max="4.0" // Ajustado al rango musical protegido
              step="0.1" // Mayor resolución de ajuste fino
              value={strength}
              onContextMenu={(e) => { e.preventDefault(); writeNumber('highsExciterStrength', -18.5, setStrength); }}
              onChange={(e) => writeNumber('highsExciterStrength', parseFloat(e.target.value), setStrength)}
              style={{ width: '100%', accentColor: 'var(--accent)' }} className="settings-slider"
            />
          </div>

          {/* No Effect Below Slider */}
          <div>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '6px' }}>
              <span style={{ fontSize: '10px', fontWeight: 800, opacity: 0.55, letterSpacing: '0.08em', textTransform: 'uppercase' }}>{t('heFreqBelow')}</span>
              <span style={{ fontSize: '10px', fontWeight: 700, color: 'var(--accent)' }}>{formatFrequency(noEffectBelow)}</span>
            </div>
            <input
              type="range"
              min="2000"
              max="20000"
              step="100"
              value={noEffectBelow}
              onContextMenu={(e) => { e.preventDefault(); writeNumber('highsExciterNoEffectBelow', 6934, setNoEffectBelow); }}
              onChange={(e) => writeNumber('highsExciterNoEffectBelow', parseFloat(e.target.value), setNoEffectBelow)} // Removido bloqueo cruzado artificial
              style={{ width: '100%', accentColor: 'var(--accent)' }} className="settings-slider"
            />
          </div>

          {/* Full Effect Above Slider */}
          <div>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '6px' }}>
              <span style={{ fontSize: '10px', fontWeight: 800, opacity: 0.55, letterSpacing: '0.08em', textTransform: 'uppercase' }}>{t('heFreqAbove')}</span>
              <span style={{ fontSize: '10px', fontWeight: 700, color: 'var(--accent)' }}>{formatFrequency(fullEffectAbove)}</span>
            </div>
            <input
              type="range"
              min="2000"
              max="20000"
              step="100"
              value={fullEffectAbove}
              onContextMenu={(e) => { e.preventDefault(); writeNumber('highsExciterFullEffectAbove', 16300, setFullEffectAbove); }}
              onChange={(e) => writeNumber('highsExciterFullEffectAbove', parseFloat(e.target.value), setFullEffectAbove)} // Removido bloqueo cruzado artificial
              style={{ width: '100%', accentColor: 'var(--accent)' }} className="settings-slider"
            />
          </div>

          {/* LPF Slider */}
          <div>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '6px' }}>
              <span style={{ fontSize: '10px', fontWeight: 800, opacity: 0.55, letterSpacing: '0.08em', textTransform: 'uppercase' }}>{t('heLpf')}</span>
              <span style={{ fontSize: '10px', fontWeight: 700, color: 'var(--accent)' }}>{lpfCutoff > 22000 ? t('offLabel') : formatFrequency(lpfCutoff)}</span>
            </div>
            <input
              type="range"
              min="12000"
              max="22100"
              step="100"
              value={lpfCutoff}
              onContextMenu={(e) => { e.preventDefault(); writeNumber('highsExciterLpf', 22100, setLpfCutoff); }}
              onChange={(e) => writeNumber('highsExciterLpf', parseFloat(e.target.value), setLpfCutoff)}
              style={{ width: '100%', accentColor: 'var(--accent)' }} className="settings-slider"
            />
          </div>

          {/* Channel Swapping and Phase Inversion toggles */}
          <div style={{ display: 'flex', gap: '8px', width: '100%', marginTop: '4px' }}>
            <button
              onClick={() => writeBool('highsExciterSwapChannels', !swapChannels, setSwapChannels)}
              className={`secondary-btn ${swapChannels ? 'active' : ''}`}
              style={{
                flex: 1,
                justifyContent: 'space-between',
                fontSize: '9px',
                fontWeight: 900,
                padding: '8px 10px',
                borderRadius: '6px',
                background: swapChannels ? 'var(--accent)' : 'rgba(255,255,255,0.06)',
                color: swapChannels ? 'var(--text-on-accent)' : 'var(--text-main)'
              }}
            >
              <span>{t('heSwapChannels').toUpperCase()}</span>
              <span>{swapChannels ? t('onLabel') : t('offLabel')}</span>
            </button>

            <button
              onClick={() => writeBool('highsExciterInvertPhase', !invertPhase, setInvertPhase)}
              className={`secondary-btn ${invertPhase ? 'active' : ''}`}
              style={{
                flex: 1,
                justifyContent: 'space-between',
                fontSize: '9px',
                fontWeight: 900,
                padding: '8px 10px',
                borderRadius: '6px',
                background: invertPhase ? 'var(--accent)' : 'rgba(255,255,255,0.06)',
                color: invertPhase ? 'var(--text-on-accent)' : 'var(--text-main)'
              }}
            >
              <span>{t('heInvertPhase').toUpperCase()}</span>
              <span>{invertPhase ? t('onLabel') : t('offLabel')}</span>
            </button>
          </div>

          {/* Reset / Restore default button */}
          <div style={{ display: 'flex', justifyContent: 'flex-end', marginTop: '6px' }}>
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