import React, { useEffect, useState, useRef } from 'react';
import { useThemeSync } from '../hooks/useThemeSync';
import { motion } from 'framer-motion';
import { Power, X, RefreshCw, Disc3, Waves } from 'lucide-react';
import { translations } from '../translations';
import { AeroPhaseWaveform, DTR_DEFAULTS } from '../audio/DtrEngine';

const DISPLAY_COLORS = [
  { id: 0, bg: 'linear-gradient(180deg, #2a0000 0%, #0a0000 100%)', label: 'Classic Red' },
  { id: 1, bg: 'linear-gradient(180deg, #3a2000 0%, #1a0a00 100%)', label: 'Amber' },
  { id: 2, bg: 'linear-gradient(180deg, #002a10 0%, #000a00 100%)', label: 'Forest' },
  { id: 3, bg: 'linear-gradient(180deg, #001a3a 0%, #00001a 100%)', label: 'Deep Blue' },
  { id: 4, bg: 'linear-gradient(180deg, #2a003a 0%, #0a001a 100%)', label: 'Purple' },
  { id: 5, bg: 'linear-gradient(180deg, #002a2a 0%, #000a0a 100%)', label: 'Teal' },
];

const REEL_STYLES = [
  { id: 'revox', label: 'REVOX' },
  { id: 'telefunken', label: 'TELEFUNKEN' },
  { id: 'basf', label: 'BASF' },
  { id: 'uher', label: 'UHER' },
  { id: 'akai', label: 'AKAI' },
  { id: 'pioneer', label: 'PIONEER' },
  { id: 'grundig', label: 'GRUNDIG' },
];

interface DtrPreset {
  drive: number;
  tapeHiss: number;
  wowFreq: number;
  wowDepth: number;
  flutterFreq: number;
  flutterDepth: number;
  tapeSpeed: string;
  tapeWidth: string;
  aeroPhaseDepth: number;
  aeroPhaseRate: number;
  aeroPhaseWaveform: AeroPhaseWaveform;
}

const DTR_PRESETS: Record<string, DtrPreset> = {
  revox: {
    drive: 0.3, tapeHiss: 0.25, wowFreq: 1.2, wowDepth: 0.03,
    flutterFreq: 12.0, flutterDepth: 0.02, tapeSpeed: '30ips', tapeWidth: '1/2',
    aeroPhaseDepth: 0.1, aeroPhaseRate: 0.5, aeroPhaseWaveform: 'sine',
  },
  telefunken: {
    drive: 0.5, tapeHiss: 0.3, wowFreq: 0.9, wowDepth: 0.06,
    flutterFreq: 8.0, flutterDepth: 0.04, tapeSpeed: '15ips', tapeWidth: '1/4',
    aeroPhaseDepth: 0.25, aeroPhaseRate: 0.4, aeroPhaseWaveform: 'triangle',
  },
  basf: {
    drive: 0.4, tapeHiss: 0.35, wowFreq: 1.0, wowDepth: 0.05,
    flutterFreq: 10.0, flutterDepth: 0.05, tapeSpeed: '30ips', tapeWidth: '1/2',
    aeroPhaseDepth: 0, aeroPhaseRate: 0.35, aeroPhaseWaveform: 'sine',
  },
  uher: {
    drive: 0.6, tapeHiss: 0.45, wowFreq: 0.7, wowDepth: 0.1,
    flutterFreq: 7.0, flutterDepth: 0.06, tapeSpeed: '15ips', tapeWidth: '1/4',
    aeroPhaseDepth: 0.4, aeroPhaseRate: 0.6, aeroPhaseWaveform: 'random',
  },
  akai: {
    drive: 0.7, tapeHiss: 0.4, wowFreq: 1.1, wowDepth: 0.08,
    flutterFreq: 14.0, flutterDepth: 0.08, tapeSpeed: '30ips', tapeWidth: '1/2',
    aeroPhaseDepth: 0.15, aeroPhaseRate: 0.45, aeroPhaseWaveform: 'square',
  },
  pioneer: {
    drive: 0.35, tapeHiss: 0.18, wowFreq: 1.3, wowDepth: 0.025,
    flutterFreq: 11.0, flutterDepth: 0.025, tapeSpeed: '30ips', tapeWidth: '1/2',
    aeroPhaseDepth: 0.08, aeroPhaseRate: 0.5, aeroPhaseWaveform: 'sine',
  },
  grundig: {
    drive: 0.55, tapeHiss: 0.3, wowFreq: 0.85, wowDepth: 0.07,
    flutterFreq: 7.5, flutterDepth: 0.055, tapeSpeed: '15ips', tapeWidth: '1/4',
    aeroPhaseDepth: 0.3, aeroPhaseRate: 0.55, aeroPhaseWaveform: 'triangle',
  },
};

const AERO_PHASE_WAVEFORMS: { id: AeroPhaseWaveform; label: string; descKey: keyof typeof translations['en'] }[] = [
  { id: 'sine', label: 'SINE', descKey: 'aeroPhaseWaveSineDesc' },
  { id: 'triangle', label: 'TRI', descKey: 'aeroPhaseWaveTriangleDesc' },
  { id: 'square', label: 'SQR', descKey: 'aeroPhaseWaveSquareDesc' },
  { id: 'random', label: 'RND', descKey: 'aeroPhaseWaveRandomDesc' },
];

function ReelSVG({ cx, cy, r, style, angle }: { cx: number; cy: number; r: number; style: string; angle: number }) {
  const R = r;
  const hubR = r * 0.22;

  const ring = (
    <>
      <circle cx={cx} cy={cy} r={R} fill="none" stroke="rgba(255,255,255,0.1)" strokeWidth="3" />
      <circle cx={cx} cy={cy} r={R} fill="none" stroke="#ffffff" strokeWidth="1.2" style={{ filter: 'drop-shadow(0 0 4px rgba(255,255,255,0.6))' }} />
      <circle cx={cx} cy={cy} r={hubR} fill="rgba(255,255,255,0.9)" style={{ filter: 'drop-shadow(0 0 6px rgba(255,255,255,0.8))' }} />
      <circle cx={cx} cy={cy} r={hubR * 0.5} fill="rgba(0,0,0,0.6)" />
    </>
  );

  switch (style) {
    case 'telefunken': {
      const spokes = [0, 90, 180, 270].map(a => {
        const rad = a * Math.PI / 180;
        const cos = Math.cos(rad), sin = Math.sin(rad);
        return (
          <g key={a}>
            <line x1={cx + cos * hubR * 1.1} y1={cy + sin * hubR * 1.1}
              x2={cx + cos * (R - 4)} y2={cy + sin * (R - 4)}
              stroke="#ffffff" strokeWidth="4" strokeLinecap="round" style={{ opacity: 0.7 }} />
            <circle cx={cx + cos * (R * 0.65)} cy={cy + sin * (R * 0.65)} r={R * 0.16}
              fill="none" stroke="rgba(255,255,255,0.25)" strokeWidth="1.5" />
          </g>
        );
      });
      return <g style={{ transform: `rotate(${angle}deg)`, transformOrigin: `${cx}px ${cy}px` }}>{ring}{spokes}</g>;
    }

    case 'basf': {
      const holes = [];
      for (let i = 0; i < 12; i++) {
        const a = i * 30 * Math.PI / 180;
        const hr = R * 0.55;
        holes.push(
          <circle key={i} cx={cx + Math.cos(a) * hr} cy={cy + Math.sin(a) * hr}
            r={R * 0.09} fill="none" stroke="rgba(255,255,255,0.3)" strokeWidth="1.2" />
        );
      }
      return <g style={{ transform: `rotate(${angle}deg)`, transformOrigin: `${cx}px ${cy}px` }}>
        {ring}
        <circle cx={cx} cy={cy} r={R - 3} fill="none" stroke="rgba(255,255,255,0.08)" strokeWidth="1" />
        <circle cx={cx} cy={cy} r={R * 0.7} fill="none" stroke="rgba(255,255,255,0.06)" strokeWidth="1" />
        {holes}
      </g>;
    }

    case 'uher': {
      const spokes = [0, 60, 120, 180, 240, 300].map(a => {
        const rad = a * Math.PI / 180;
        return (
          <line key={a} x1={cx + Math.cos(rad) * hubR * 1.2} y1={cy + Math.sin(rad) * hubR * 1.2}
            x2={cx + Math.cos(rad) * (R - 3)} y2={cy + Math.sin(rad) * (R - 3)}
            stroke="#ffffff" strokeWidth="1.5" strokeLinecap="round" style={{ opacity: 0.5 }} />
        );
      });
      return <g style={{ transform: `rotate(${angle}deg)`, transformOrigin: `${cx}px ${cy}px` }}>{ring}{spokes}</g>;
    }

    case 'akai': {
      const spokes = [0, 90, 180, 270].map(a => {
        const rad = a * Math.PI / 180;
        const cos = Math.cos(rad), sin = Math.sin(rad);
        const midR = R * 0.6;
        return (
          <g key={a}>
            <line x1={cx + cos * hubR * 1.1} y1={cy + sin * hubR * 1.1}
              x2={cx + cos * (R - 3)} y2={cy + sin * (R - 3)}
              stroke="#ffffff" strokeWidth="3" strokeLinecap="round" style={{ opacity: 0.6 }} />
            <line x1={cx + cos * midR - sin * (R * 0.12)} y1={cy + sin * midR + cos * (R * 0.12)}
              x2={cx + cos * midR + sin * (R * 0.12)} y2={cy + sin * midR - cos * (R * 0.12)}
              stroke="rgba(255,255,255,0.2)" strokeWidth="1.5" />
          </g>
        );
      });
      return <g style={{ transform: `rotate(${angle}deg)`, transformOrigin: `${cx}px ${cy}px` }}>{ring}{spokes}</g>;
    }

    case 'pioneer': {
      const spokes = [0, 72, 144, 216, 288].map(a => {
        const rad = a * Math.PI / 180;
        const cos = Math.cos(rad), sin = Math.sin(rad);
        return (
          <line key={a} x1={cx + cos * hubR * 1.3} y1={cy + sin * hubR * 1.3}
            x2={cx + cos * (R - 4)} y2={cy + sin * (R - 4)}
            stroke="#ffffff" strokeWidth="2" strokeLinecap="round" style={{ opacity: 0.55 }} />
        );
      });
      const innerRing = Array.from({ length: 10 }).map((_, i) => {
        const a = i * 36 * Math.PI / 180;
        return <circle key={`h-${i}`} cx={cx + Math.cos(a) * R * 0.45} cy={cy + Math.sin(a) * R * 0.45}
          r={R * 0.06} fill="none" stroke="rgba(255,255,255,0.2)" strokeWidth="1" />;
      });
      return <g style={{ transform: `rotate(${angle}deg)`, transformOrigin: `${cx}px ${cy}px` }}>{ring}{spokes}{innerRing}</g>;
    }

    case 'grundig': {
      const outerDots = Array.from({ length: 16 }).map((_, i) => {
        const a = i * 22.5 * Math.PI / 180;
        return <circle key={`d-${i}`} cx={cx + Math.cos(a) * (R - 5)} cy={cy + Math.sin(a) * (R - 5)}
          r={R * 0.07} fill="rgba(255,255,255,0.3)" />;
      });
      const spokes = [0, 60, 120, 180, 240, 300].map(a => {
        const rad = a * Math.PI / 180;
        const cos = Math.cos(rad), sin = Math.sin(rad);
        return (
          <line key={a} x1={cx + cos * hubR * 1.2} y1={cy + sin * hubR * 1.2}
            x2={cx + cos * (R - 6)} y2={cy + sin * (R - 6)}
            stroke="#ffffff" strokeWidth="1.8" strokeLinecap="round" style={{ opacity: 0.45 }} />
        );
      });
      return <g style={{ transform: `rotate(${angle}deg)`, transformOrigin: `${cx}px ${cy}px` }}>{ring}{outerDots}{spokes}</g>;
    }

    default: {
      const spokes = [0, 120, 240].map(a => {
        const rad = a * Math.PI / 180;
        const cos = Math.cos(rad), sin = Math.sin(rad);
        const spokeInner = hubR * 1.4;
        return (
          <path key={a} d={`
            M ${cx + cos * spokeInner - sin * (R * 0.14)} ${cy + sin * spokeInner + cos * (R * 0.14)}
            L ${cx + cos * (R - 3)} ${cy + sin * (R - 3)}
            L ${cx + cos * spokeInner + sin * (R * 0.14)} ${cy + sin * spokeInner - cos * (R * 0.14)}
            Z
          `} fill="rgba(255,255,255,0.15)" stroke="#ffffff" strokeWidth="1" strokeLinejoin="round"
            style={{ opacity: 0.7 }} />
        );
      });
      return <g style={{ transform: `rotate(${angle}deg)`, transformOrigin: `${cx}px ${cy}px` }}>
        {ring}
        {spokes}
      </g>;
    }
  }
}

export default function DigitalToReelWindow() {
  const { isLight } = useThemeSync();
  const [language, setLanguage] = useState(() => {
    const saved = localStorage.getItem('language');
    if (saved) return saved;
    const sysLang = window.navigator.language.split('-')[0];
    return translations[sysLang] ? sysLang : 'en';
  });

  const t = (key: keyof typeof translations['en']) => translations[language]?.[key] || translations.en?.[key] || key;

  const [enabled, setEnabled] = useState(() => localStorage.getItem('digitalToReelEnabled') !== 'false');
  const [isPlaying, setIsPlaying] = useState(() => localStorage.getItem('isPlaying') === 'true');
  const [progress, setProgress] = useState(() => {
    const saved = localStorage.getItem('playerProgress');
    return saved ? parseFloat(saved) : 0;
  });
  const [reelStyleIdx, setReelStyleIdx] = useState(() => {
    const saved = localStorage.getItem('digitalToReelStyle');
    return saved ? parseInt(saved, 10) : 0;
  });

  const getStylePreset = () => DTR_PRESETS[REEL_STYLES[reelStyleIdx].id];

  const [displayColorIdx, setDisplayColorIdx] = useState(() => {
    const saved = localStorage.getItem('dtrDisplayColor');
    return saved ? Math.min(parseInt(saved, 10), DISPLAY_COLORS.length - 1) : 0;
  });

  const [dtrDrive, setDtrDrive] = useState(() => { const s = localStorage.getItem('dtrDrive'); return s !== null ? parseFloat(s) : getStylePreset().drive; });
  const [dtrTapeHiss, setDtrTapeHiss] = useState(() => { const s = localStorage.getItem('dtrTapeHiss'); return s !== null ? parseFloat(s) : getStylePreset().tapeHiss; });
  const [dtrWowFreq, setDtrWowFreq] = useState(() => { const s = localStorage.getItem('dtrWowFreq'); return s !== null ? parseFloat(s) : getStylePreset().wowFreq; });
  const [dtrWowDepth, setDtrWowDepth] = useState(() => { const s = localStorage.getItem('dtrWowDepth'); return s !== null ? parseFloat(s) : getStylePreset().wowDepth; });
  const [dtrFlutterFreq, setDtrFlutterFreq] = useState(() => { const s = localStorage.getItem('dtrFlutterFreq'); return s !== null ? parseFloat(s) : getStylePreset().flutterFreq; });
  const [dtrFlutterDepth, setDtrFlutterDepth] = useState(() => { const s = localStorage.getItem('dtrFlutterDepth'); return s !== null ? parseFloat(s) : getStylePreset().flutterDepth; });
  const [dtrTapeSpeed, setDtrTapeSpeed] = useState(() => { const s = localStorage.getItem('dtrTapeSpeed'); return s !== null ? s : getStylePreset().tapeSpeed; });
  const [dtrTapeWidth, setDtrTapeWidth] = useState(() => { const s = localStorage.getItem('dtrTapeWidth'); return s !== null ? s : getStylePreset().tapeWidth; });
  const [dtrAeroPhaseDepth, setDtrAeroPhaseDepth] = useState(() => { const s = localStorage.getItem('dtrAeroPhaseDepth'); return s !== null ? parseFloat(s) : getStylePreset().aeroPhaseDepth; });
  const [dtrAeroPhaseRate, setDtrAeroPhaseRate] = useState(() => { const s = localStorage.getItem('dtrAeroPhaseRate'); return s !== null ? parseFloat(s) : getStylePreset().aeroPhaseRate; });
  const [dtrAeroPhaseWaveform, setDtrAeroPhaseWaveform] = useState<AeroPhaseWaveform>(() => {
    const saved = localStorage.getItem('dtrAeroPhaseWaveform');
    if (saved === 'triangle' || saved === 'square' || saved === 'random') return saved;
    const presetVal = getStylePreset().aeroPhaseWaveform;
    return presetVal === 'triangle' || presetVal === 'square' || presetVal === 'random' ? presetVal : 'sine';
  });

  const leftAngleRef = useRef(0);
  const rightAngleRef = useRef(0);
  const [leftAngle, setLeftAngle] = useState(0);
  const [rightAngle, setRightAngle] = useState(0);
  const progressRef = useRef(progress);
  progressRef.current = progress;
  const isPlayingRef = useRef(isPlaying);
  isPlayingRef.current = isPlaying;

  useEffect(() => {
    const handleStorage = (e: StorageEvent) => {
      if (e.key === 'language' && e.newValue) setLanguage(e.newValue);
      if (e.key === 'digitalToReelEnabled' && e.newValue !== null) setEnabled(e.newValue !== 'false');
      if (e.key === 'isPlaying' && e.newValue !== null) setIsPlaying(e.newValue === 'true');
      if (e.key === 'playerProgress' && e.newValue !== null) setProgress(parseFloat(e.newValue));
      if (e.key === 'dtrDrive' && e.newValue !== null) setDtrDrive(parseFloat(e.newValue));
      if (e.key === 'dtrTapeHiss' && e.newValue !== null) setDtrTapeHiss(parseFloat(e.newValue));
      if (e.key === 'dtrWowFreq' && e.newValue !== null) setDtrWowFreq(parseFloat(e.newValue));
      if (e.key === 'dtrWowDepth' && e.newValue !== null) setDtrWowDepth(parseFloat(e.newValue));
      if (e.key === 'dtrFlutterFreq' && e.newValue !== null) setDtrFlutterFreq(parseFloat(e.newValue));
      if (e.key === 'dtrFlutterDepth' && e.newValue !== null) setDtrFlutterDepth(parseFloat(e.newValue));
      if (e.key === 'dtrTapeSpeed' && e.newValue !== null) setDtrTapeSpeed(e.newValue);
      if (e.key === 'dtrTapeWidth' && e.newValue !== null) setDtrTapeWidth(e.newValue);
      if (e.key === 'dtrAeroPhaseDepth' && e.newValue !== null) setDtrAeroPhaseDepth(parseFloat(e.newValue));
      if (e.key === 'dtrAeroPhaseRate' && e.newValue !== null) setDtrAeroPhaseRate(parseFloat(e.newValue));
      if (e.key === 'dtrAeroPhaseWaveform' && e.newValue !== null) {
        setDtrAeroPhaseWaveform(e.newValue === 'triangle' || e.newValue === 'square' || e.newValue === 'random' ? e.newValue : 'sine');
      }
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
    window.ipcRenderer.send('resize-digital-to-reel', 640, 600);
  }, []);

  /* RAF rotation loop — same physics as cassette tape */
  useEffect(() => {
    if (!isPlaying || !enabled) return;
    let rafId: number;
    let lastTime = performance.now();

    const MIN_TAPE = 2;
    const MAX_TAPE = 28;
    const REEL_RADIUS = 14;
    const R0 = REEL_RADIUS + MIN_TAPE;
    const R1 = REEL_RADIUS + MAX_TAPE;
    const TAPE_SPEED = 80;

    const tick = (now: number) => {
      const dt = (now - lastTime) / 1000;
      lastTime = now;
      const p = progressRef.current;
      const leftRadius = R1 - (R1 - R0) * p;
      const rightRadius = R0 + (R1 - R0) * p;
      leftAngleRef.current += (TAPE_SPEED / leftRadius) * dt * (180 / Math.PI);
      rightAngleRef.current += (TAPE_SPEED / rightRadius) * dt * (180 / Math.PI);
      setLeftAngle(leftAngleRef.current);
      setRightAngle(rightAngleRef.current);
      rafId = requestAnimationFrame(tick);
    };
    rafId = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(rafId);
  }, [isPlaying, enabled]);

  const handleReset = () => {
    localStorage.setItem('digitalToReelEnabled', 'false');
    setEnabled(false);
    const preset = getStylePreset();
    const reset = (key: string, value: any, setter: any) => {
      setter(value);
      localStorage.setItem(key, String(value));
    };
    reset('dtrDrive', preset.drive, setDtrDrive);
    reset('dtrTapeHiss', preset.tapeHiss, setDtrTapeHiss);
    reset('dtrWowFreq', preset.wowFreq, setDtrWowFreq);
    reset('dtrWowDepth', preset.wowDepth, setDtrWowDepth);
    reset('dtrFlutterFreq', preset.flutterFreq, setDtrFlutterFreq);
    reset('dtrFlutterDepth', preset.flutterDepth, setDtrFlutterDepth);
    reset('dtrTapeSpeed', preset.tapeSpeed, setDtrTapeSpeed);
    reset('dtrTapeWidth', preset.tapeWidth, setDtrTapeWidth);
    reset('dtrAeroPhaseDepth', preset.aeroPhaseDepth, setDtrAeroPhaseDepth);
    reset('dtrAeroPhaseRate', preset.aeroPhaseRate, setDtrAeroPhaseRate);
    reset('dtrAeroPhaseWaveform', preset.aeroPhaseWaveform, setDtrAeroPhaseWaveform);
  };

  const cycleReelStyle = () => {
    const next = (reelStyleIdx + 1) % REEL_STYLES.length;
    setReelStyleIdx(next);
    localStorage.setItem('digitalToReelStyle', next.toString());
    const preset = DTR_PRESETS[REEL_STYLES[next].id];
    const apply = (key: string, value: any, setter: any) => {
      setter(value);
      localStorage.setItem(key, String(value));
    };
    apply('dtrDrive', preset.drive, setDtrDrive);
    apply('dtrTapeHiss', preset.tapeHiss, setDtrTapeHiss);
    apply('dtrWowFreq', preset.wowFreq, setDtrWowFreq);
    apply('dtrWowDepth', preset.wowDepth, setDtrWowDepth);
    apply('dtrFlutterFreq', preset.flutterFreq, setDtrFlutterFreq);
    apply('dtrFlutterDepth', preset.flutterDepth, setDtrFlutterDepth);
    apply('dtrTapeSpeed', preset.tapeSpeed, setDtrTapeSpeed);
    apply('dtrTapeWidth', preset.tapeWidth, setDtrTapeWidth);
    apply('dtrAeroPhaseDepth', preset.aeroPhaseDepth, setDtrAeroPhaseDepth);
    apply('dtrAeroPhaseRate', preset.aeroPhaseRate, setDtrAeroPhaseRate);
    apply('dtrAeroPhaseWaveform', preset.aeroPhaseWaveform, setDtrAeroPhaseWaveform);
  };

  const updateParam = (key: string, value: any, setter: any) => {
    setter(value);
    localStorage.setItem(key, String(value));
  };

  const currentStyle = REEL_STYLES[reelStyleIdx];
  const isActive = isPlaying && enabled;
  const speedFactor = dtrTapeSpeed === '15ips' ? 1.5 : 1.0;
  const selectedAeroWaveform = AERO_PHASE_WAVEFORMS.find(waveform => waveform.id === dtrAeroPhaseWaveform) || AERO_PHASE_WAVEFORMS[0];

  return (
    <div style={{ background: 'transparent', display: 'flex', alignItems: 'center', justifyContent: 'center', height: '100vh', width: '100vw', padding: '16px', overflow: 'hidden', boxSizing: 'border-box' }}>
      <motion.div initial={{ scale: 0.95, opacity: 0 }} animate={{ scale: 1, opacity: 1 }} className="settings-modal glass" style={{ width: '100%', height: '100%', margin: 0, display: 'flex', flexDirection: 'column', position: 'relative', zIndex: 100, boxShadow: '0 8px 32px rgba(0,0,0,0.15)', overflow: 'hidden' }}>

        {/* Header */}
        <div className="settings-header" style={{ WebkitAppRegion: 'drag', position: 'relative', zIndex: 50, userSelect: 'none', WebkitUserSelect: 'none', display: 'flex', justifyContent: 'space-between', alignItems: 'center' } as any}>
          <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
            <Disc3 size={14} style={{ color: 'var(--accent)' }} />
            <h2 style={{ fontSize: '12px', fontWeight: 900, letterSpacing: '0.08em' }}>{t('digitalToReelTab').toUpperCase()}</h2>
          </div>
          <div style={{ display: 'flex', gap: '8px', WebkitAppRegion: 'no-drag' } as any}>
            <button
              onClick={() => {
                const next = !enabled;
                setEnabled(next);
                localStorage.setItem('digitalToReelEnabled', next.toString());
              }}
              className={`secondary-btn ${enabled ? 'active' : ''}`}

              style={{ width: '28px', height: '28px', background: enabled ? 'var(--accent)' : isLight ? 'rgba(31,41,55,0.18)' : 'rgba(255,255,255,0.05)', color: enabled ? 'var(--text-on-accent)' : 'var(--text-disabled)', opacity: 1 }}
            >
              <Power size={14} />
            </button>
            <button onClick={handleReset} className="control-btn" title="Reset"><RefreshCw size={14} /></button>
            <button onClick={() => window.ipcRenderer.send('close-digital-to-reel')} className="control-btn"><X size={16} /></button>
          </div>
        </div>

        {/* Content Body */}
        <div style={{ display: 'flex', gap: '14px', padding: '14px', background: 'rgba(0,0,0,0.16)', borderRadius: '8px', border: '1px solid rgba(255,255,255,0.05)', flex: 1, overflow: 'hidden' }}>

          {/* Left Column */}
          <div className="custom-scrollbar" style={{ width: '265px', flexShrink: 0, display: 'flex', flexDirection: 'column', gap: '12px', overflowY: 'auto', paddingRight: '4px' }}>
            <div>
              <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
                <span style={{ fontSize: '9px', fontWeight: 800, opacity: 0.55, letterSpacing: '0.08em', textTransform: 'uppercase' }}>{t('digitalToReelTab')}</span>
                <span style={{ fontSize: '9px', fontWeight: 700, color: isActive ? 'var(--accent)' : 'var(--text-disabled)' }}>

                </span>
              </div>
            </div>

            <div style={{ display: 'flex', flexDirection: 'column', gap: '8px', background: 'rgba(0,0,0,0.1)', padding: '10px', borderRadius: '6px' }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                <span style={{ fontSize: '10px', fontWeight: 600 }}>{t('speedLabel')}</span>
                <div style={{ display: 'flex', gap: '4px' }}>
                  {(['15ips', '30ips'] as const).map(speed => (
                    <button
                      key={speed}
                      onClick={() => updateParam('dtrTapeSpeed', speed, setDtrTapeSpeed)}
                      className={`secondary-btn ${dtrTapeSpeed === speed ? 'active' : ''}`}
                      style={{ fontSize: '10px', padding: '2px 8px', borderRadius: '4px', background: dtrTapeSpeed === speed ? 'var(--accent)' : 'transparent', color: dtrTapeSpeed === speed ? 'var(--text-on-accent)' : 'var(--text-primary)' }}
                    >
                      {speed.toUpperCase()}
                    </button>
                  ))}
                </div>
              </div>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                <span style={{ fontSize: '10px', fontWeight: 600 }}>{t('widthLabel')}</span>
                <div style={{ display: 'flex', gap: '4px' }}>
                  {(['1/4', '1/2'] as const).map(width => (
                    <button
                      key={width}
                      onClick={() => updateParam('dtrTapeWidth', width, setDtrTapeWidth)}
                      className={`secondary-btn ${dtrTapeWidth === width ? 'active' : ''}`}
                      style={{ fontSize: '10px', padding: '2px 8px', borderRadius: '4px', background: dtrTapeWidth === width ? 'var(--accent)' : 'transparent', color: dtrTapeWidth === width ? 'var(--text-on-accent)' : 'var(--text-primary)' }}
                    >
                      {width}"
                    </button>
                  ))}
                </div>
              </div>
            </div>

            <div style={{ display: 'flex', flexDirection: 'column', gap: '14px', flex: 1 }}>
              <div>
                <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: '10px', marginBottom: '4px' }}>
                  <span>{t('driveLabel')}</span>
                  <span style={{ opacity: 0.7 }}>{dtrDrive.toFixed(2)}</span>
                </div>
                <input
                  type="range"
                  className="settings-slider"
                  min={DTR_DEFAULTS.DRIVE.MIN}
                  max={DTR_DEFAULTS.DRIVE.MAX}
                  step="0.01"
                  value={dtrDrive}
                  onChange={(e) => updateParam('dtrDrive', parseFloat(e.target.value), setDtrDrive)}
                  style={{ width: '100%' }}
                />
              </div>

              <div>
                <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: '10px', marginBottom: '4px' }}>
                  <span>{t('tapeHissLabel')}</span>
                  <span style={{ opacity: 0.7 }}>{Math.round(dtrTapeHiss * 100)}%</span>
                </div>
                <input
                  type="range"
                  className="settings-slider"
                  min={DTR_DEFAULTS.HISS.MIN}
                  max={DTR_DEFAULTS.HISS.MAX}
                  step="0.01"
                  value={dtrTapeHiss}
                  onChange={(e) => updateParam('dtrTapeHiss', parseFloat(e.target.value), setDtrTapeHiss)}
                  style={{ width: '100%' }}
                />
              </div>

              <div>
                <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: '10px', marginBottom: '4px' }}>
                  <span>{t('wowDepthLabel')}</span>
                  <span style={{ opacity: 0.7 }}>{Math.round(dtrWowDepth * 100)}%</span>
                </div>
                <input
                  type="range"
                  className="settings-slider"
                  min={DTR_DEFAULTS.WOW_DEPTH.MIN}
                  max={DTR_DEFAULTS.WOW_DEPTH.MAX}
                  step="0.01"
                  value={dtrWowDepth}
                  onChange={(e) => updateParam('dtrWowDepth', parseFloat(e.target.value), setDtrWowDepth)}
                  style={{ width: '100%' }}
                />
              </div>

              <div>
                <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: '10px', marginBottom: '4px' }}>
                  <span>{t('wowFreqLabel')}</span>
                  <span style={{ opacity: 0.7 }}>{dtrWowFreq.toFixed(2)} Hz</span>
                </div>
                <input
                  type="range"
                  className="settings-slider"
                  min={DTR_DEFAULTS.WOW_FREQ.MIN}
                  max={DTR_DEFAULTS.WOW_FREQ.MAX}
                  step="0.01"
                  value={dtrWowFreq}
                  onChange={(e) => updateParam('dtrWowFreq', parseFloat(e.target.value), setDtrWowFreq)}
                  style={{ width: '100%' }}
                />
              </div>

              <div>
                <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: '10px', marginBottom: '4px' }}>
                  <span>{t('flutterDepthLabel')}</span>
                  <span style={{ opacity: 0.7 }}>{Math.round(dtrFlutterDepth * 100)}%</span>
                </div>
                <input
                  type="range"
                  className="settings-slider"
                  min={DTR_DEFAULTS.FLUTTER_DEPTH.MIN}
                  max={DTR_DEFAULTS.FLUTTER_DEPTH.MAX}
                  step="0.01"
                  value={dtrFlutterDepth}
                  onChange={(e) => updateParam('dtrFlutterDepth', parseFloat(e.target.value), setDtrFlutterDepth)}
                  style={{ width: '100%' }}
                />
              </div>

              <div>
                <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: '10px', marginBottom: '4px' }}>
                  <span>{t('flutterFreqLabel')}</span>
                  <span style={{ opacity: 0.7 }}>{dtrFlutterFreq.toFixed(1)} Hz</span>
                </div>
                <input
                  type="range"
                  className="settings-slider"
                  min={DTR_DEFAULTS.FLUTTER_FREQ.MIN}
                  max={DTR_DEFAULTS.FLUTTER_FREQ.MAX}
                  step="0.1"
                  value={dtrFlutterFreq}
                  onChange={(e) => updateParam('dtrFlutterFreq', parseFloat(e.target.value), setDtrFlutterFreq)}
                  style={{ width: '100%' }}
                />
              </div>
            </div>

            <div style={{ display: 'flex', flexDirection: 'column', gap: '4px', fontFamily: "'Courier New', monospace", fontSize: '10px', padding: '8px', background: 'rgba(0,0,0,0.2)', borderRadius: '4px', border: '1px solid rgba(255,255,255,0.05)' }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', opacity: 0.6, cursor: 'pointer' }} onClick={cycleReelStyle}>
                <span>{t('styleLabel').toUpperCase()}</span>
                <span style={{ color: 'var(--accent)', fontWeight: 'bold', cursor: 'pointer' }} onClick={cycleReelStyle}>{currentStyle.label}</span>
              </div>
              <div style={{ display: 'flex', justifyContent: 'space-between', opacity: 0.6, cursor: 'pointer' }} onClick={() => { const next = (displayColorIdx + 1) % DISPLAY_COLORS.length; setDisplayColorIdx(next); localStorage.setItem('dtrDisplayColor', next.toString()); }}>
                <span>{t('colorLabel').toUpperCase()}</span>
                <span style={{ color: 'var(--accent)', fontWeight: 'bold' }}>{DISPLAY_COLORS[displayColorIdx].label.toUpperCase()}</span>
              </div>
            </div>
          </div>

          {/* Right Column */}
          <div style={{ width: '260px', alignSelf: 'stretch', flexShrink: 0, display: 'flex', flexDirection: 'column', gap: '12px', justifyContent: 'center' }}>
            <div style={{ display: 'flex', flexDirection: 'column', gap: '10px', background: 'rgba(0,0,0,0.14)', padding: '10px', borderRadius: '6px', border: '1px solid rgba(255,255,255,0.05)' }}>
              <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '8px' }}>
                <div style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
                  <Waves size={13} style={{ color: 'var(--accent)' }} />
                  <span style={{ fontSize: '10px', fontWeight: 900, letterSpacing: '0.08em', textTransform: 'uppercase' }}>{t('aeroPhase')}</span>
                </div>
                <span style={{ fontSize: '9px', fontWeight: 800, color: dtrAeroPhaseDepth > 0 ? 'var(--accent)' : 'var(--text-disabled)' }}>{dtrAeroPhaseDepth > 0 ? t('activeLabel') : t('bypassedLabel')}</span>
              </div>

              <div style={{ fontSize: '9px', lineHeight: 1.35, opacity: 0.58 }}>
                {t('aeroPhaseDesc')}
              </div>

              <div style={{ display: 'grid', gridTemplateColumns: 'repeat(4, 1fr)', gap: '4px' }}>
                {AERO_PHASE_WAVEFORMS.map(waveform => (
                  <button
                    key={waveform.id}
                    onClick={() => updateParam('dtrAeroPhaseWaveform', waveform.id, setDtrAeroPhaseWaveform)}
                    className={`secondary-btn ${dtrAeroPhaseWaveform === waveform.id ? 'active' : ''}`}
                    title={t(waveform.descKey)}
                    style={{ minWidth: 0, fontSize: '9px', padding: '3px 0', borderRadius: '4px', background: dtrAeroPhaseWaveform === waveform.id ? 'var(--accent)' : 'transparent', color: dtrAeroPhaseWaveform === waveform.id ? 'var(--text-on-accent)' : 'var(--text-primary)' }}
                  >
                    {waveform.label}
                  </button>
                ))}
              </div>

              <div style={{ fontSize: '9px', minHeight: '24px', lineHeight: 1.35, opacity: 0.55 }}>
                {t(selectedAeroWaveform.descKey)}
              </div>

              <div>
                <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: '10px', marginBottom: '4px' }}>
                  <span>{t('aeroPhaseDepth')}</span>
                  <span style={{ opacity: 0.7 }}>{dtrAeroPhaseDepth.toFixed(2)} ms</span>
                </div>
                <input
                  type="range"
                  className="settings-slider"
                  min={DTR_DEFAULTS.AERO_PHASE_DEPTH.MIN}
                  max={DTR_DEFAULTS.AERO_PHASE_DEPTH.MAX}
                  step="0.01"
                  value={dtrAeroPhaseDepth}
                  onChange={(e) => updateParam('dtrAeroPhaseDepth', parseFloat(e.target.value), setDtrAeroPhaseDepth)}
                  style={{ width: '100%' }}
                />
              </div>

              <div>
                <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: '10px', marginBottom: '4px' }}>
                  <span>{t('aeroPhaseRate')}</span>
                  <span style={{ opacity: 0.7 }}>{dtrAeroPhaseRate.toFixed(2)} Hz</span>
                </div>
                <input
                  type="range"
                  className="settings-slider"
                  min={DTR_DEFAULTS.AERO_PHASE_RATE.MIN}
                  max={DTR_DEFAULTS.AERO_PHASE_RATE.MAX}
                  step="0.01"
                  value={dtrAeroPhaseRate}
                  onChange={(e) => updateParam('dtrAeroPhaseRate', parseFloat(e.target.value), setDtrAeroPhaseRate)}
                  style={{ width: '100%' }}
                />
              </div>
            </div>

            {/* Red Display */}
            <div onClick={cycleReelStyle} onContextMenu={(e) => { e.preventDefault(); const next = (displayColorIdx + 1) % DISPLAY_COLORS.length; setDisplayColorIdx(next); localStorage.setItem('dtrDisplayColor', next.toString()); }} style={{ cursor: 'pointer', width: '260px', height: '200px', flexShrink: 0, background: DISPLAY_COLORS[displayColorIdx].bg, border: '2px solid #000', borderRadius: '4px', boxShadow: 'inset 0 4px 15px rgba(0,0,0,0.9), 0 1px 0 rgba(255,255,255,0.05)', position: 'relative', overflow: 'hidden', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
              <div style={{ position: 'absolute', top: 0, left: 0, right: 0, height: '40%', background: 'linear-gradient(180deg, rgba(255,255,255,0.12) 0%, rgba(255,255,255,0) 100%)', pointerEvents: 'none', zIndex: 1 }} />

              <svg viewBox="0 0 240 180" style={{ width: '240px', height: '180px', position: 'relative', zIndex: 2, display: 'block' }}>
                {/* Tape path */}
                <path d="M 210 35 Q 120 12 30 35 L 30 145 Q 120 168 210 145 Z" fill="rgba(255,255,255,0.02)" />
                <path d="M 210 35 Q 120 12 30 35 L 30 145 Q 120 168 210 145 Z" fill="none" stroke="rgba(255,255,255,0.07)" strokeWidth="14" />
                {dtrAeroPhaseDepth > 0.01 ? (
                  <g key={`dash-${speedFactor}`}>
                    <path d="M 210 35 Q 120 12 30 35 L 30 145 Q 120 168 210 145 Z" fill="none" stroke="rgba(255,255,255,0.25)" strokeWidth="1.5" strokeDasharray="3 7" strokeDashoffset="0" transform={`translate(${-dtrAeroPhaseDepth * 2.5}, 0)`} style={{ transition: 'transform 0.3s' }}>
                      {isActive && <animate attributeName="stroke-dashoffset" from="0" to="-10" dur={`${0.6 * speedFactor}s`} repeatCount="indefinite" />}
                    </path>
                    <path d="M 210 35 Q 120 12 30 35 L 30 145 Q 120 168 210 145 Z" fill="none" stroke="rgba(255,255,255,0.25)" strokeWidth="1.5" strokeDasharray="3 7" strokeDashoffset="5" transform={`translate(${dtrAeroPhaseDepth * 2.5}, 0)`} style={{ transition: 'transform 0.3s' }}>
                      {isActive && <animate attributeName="stroke-dashoffset" from="5" to="-5" dur={`${0.6 * speedFactor}s`} repeatCount="indefinite" />}
                    </path>
                  </g>
                ) : (
                  <g key={`dash-single-${speedFactor}`}>
                    <path d="M 210 35 Q 120 12 30 35 L 30 145 Q 120 168 210 145 Z" fill="none" stroke="rgba(255,255,255,0.18)" strokeWidth="1.5" strokeDasharray={isActive ? '3 5' : '10 10'} style={{ transition: 'stroke-dasharray 0.3s' }}>
                      {isActive && <animate attributeName="stroke-dashoffset" from="0" to="-32" dur={`${0.6 * speedFactor}s`} repeatCount="indefinite" />}
                    </path>
                  </g>
                )}

                {/* Tape head block */}
                <rect x="112" y="68" width="16" height="44" rx="2" fill="rgba(255,255,255,0.06)" stroke="rgba(255,255,255,0.15)" strokeWidth="1" />

                {/* Pinch roller */}
                <circle cx="100" cy="82" r="5" fill="none" stroke="rgba(255,255,255,0.2)" strokeWidth="1.5" />

                {/* Capstan */}
                <circle cx="140" cy="98" r="4" fill="rgba(255,255,255,0.1)" stroke="rgba(255,255,255,0.2)" strokeWidth="1" />

                <ReelSVG cx={55} cy={90} r={36} style={currentStyle.id} angle={-leftAngle} />
                <ReelSVG cx={185} cy={90} r={36} style={currentStyle.id} angle={-rightAngle} />

                {/* Tape hiss particles */}
                {isPlaying && enabled && dtrTapeHiss > 0.01 && (() => {
                  const positions: { x: number; y: number }[] = [];
                  const steps = 460;
                  // Top curve: Q(120,12) from (210,35) to (30,35)
                  for (let i = 0; i <= steps; i++) {
                    const t = i / steps;
                    const mt = 1 - t;
                    const x = mt * mt * 210 + 2 * mt * t * 120 + t * t * 30;
                    const y = mt * mt * 35 + 2 * mt * t * 12 + t * t * 35;
                    positions.push({ x, y });
                  }
                  // Left side: (30,35) to (30,145)
                  for (let i = 1; i <= steps; i++) {
                    const t = i / steps;
                    positions.push({ x: 30, y: 35 + t * 110 });
                  }
                  // Bottom curve: Q(120,168) from (30,145) to (210,145)
                  for (let i = 1; i <= steps; i++) {
                    const t = i / steps;
                    const mt = 1 - t;
                    const x = mt * mt * 30 + 2 * mt * t * 120 + t * t * 210;
                    const y = mt * mt * 145 + 2 * mt * t * 168 + t * t * 145;
                    positions.push({ x, y });
                  }
                  // Right side: (210,145) to (210,35)
                  for (let i = 1; i < steps; i++) {
                    const t = i / steps;
                    positions.push({ x: 210, y: 145 - t * 110 });
                  }
                  const total = positions.length;
                  const count = Math.round(total * 0.08);
                  const step = Math.max(1, Math.floor(total / count));
                  const selected = positions.filter((_, i) => i % step === 0);
                  return selected.map((p, i) => {
                    const side = i % 2 === 0 ? -1 : 1;
                    const offsetX = Math.sin(i * 1.7) * dtrTapeHiss * 4.8;
                    const offsetY = Math.cos(i * 2.3) * dtrTapeHiss * 3.2;
                    return (
                      <g key={`${i}-${speedFactor}`}>
                        <animateMotion dur={`${1.2 * speedFactor}s`} repeatCount="indefinite"
                          path="M 210 35 Q 120 12 30 35 L 30 145 Q 120 168 210 145 Z"
                          begin={`-${(i / Math.max(1, selected.length - 1)) * 1.2 * speedFactor}s`} />
                        <circle cx={offsetX} cy={offsetY}
                          r={(0.8 + dtrTapeHiss * 1.2) * 0.75} fill="rgba(255,255,255,0.4)"
                          style={{ opacity: Math.min(0.6, dtrTapeHiss * 1.5) }} />
                      </g>
                    );
                  });
                })()}

                {/* Labels */}
                <text x="55" y="140" textAnchor="middle" fill="rgba(255,255,255,0.15)" fontSize="7" fontFamily="'Courier New', monospace">{t('supplyLabel').toUpperCase()}</text>
                <text x="185" y="140" textAnchor="middle" fill="rgba(255,255,255,0.15)" fontSize="7" fontFamily="'Courier New', monospace">{t('takeUpLabel').toUpperCase()}</text>
                <text x="120" y="170" textAnchor="middle" fill="rgba(255,255,255,0.08)" fontSize="6" fontFamily="'Courier New', monospace">{t('clickToCycle').toUpperCase()}</text>
              </svg>
            </div>
          </div>
        </div>

      </motion.div>
    </div>
  );
}
