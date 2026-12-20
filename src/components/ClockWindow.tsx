import React, { useEffect, useState, useCallback } from 'react';
import { useThemeSync } from '../hooks/useThemeSync';
import { motion } from 'framer-motion';
import { Clock, Play, X } from 'lucide-react';
import { translations } from '../translations';
import { getClockPlaylist } from '../utils/clockAudio';

const INTERVAL_OPTIONS = [15, 30, 60];

const CLOCK_DISPLAY_COLORS = [
  'linear-gradient(180deg, #2a0000 0%, #0a0000 100%)',
  'linear-gradient(180deg, #3a2000 0%, #1a0a00 100%)',
  'linear-gradient(180deg, #002a10 0%, #000a00 100%)',
  'linear-gradient(180deg, #001a3a 0%, #00001a 100%)',
  'linear-gradient(180deg, #2a003a 0%, #0a001a 100%)',
  'linear-gradient(180deg, #002a2a 0%, #000a0a 100%)'
];

function AnalogClock({ time, transparentBg }: { time: Date; transparentBg: boolean }) {
  const h = time.getHours() % 12;
  const m = time.getMinutes();
  const s = time.getSeconds();
  const hrDeg = h * 30 + m * 0.5;
  const minDeg = m * 6 + s * 0.1;
  const secDeg = s * 6;
  const dim = 180;
  const cx = dim / 2;
  const cy = dim / 2;
  const r = dim / 2 - 8;

  return (
    <svg width={dim} height={dim} viewBox={`0 0 ${dim} ${dim}`}>
      <circle cx={cx} cy={cy} r={r} fill={transparentBg ? 'transparent' : '#0d0d0d'} stroke="#333" strokeWidth="1.5" />
      <circle cx={cx} cy={cy} r={r - 3} fill="none" stroke="#555" strokeWidth="0.5" />
      {Array.from({ length: 12 }).map((_, i) => {
        const ang = (i * 30 - 90) * Math.PI / 180;
        const isHour = i % 3 === 0;
        const len = isHour ? 8 : 4;
        const w = isHour ? 2 : 1;
        const x1 = cx + (r - 10) * Math.cos(ang);
        const y1 = cy + (r - 10) * Math.sin(ang);
        const x2 = cx + (r - 10 - len) * Math.cos(ang);
        const y2 = cy + (r - 10 - len) * Math.sin(ang);
        return <line key={i} x1={x1} y1={y1} x2={x2} y2={y2} stroke="#888" strokeWidth={w} strokeLinecap="round" />;
      })}
      <line x1={cx} y1={cy} x2={cx} y2={cy - r * 0.45} stroke="#ccc" strokeWidth="3" strokeLinecap="round" transform={`rotate(${hrDeg}, ${cx}, ${cy})`} />
      <line x1={cx} y1={cy} x2={cx} y2={cy - r * 0.65} stroke="#ddd" strokeWidth="2" strokeLinecap="round" transform={`rotate(${minDeg}, ${cx}, ${cy})`} />
      <line x1={cx} y1={cy} x2={cx} y2={cy - r * 0.75} stroke="#f44" strokeWidth="1" strokeLinecap="round" transform={`rotate(${secDeg}, ${cx}, ${cy})`} />
      <circle cx={cx} cy={cy} r="3" fill="#f44" />
    </svg>
  );
}

export default function ClockWindow() {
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
    window.ipcRenderer.send('resize-clock', 680, 360);
  }, []);

  const [now, setNow] = useState(new Date());

  useEffect(() => {
    const id = setInterval(() => setNow(new Date()), 1000);
    return () => clearInterval(id);
  }, []);

  const timeStr = now.toLocaleTimeString(language, { hour: '2-digit', minute: '2-digit', second: '2-digit' });
  const dateStr = now.toLocaleDateString(language, { weekday: 'long', year: 'numeric', month: 'long', day: 'numeric' });

  const [playing, setPlaying] = useState(false);

  const [displayColorIdx, setDisplayColorIdx] = useState(() => {
    const saved = localStorage.getItem('clockDisplayColor');
    return saved ? Number(saved) : 0;
  });

  const [transparentBg, setTransparentBg] = useState(() => localStorage.getItem('clockTransparentBg') === 'true');

  const [voiceLang, setVoiceLang] = useState(() => localStorage.getItem('clockVoiceLang') || 'en');

  useEffect(() => { localStorage.setItem('clockVoiceLang', voiceLang); }, [voiceLang]);

  const playTime = useCallback(() => {
    if (playing) return;
    setPlaying(true);
    window.ipcRenderer.send('clock-test-play');
    const playNext = (index: number) => {
      const urls = getClockPlaylist(now, voiceLang);
      if (index >= urls.length) { setPlaying(false); return; }
      const audio = new Audio(urls[index]);
      audio.onerror = () => setPlaying(false);
      audio.onended = () => playNext(index + 1);
      audio.play().catch(() => setPlaying(false));
    };
    setTimeout(() => playNext(0), 600);
  }, [playing, now, voiceLang]);

  const [autoEnabled, setAutoEnabled] = useState(() => localStorage.getItem('clockAutoEnabled') === 'true');
  const [autoInterval, setAutoInterval] = useState(() => {
    const saved = localStorage.getItem('clockAutoInterval');
    const n = saved ? Number(saved) : 60;
    return INTERVAL_OPTIONS.includes(n) ? n : 60;
  });

  useEffect(() => { localStorage.setItem('clockAutoEnabled', String(autoEnabled)); }, [autoEnabled]);
  useEffect(() => { localStorage.setItem('clockAutoInterval', String(autoInterval)); }, [autoInterval]);

  const toggleSwitch = (on: boolean, setOn: (v: boolean) => void) => (
    <div
      onClick={() => setOn(!on)}
      style={{
        width: '40px', height: '22px', borderRadius: '11px',
        background: on ? 'var(--accent)' : 'var(--bg-card)',
        border: `1px solid ${on ? 'var(--accent)' : 'var(--border)'}`,
        position: 'relative', cursor: 'pointer',
        transition: 'all 0.25s cubic-bezier(0.4,0,0.2,1)',
        boxShadow: on ? '0 0 10px var(--accent-glow)' : 'none',
        flexShrink: 0
      }}
    >
      <div style={{
        position: 'absolute', top: '3px',
        left: on ? '20px' : '3px',
        width: '14px', height: '14px', borderRadius: '50%',
        background: on ? '#fff' : 'var(--text-dim)',
        transition: 'all 0.25s cubic-bezier(0.4,0,0.2,1)',
        boxShadow: '0 1px 4px rgba(0,0,0,0.4)'
      }} />
    </div>
  );

  return (
    <div style={{ background: 'transparent', display: 'flex', alignItems: 'center', justifyContent: 'center', height: '100vh', width: '100vw', padding: '16px', overflow: 'hidden', boxSizing: 'border-box', userSelect: 'none', WebkitUserSelect: 'none' }}>
      <motion.div initial={{ scale: 0.95, opacity: 0 }} animate={{ scale: 1, opacity: 1 }} className="settings-modal glass" style={{ width: '100%', height: '100%', margin: 0, display: 'flex', flexDirection: 'column', position: 'relative', zIndex: 100, boxShadow: '0 8px 32px rgba(0,0,0,0.15)', overflow: 'hidden' }}>
        <div className="settings-header" style={{ WebkitAppRegion: 'drag', position: 'relative', zIndex: 50, userSelect: 'none', WebkitUserSelect: 'none', display: 'flex', justifyContent: 'space-between', alignItems: 'center' } as any}>
          <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
            <Clock size={14} style={{ color: 'var(--accent)' }} />
            <h2 style={{ fontSize: '12px', fontWeight: 900, letterSpacing: '0.08em' }}>{t('clock').toUpperCase()}</h2>
          </div>
          <div style={{ display: 'flex', gap: '8px', WebkitAppRegion: 'no-drag' } as any}>
            <button onClick={() => window.ipcRenderer.send('close-clock')} className="control-btn"><X size={16} /></button>
          </div>
        </div>

        <div style={{ display: 'flex', flex: 1, gap: '16px', padding: '20px', overflow: 'hidden' }}>
          {/* Left column: digital clock + controls */}
          <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', flex: 1, gap: '12px' }}>
            <div style={{ fontSize: '12px', fontWeight: 800, opacity: 0.55, letterSpacing: '0.08em', textTransform: 'uppercase' }}>
              {t('clockVoiceLabel')}
            </div>
            <div style={{ fontSize: '42px', fontWeight: 900, letterSpacing: '0.04em', color: 'var(--accent)', fontFamily: 'monospace' }}>
              {timeStr}
            </div>
            <div style={{ fontSize: '11px', fontWeight: 700, opacity: 0.62, textTransform: 'capitalize' }}>
              {dateStr}
            </div>
            <div style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
              <span style={{ fontSize: '9px', fontWeight: 600, opacity: 0.5, letterSpacing: '0.04em' }}>{t('clockLanguages')}:</span>
              {['en', 'es', 'pt', 'ru'].map(lang => (
                <button
                  key={lang}
                  onClick={() => setVoiceLang(lang)}
                  style={{
                    width: '32px', height: '22px',
                    fontSize: '10px', fontWeight: 900,
                    borderRadius: '4px', border: 'none', cursor: 'pointer',
                    background: voiceLang === lang ? 'var(--accent)' : 'rgba(255,255,255,0.06)',
                    color: voiceLang === lang ? 'var(--text-on-accent)' : 'var(--text-main)',
                    opacity: voiceLang === lang ? 1 : 0.6
                  }}
                >
                  {lang.toUpperCase()}
                </button>
              ))}
            </div>
            <div style={{ display: 'flex', alignItems: 'center', gap: '8px', marginTop: '4px', fontSize: '10px', fontWeight: 700 }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: '4px' }}>
                {toggleSwitch(autoEnabled, setAutoEnabled)}
                <span style={{ opacity: 0.55, letterSpacing: '0.06em' }}>{autoEnabled ? t('clockActive') : t('clockInactive')}</span>
              </div>
              {autoEnabled && INTERVAL_OPTIONS.map(m => (
                <button
                  key={m}
                  onClick={() => setAutoInterval(m)}
                  style={{
                    width: '28px', height: '28px',
                    fontSize: '9px', fontWeight: 900,
                    borderRadius: '4px', border: 'none', cursor: 'pointer',
                    background: autoInterval === m ? 'var(--accent)' : 'rgba(255,255,255,0.06)',
                    color: autoInterval === m ? 'var(--text-on-accent)' : 'var(--text-main)',
                    opacity: autoInterval === m ? 1 : 0.6
                  }}
                >
                  {m}
                </button>
              ))}
              <button
                onClick={playTime}
                disabled={playing}
                style={{
                  display: 'flex', alignItems: 'center', gap: '4px',
                  padding: '0 10px', height: '28px',
                  fontSize: '9px', fontWeight: 900,
                  borderRadius: '4px', border: 'none', cursor: 'pointer',
                  background: playing ? 'var(--accent)' : 'rgba(255,255,255,0.06)',
                  color: playing ? 'var(--text-on-accent)' : 'var(--text-main)',
                  opacity: playing ? 0.7 : 1
                }}
              >
                <Play size={10} />
                {playing ? '...' : t('testLabel') || 'TEST'}
              </button>
            </div>
            {autoEnabled && (
              <div style={{ fontSize: '9px', fontWeight: 600, opacity: 0.45, letterSpacing: '0.04em' }}>
                {t('clockAutoDesc')} {autoInterval} min
              </div>
            )}
          </div>

          {/* Right column: analog clock inside square display */}
          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
            <div onClick={() => { const next = (displayColorIdx + 1) % CLOCK_DISPLAY_COLORS.length; setDisplayColorIdx(next); localStorage.setItem('clockDisplayColor', next.toString()); }} onContextMenu={(e) => { e.preventDefault(); setTransparentBg(v => { const next = !v; localStorage.setItem('clockTransparentBg', String(next)); return next; }); }} style={{
              width: '200px', height: '200px', flexShrink: 0, cursor: 'pointer',
              background: CLOCK_DISPLAY_COLORS[displayColorIdx],
              border: '2px solid #000',
              borderRadius: '4px',
              boxShadow: 'inset 0 4px 15px rgba(0,0,0,0.9), 0 1px 0 rgba(255,255,255,0.05)',
              position: 'relative', overflow: 'hidden',
              display: 'flex', alignItems: 'center', justifyContent: 'center'
            }}>
              <div style={{
                position: 'absolute', top: 0, left: 0, right: 0, height: '40%',
                background: 'linear-gradient(180deg, rgba(255,255,255,0.10) 0%, rgba(255,255,255,0) 100%)',
                pointerEvents: 'none'
              }} />
              <AnalogClock time={now} transparentBg={transparentBg} />
            </div>
          </div>
        </div>
      </motion.div>
    </div>
  );
}