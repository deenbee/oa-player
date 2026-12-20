import React, { useEffect, useState, useRef, useMemo } from 'react';
import { useThemeSync } from '../hooks/useThemeSync';
import { motion } from 'framer-motion';
import { Keyboard, X } from 'lucide-react';
import { translations } from '../translations';
import { HOTKEYS } from '../hotkeys';

export default function HotkeysWindow() {
  const { isLight, isLightAccent } = useThemeSync();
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
    // Notify main process to show and set initial size
    window.ipcRenderer.send('resize-hotkeys', 600, 720);
  }, []);

  return (
    <div style={{
      background: 'transparent',
      display: 'flex',
      alignItems: 'center',
      justifyContent: 'center',
      height: '100vh',
      width: '100vw',
      padding: '20px',
      overflow: 'hidden',
      boxSizing: 'border-box'
    }}>
      <motion.div
        initial={{ scale: 0.9, opacity: 0 }}
        animate={{ scale: 1, opacity: 1 }}
        className="settings-modal glass"
        style={{
          width: '500px',
          height: '100%',
          maxHeight: '840px',
          margin: 0,
          display: 'flex',
          flexDirection: 'column',
          position: 'relative',
          zIndex: 100,
          boxShadow: '0 8px 32px rgba(0, 0, 0, 0.10)',
          overflow: 'hidden'
        }}
      >
        <div className="settings-header" style={{ WebkitAppRegion: 'drag', position: 'relative', zIndex: 50, userSelect: 'none', WebkitUserSelect: 'none' } as any}>
          <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
            <Keyboard size={14} style={{ color: 'var(--accent)' }} />
            <h2 style={{ fontSize: '13px', fontWeight: 800, letterSpacing: '0.05em' }}>{t('hotkeysTab').toUpperCase()}</h2>
          </div>
          <div style={{ display: 'flex', gap: '8px', WebkitAppRegion: 'no-drag' } as any}>
            <button onClick={() => window.ipcRenderer.send('close-hotkeys')} className="control-btn"><X size={16} /></button>
          </div>
        </div>

        <div style={{ padding: '14px 20px', flex: 1, overflowY: 'auto', display: 'flex', flexDirection: 'column', gap: '6px' }}>
          <div style={{ fontSize: '10px', opacity: 0.7, marginBottom: '8px' }}>{t('hotkeysInfo')}</div>
          {HOTKEYS.filter(hk => hk.descKey).map((hk, i) => (
            <motion.div
              key={hk.id}
              initial={{ opacity: 0, y: 10 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ delay: i * 0.04, duration: 0.3 }}
              style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', background: 'rgba(0,0,0,0.1)', padding: '8px 10px', borderRadius: '6px' }}
            >
              <span style={{ fontSize: '12px', fontWeight: 600, color: 'var(--text-main)' }}>{t(hk.descKey)}</span>
              <div style={{ display: 'flex', gap: '4px' }}>
                {hk.combo.split('+').map(part => (
                  <span key={part} style={{ background: 'var(--accent)', color: 'var(--text-on-accent)', fontSize: '10px', fontWeight: 800, padding: '2px 8px', borderRadius: '4px', boxShadow: '0 2px 4px rgba(0,0,0,0.2)' }}>
                    {part}
                  </span>
                ))}
              </div>
            </motion.div>
          ))}
        </div>
      </motion.div>
    </div>
  );
}
