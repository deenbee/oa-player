import React, { useEffect, useState, useRef, useMemo } from 'react';
import { useThemeSync } from '../hooks/useThemeSync';
import { motion } from 'framer-motion';
import { Power, RefreshCw, SlidersHorizontal, X } from 'lucide-react';
import { translations } from '../translations';

function readNumber(key: string, fallback: number) {
  const saved = localStorage.getItem(key);
  if (saved === null) return fallback;
  const parsed = parseFloat(saved);
  return Number.isFinite(parsed) ? parsed : fallback;
}

type AdvancedBassPlacement = 'pre-texture' | 'post-texture';

export default function AdvancedBassWindow() {
  const { isLight, isLightAccent } = useThemeSync();
  const [language, setLanguage] = useState(() => {
    const saved = localStorage.getItem('language');
    if (saved) return saved;
    const sysLang = window.navigator.language.split('-')[0];
    return translations[sysLang] ? sysLang : 'en';
  });

  const t = (key: keyof typeof translations['en']) => translations[language]?.[key] || translations.en?.[key] || key;



  const [enabled, setEnabled] = useState(() => localStorage.getItem('advancedBassEnabled') !== 'false');
  const [bassBoost, setBassBoost] = useState(() => readNumber('bassBoost', 0));
  const [hpfCleaner, setHpfCleaner] = useState(() => readNumber('hpfCleaner', 0));
  const [bassEq60, setBassEq60] = useState(() => readNumber('bassEq60', 0));
  const [bassEq100, setBassEq100] = useState(() => readNumber('bassEq100', 0));
  const [bassEq300, setBassEq300] = useState(() => readNumber('bassEq300', 0));
  const [trueBass1Hz, setTrueBass1Hz] = useState(() => readNumber('trueBass1Hz', 55));
  const [trueBass1Strength, setTrueBass1Strength] = useState(() => readNumber('trueBass1Strength', 0));
  const [trueBass2Hz, setTrueBass2Hz] = useState(() => readNumber('trueBass2Hz', 95));
  const [trueBass2Strength, setTrueBass2Strength] = useState(() => readNumber('trueBass2Strength', 0));
  const [placement, setPlacement] = useState<AdvancedBassPlacement>(() => {
    return localStorage.getItem('advancedBassPlacement') === 'pre-texture' ? 'pre-texture' : 'post-texture';
  });

  useEffect(() => {
    const handleStorage = (e: StorageEvent) => {
      if (e.key === 'language' && e.newValue) setLanguage(e.newValue);
      if (e.key === 'advancedBassEnabled' && e.newValue !== null) setEnabled(e.newValue !== 'false');
      if (e.key === 'bassBoost' && e.newValue !== null) setBassBoost(parseFloat(e.newValue));
      if (e.key === 'hpfCleaner' && e.newValue !== null) setHpfCleaner(parseFloat(e.newValue));
      if (e.key === 'bassEq60' && e.newValue !== null) setBassEq60(parseFloat(e.newValue));
      if (e.key === 'bassEq100' && e.newValue !== null) setBassEq100(parseFloat(e.newValue));
      if (e.key === 'bassEq300' && e.newValue !== null) setBassEq300(parseFloat(e.newValue));
      if (e.key === 'trueBass1Hz' && e.newValue !== null) setTrueBass1Hz(parseFloat(e.newValue));
      if (e.key === 'trueBass1Strength' && e.newValue !== null) setTrueBass1Strength(parseFloat(e.newValue));
      if (e.key === 'trueBass2Hz' && e.newValue !== null) setTrueBass2Hz(parseFloat(e.newValue));
      if (e.key === 'trueBass2Strength' && e.newValue !== null) setTrueBass2Strength(parseFloat(e.newValue));
      if (e.key === 'advancedBassPlacement' && e.newValue) setPlacement(e.newValue === 'pre-texture' ? 'pre-texture' : 'post-texture');
    };

    window.addEventListener('storage', handleStorage);
    return () => window.removeEventListener('storage', handleStorage);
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
    window.ipcRenderer.send('resize-advanced-bass', 720, 490);
  }, []);

  const writeNumber = (key: string, value: number, setter: (value: number) => void) => {
    setter(value);
    localStorage.setItem(key, value.toString());
  };

  const toggleEnabled = () => {
    const next = !enabled;
    setEnabled(next);
    localStorage.setItem('advancedBassEnabled', next.toString());
  };

  const handleReset = () => {
    writeNumber('bassBoost', 0, setBassBoost);
    writeNumber('hpfCleaner', 0, setHpfCleaner);
    writeNumber('bassEq60', 0, setBassEq60);
    writeNumber('bassEq100', 0, setBassEq100);
    writeNumber('bassEq300', 0, setBassEq300);
    writeNumber('trueBass1Hz', 55, setTrueBass1Hz);
    writeNumber('trueBass1Strength', 0, setTrueBass1Strength);
    writeNumber('trueBass2Hz', 95, setTrueBass2Hz);
    writeNumber('trueBass2Strength', 0, setTrueBass2Strength);
    setEnabled(false);
    localStorage.setItem('advancedBassEnabled', 'false');
    setPlacement('post-texture');
    localStorage.setItem('advancedBassPlacement', 'post-texture');
  };

  const slider = (
    label: string,
    value: number,
    displayValue: string,
    min: number,
    max: number,
    step: number,
    storageKey: string,
    setter: (value: number) => void,
    resetValue: number
  ) => (
    <div>
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '6px' }}>
        <span style={{ fontSize: '10px', fontWeight: 800, opacity: 0.55, letterSpacing: '0.08em', textTransform: 'uppercase' }}>{label}</span>
        <span style={{ fontSize: '10px', fontWeight: 700, color: 'var(--accent)' }}>{displayValue}</span>
      </div>
      <input
        type="range"
        min={min}
        max={max}
        step={step}
        value={value}
        onContextMenu={(e) => {
          e.preventDefault();
          writeNumber(storageKey, resetValue, setter);
        }}
        onChange={(e) => writeNumber(storageKey, parseFloat(e.target.value), setter)}
        style={{ width: '100%', accentColor: 'var(--accent)' }} className="settings-slider"
      />
    </div>
  );

  return (
    <div style={{ background: 'transparent', display: 'flex', alignItems: 'center', justifyContent: 'center', height: '100vh', width: '100vw', padding: '16px', overflow: 'hidden', boxSizing: 'border-box' }}>
      <motion.div initial={{ scale: 0.95, opacity: 0 }} animate={{ scale: 1, opacity: 1 }} className="settings-modal glass" style={{ width: '100%', height: '100%', margin: 0, display: 'flex', flexDirection: 'column', position: 'relative', zIndex: 100, boxShadow: '0 8px 32px rgba(0,0,0,0.15)', overflow: 'hidden' }}>
        <div className="settings-header" style={{ WebkitAppRegion: 'drag', position: 'relative', zIndex: 50, userSelect: 'none', WebkitUserSelect: 'none', display: 'flex', justifyContent: 'space-between', alignItems: 'center' } as any}>
          <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
            <SlidersHorizontal size={14} style={{ color: 'var(--accent)' }} />
            <h2 style={{ fontSize: '12px', fontWeight: 900, letterSpacing: '0.08em' }}>{t('advancedBass').toUpperCase()}</h2>
          </div>
          <div style={{ display: 'flex', gap: '8px', WebkitAppRegion: 'no-drag' } as any}>
            <button
              onClick={toggleEnabled}
              className={`secondary-btn ${enabled ? 'active' : ''}`}
              title="Enable / Bypass"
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
            <button onClick={() => window.ipcRenderer.send('close-advanced-bass')} className="control-btn"><X size={16} /></button>
          </div>
        </div>

        <div style={{ display: 'flex', gap: '20px', padding: '14px', background: 'rgba(0,0,0,0.16)', borderRadius: '8px', border: '1px solid rgba(255,255,255,0.05)', flex: 1, overflow: 'hidden' }}>
          {/* Left Column - Standard controls and EQ */}
          <div style={{ flex: 1, display: 'flex', flexDirection: 'column', gap: '12px', overflowY: 'auto', paddingRight: '4px' }}>


            {slider(t('bassBoost'), bassBoost, `+${bassBoost.toFixed(1)} dB`, 0, 12, 0.1, 'bassBoost', setBassBoost, 0)}

            <div style={{ height: '1px', background: 'rgba(255,255,255,0.06)' }} />

            {slider(t('hpfCleaner'), hpfCleaner, hpfCleaner === 0 ? t('offLabel').toUpperCase() : `${hpfCleaner} Hz`, 0, 60, 1, 'hpfCleaner', setHpfCleaner, 0)}

            <div style={{ height: '1px', background: 'rgba(255,255,255,0.06)' }} />

            {slider(`${t('bassEq')} 60 Hz`, bassEq60, `${bassEq60 > 0 ? '+' : ''}${bassEq60.toFixed(1)} dB`, -12, 12, 0.1, 'bassEq60', setBassEq60, 0)}
            {slider(`${t('bassEq')} 100 Hz`, bassEq100, `${bassEq100 > 0 ? '+' : ''}${bassEq100.toFixed(1)} dB`, -12, 12, 0.1, 'bassEq100', setBassEq100, 0)}
            {slider(`${t('bassEq')} 300 Hz`, bassEq300, `${bassEq300 > 0 ? '+' : ''}${bassEq300.toFixed(1)} dB`, -12, 12, 0.1, 'bassEq300', setBassEq300, 0)}
          </div>

          {/* Vertical Divider */}
          <div style={{ width: '1px', background: 'rgba(255,255,255,0.08)' }} />

          {/* Right Column - True Bass controls and Reset */}
          <div style={{ flex: 1, display: 'flex', flexDirection: 'column', gap: '12px', overflowY: 'auto', paddingRight: '4px' }}>

            <div>
              <div style={{ fontSize: '10px', fontWeight: 800, opacity: 0.55, letterSpacing: '0.08em', textTransform: 'uppercase', marginBottom: '6px' }}>{t('abPlacement')}</div>
              <div style={{ display: 'flex', gap: '4px' }}>
                {[
                  { id: 'pre-texture', label: t('abPlacementPreTexture') },
                  { id: 'post-texture', label: t('abPlacementPostTexture') }
                ].map((option) => (
                  <button
                    key={option.id}
                    onClick={() => {
                      const next = option.id as AdvancedBassPlacement;
                      setPlacement(next);
                      localStorage.setItem('advancedBassPlacement', next);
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

            <div style={{ height: '1px', background: 'rgba(255,255,255,0.06)' }} />

            {slider(`${t('trueBass')} 1 Hz`, trueBass1Hz, `${Math.round(trueBass1Hz)} Hz`, 30, 180, 1, 'trueBass1Hz', setTrueBass1Hz, 55)}
            {slider(`${t('trueBass')} 1`, trueBass1Strength, `${Math.round(trueBass1Strength)}%`, 0, 100, 1, 'trueBass1Strength', setTrueBass1Strength, 0)}

            <div style={{ height: '1px', background: 'rgba(255,255,255,0.06)' }} />

            {slider(`${t('trueBass')} 2 Hz`, trueBass2Hz, `${Math.round(trueBass2Hz)} Hz`, 30, 180, 1, 'trueBass2Hz', setTrueBass2Hz, 95)}
            {slider(`${t('trueBass')} 2`, trueBass2Strength, `${Math.round(trueBass2Strength)}%`, 0, 100, 1, 'trueBass2Strength', setTrueBass2Strength, 0)}

            <div style={{ flex: 1 }} />

            <div style={{ display: 'flex', justifyContent: 'flex-end', marginTop: 'auto', paddingTop: '10px' }}>
              <button
                onClick={handleReset}
                className="secondary-btn"
                style={{ fontSize: '9px', padding: '5px 12px', borderRadius: '4px', background: 'rgba(255,255,255,0.05)', display: 'flex', alignItems: 'center', gap: '6px' }}
              >
                <RefreshCw size={10} />
                {t('reset').toUpperCase()}
              </button>
            </div>
          </div>
        </div>
      </motion.div>
    </div>
  );
}

