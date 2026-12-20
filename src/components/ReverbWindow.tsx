import React, { useEffect, useState, useRef, useMemo } from 'react';
import { useThemeSync } from '../hooks/useThemeSync';
import { motion } from 'framer-motion';
import { Power, X, RefreshCw, Box } from 'lucide-react';
import { translations } from '../translations';
import { AMBIENCE_REVERB_DEFAULTS } from '../audio/Reverb';

function readNumber(key: string, fallback: number) {
  const saved = localStorage.getItem(key);
  if (saved === null) return fallback;
  const parsed = parseFloat(saved);
  return Number.isFinite(parsed) ? parsed : fallback;
}

export default function ReverbWindow() {
  const { isLight, isLightAccent } = useThemeSync();
  const [language, setLanguage] = useState(() => {
    const saved = localStorage.getItem('language');
    if (saved) return saved;
    const sysLang = window.navigator.language.split('-')[0];
    return translations[sysLang] ? sysLang : 'en';
  });

  const t = (key: keyof typeof translations['en']) => translations[language]?.[key] || translations.en?.[key] || key;



  const [enabled, setEnabled] = useState(() => localStorage.getItem('reverbEnabled') === 'true');
  const [mix, setMix] = useState(() => readNumber('reverbMix', AMBIENCE_REVERB_DEFAULTS.WET_MIX.DEFAULT));
  const [roomSize, setRoomSize] = useState(() => readNumber('reverbSize', AMBIENCE_REVERB_DEFAULTS.ROOM_SIZE.DEFAULT));
  const [decay, setDecay] = useState(() => readNumber('reverbDecay', AMBIENCE_REVERB_DEFAULTS.DECAY.DEFAULT));
  const [damping, setDamping] = useState(() => readNumber('reverbDamping', AMBIENCE_REVERB_DEFAULTS.DAMPING.DEFAULT));
  const [wide, setWide] = useState(() => readNumber('reverbWide', AMBIENCE_REVERB_DEFAULTS.WIDE.DEFAULT));

  useEffect(() => {
    const handleStorage = (e: StorageEvent) => {
      if (e.key === 'language' && e.newValue) setLanguage(e.newValue);
      if (e.key === 'reverbEnabled' && e.newValue !== null) setEnabled(e.newValue === 'true');
      if (e.key === 'reverbMix' && e.newValue) setMix(parseFloat(e.newValue));
      if (e.key === 'reverbSize' && e.newValue) setRoomSize(parseFloat(e.newValue));
      if (e.key === 'reverbDecay' && e.newValue) setDecay(parseFloat(e.newValue));
      if (e.key === 'reverbDamping' && e.newValue) setDamping(parseFloat(e.newValue));
      if (e.key === 'reverbWide' && e.newValue) setWide(parseFloat(e.newValue));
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
    window.ipcRenderer.send('resize-reverb', 440, 420);
  }, []);

  const writeNumber = (key: string, value: number, setter: (value: number) => void) => {
    setter(value);
    localStorage.setItem(key, value.toString());
  };

  const handleReset = () => {
    writeNumber('reverbMix', AMBIENCE_REVERB_DEFAULTS.WET_MIX.DEFAULT, setMix);
    writeNumber('reverbSize', AMBIENCE_REVERB_DEFAULTS.ROOM_SIZE.DEFAULT, setRoomSize);
    writeNumber('reverbDecay', AMBIENCE_REVERB_DEFAULTS.DECAY.DEFAULT, setDecay);
    writeNumber('reverbDamping', AMBIENCE_REVERB_DEFAULTS.DAMPING.DEFAULT, setDamping);
    writeNumber('reverbWide', AMBIENCE_REVERB_DEFAULTS.WIDE.DEFAULT, setWide);
  };

  return (
    <div style={{ background: 'transparent', display: 'flex', alignItems: 'center', justifyContent: 'center', height: '100vh', width: '100vw', padding: '16px', overflow: 'hidden', boxSizing: 'border-box' }}>
      <motion.div initial={{ scale: 0.95, opacity: 0 }} animate={{ scale: 1, opacity: 1 }} className="settings-modal glass" style={{ width: '100%', height: '100%', margin: 0, display: 'flex', flexDirection: 'column', position: 'relative', zIndex: 100, boxShadow: '0 8px 32px rgba(0,0,0,0.15)', overflow: 'hidden' }}>

        {/* Header */}
        <div className="settings-header" style={{ WebkitAppRegion: 'drag', position: 'relative', zIndex: 50, userSelect: 'none', WebkitUserSelect: 'none', display: 'flex', justifyContent: 'space-between', alignItems: 'center' } as any}>
          <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
            <Box size={14} style={{ color: 'var(--accent)' }} />
            <h2 style={{ fontSize: '12px', fontWeight: 900, letterSpacing: '0.08em' }}>{t('reverbTab').toUpperCase()}</h2>
          </div>
          <div style={{ display: 'flex', gap: '8px', WebkitAppRegion: 'no-drag' } as any}>
            <button
              onClick={() => {
                const next = !enabled;
                setEnabled(next);
                localStorage.setItem('reverbEnabled', next.toString());
              }}
              className={`secondary-btn ${enabled ? 'active' : ''}`}
              title="Bypass Reverb"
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
              title="Reset presets"
              style={{ color: 'var(--text-main)', opacity: 0.7 }}
            >
              <RefreshCw size={14} />
            </button>
            <button onClick={() => window.ipcRenderer.send('close-reverb')} className="control-btn"><X size={16} /></button>
          </div>
        </div>

        {/* Content Body */}
        <div style={{ display: 'flex', flexDirection: 'column', gap: '14px', padding: '14px', background: 'rgba(0,0,0,0.16)', borderRadius: '8px', border: '1px solid rgba(255,255,255,0.05)', flex: 1, overflowY: 'auto' }}>

          {/* Wet Mix */}
          <div>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '6px' }}>
              <span style={{ fontSize: '10px', fontWeight: 800, opacity: 0.55, letterSpacing: '0.08em', textTransform: 'uppercase' }}>{t('reverbMix')}</span>
              <span style={{ fontSize: '10px', fontWeight: 700, color: 'var(--accent)' }}>{(mix * 100).toFixed(0)}%</span>
            </div>
            <input
              type="range"
              min={AMBIENCE_REVERB_DEFAULTS.WET_MIX.MIN}
              max={AMBIENCE_REVERB_DEFAULTS.WET_MIX.MAX}
              step="0.01"
              value={mix}
              onContextMenu={(e) => { e.preventDefault(); writeNumber('reverbMix', AMBIENCE_REVERB_DEFAULTS.WET_MIX.DEFAULT, setMix); }}
              onChange={(e) => writeNumber('reverbMix', parseFloat(e.target.value), setMix)}
              style={{ width: '100%', accentColor: 'var(--accent)' }} className="settings-slider"
            />
          </div>

          {/* Room Size */}
          <div>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '6px' }}>
              <span style={{ fontSize: '10px', fontWeight: 800, opacity: 0.55, letterSpacing: '0.08em', textTransform: 'uppercase' }}>{t('reverbSize')}</span>
              <span style={{ fontSize: '10px', fontWeight: 700, color: 'var(--accent)' }}>{(roomSize * 100).toFixed(0)}%</span>
            </div>
            <input
              type="range"
              min={AMBIENCE_REVERB_DEFAULTS.ROOM_SIZE.MIN}
              max={AMBIENCE_REVERB_DEFAULTS.ROOM_SIZE.MAX}
              step="0.01"
              value={roomSize}
              onContextMenu={(e) => { e.preventDefault(); writeNumber('reverbSize', AMBIENCE_REVERB_DEFAULTS.ROOM_SIZE.DEFAULT, setRoomSize); }}
              onChange={(e) => writeNumber('reverbSize', parseFloat(e.target.value), setRoomSize)}
              style={{ width: '100%', accentColor: 'var(--accent)' }} className="settings-slider"
            />
          </div>

          {/* Damping */}
          <div>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '6px' }}>
              <span style={{ fontSize: '10px', fontWeight: 800, opacity: 0.55, letterSpacing: '0.08em', textTransform: 'uppercase' }}>{t('reverbDamping')}</span>
              <span style={{ fontSize: '10px', fontWeight: 700, color: 'var(--accent)' }}>{damping.toFixed(0)} Hz</span>
            </div>
            <input
              type="range"
              min={AMBIENCE_REVERB_DEFAULTS.DAMPING.MIN}
              max={AMBIENCE_REVERB_DEFAULTS.DAMPING.MAX}
              step="100"
              value={damping}
              onContextMenu={(e) => { e.preventDefault(); writeNumber('reverbDamping', AMBIENCE_REVERB_DEFAULTS.DAMPING.DEFAULT, setDamping); }}
              onChange={(e) => writeNumber('reverbDamping', parseFloat(e.target.value), setDamping)}
              style={{ width: '100%', accentColor: 'var(--accent)' }} className="settings-slider"
            />
          </div>
          {/* Decay */}
          <div>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '6px' }}>
              <span style={{ fontSize: '10px', fontWeight: 800, opacity: 0.55, letterSpacing: '0.08em', textTransform: 'uppercase' }}>{t('reverbDecay')}</span>
              <span style={{ fontSize: '10px', fontWeight: 700, color: 'var(--accent)' }}>{(decay * 100).toFixed(0)}%</span>
            </div>
            <input
              type="range"
              min={AMBIENCE_REVERB_DEFAULTS.DECAY.MIN}
              max={AMBIENCE_REVERB_DEFAULTS.DECAY.MAX}
              step="0.01"
              value={decay}
              onContextMenu={(e) => { e.preventDefault(); writeNumber('reverbDecay', AMBIENCE_REVERB_DEFAULTS.DECAY.DEFAULT, setDecay); }}
              onChange={(e) => writeNumber('reverbDecay', parseFloat(e.target.value), setDecay)}
              style={{ width: '100%', accentColor: 'var(--accent)' }} className="settings-slider"
            />
          </div>

          {/* Wide */}
          <div>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '6px' }}>
              <span style={{ fontSize: '10px', fontWeight: 800, opacity: 0.55, letterSpacing: '0.08em', textTransform: 'uppercase' }}>{t('reverbWide')}</span>
              <span style={{ fontSize: '10px', fontWeight: 700, color: 'var(--accent)' }}>{(wide * 100).toFixed(0)}%</span>
            </div>
            <input
              type="range"
              min={AMBIENCE_REVERB_DEFAULTS.WIDE.MIN}
              max={AMBIENCE_REVERB_DEFAULTS.WIDE.MAX}
              step="0.01"
              value={wide}
              onContextMenu={(e) => { e.preventDefault(); writeNumber('reverbWide', AMBIENCE_REVERB_DEFAULTS.WIDE.DEFAULT, setWide); }}
              onChange={(e) => writeNumber('reverbWide', parseFloat(e.target.value), setWide)}
              style={{ width: '100%', accentColor: 'var(--accent)' }} className="settings-slider"
            />
          </div>

        </div>

      </motion.div>
    </div>
  );
}
