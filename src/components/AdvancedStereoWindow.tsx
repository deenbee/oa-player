import React, { useEffect, useState, useRef } from 'react';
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

type StereoMeterFrame = {
  spectrum: number[];
  left: number[];
  right: number[];
  sampleRate: number;
};

const emptyFrame: StereoMeterFrame = {
  spectrum: new Array(512).fill(0),
  left: new Array(256).fill(0),
  right: new Array(256).fill(0),
  sampleRate: 44100
};

export default function AdvancedStereoWindow() {
  const { isLight, isLightAccent, activeSkin } = useThemeSync();
  const [language, setLanguage] = useState(() => {
    const saved = localStorage.getItem('language');
    if (saved) return saved;
    const sysLang = window.navigator.language.split('-')[0];
    return translations[sysLang] ? sysLang : 'en';
  });

  const t = (key: keyof typeof translations['en']) => translations[language]?.[key] || translations.en?.[key] || key;



  const [enabled, setEnabled] = useState(() => localStorage.getItem('advancedStereoEnabled') !== 'false');
  const [stereoEnhancement, setStereoEnhancement] = useState(() => readNumber('stereoEnhancement', 0));
  const [stereoImage, setStereoImage] = useState(() => readNumber('stereoImage', 0));
  const [stereoPhase, setStereoPhase] = useState(() => readNumber('stereoPhase', 0));
  const [stereoDelay, setStereoDelay] = useState(() => readNumber('stereoDelay', 0));
  const [stereoAmbience, setStereoAmbience] = useState(() => readNumber('stereoAmbience', 0));
  const [fakeStereo, setFakeStereo] = useState(() => localStorage.getItem('fakeStereo') === 'true');
  const [centerBassFreq, setCenterBassFreq] = useState(() => readNumber('centerBassFreq', 0));
  const visualizerCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const meterFrameRef = useRef<StereoMeterFrame>(emptyFrame);
  const spectrumHistoryRef = useRef<number[][]>([]);

  useEffect(() => {
    const handleStorage = (e: StorageEvent) => {
      if (e.key === 'language' && e.newValue) setLanguage(e.newValue);
      if (e.key === 'advancedStereoEnabled' && e.newValue !== null) setEnabled(e.newValue !== 'false');
      if (e.key === 'stereoEnhancement' && e.newValue !== null) setStereoEnhancement(parseFloat(e.newValue));
      if (e.key === 'stereoImage' && e.newValue !== null) setStereoImage(parseFloat(e.newValue));
      if (e.key === 'stereoPhase' && e.newValue !== null) setStereoPhase(parseFloat(e.newValue));
      if (e.key === 'stereoDelay' && e.newValue !== null) setStereoDelay(parseFloat(e.newValue));
      if (e.key === 'stereoAmbience' && e.newValue !== null) setStereoAmbience(parseFloat(e.newValue));
      if (e.key === 'fakeStereo' && e.newValue !== null) setFakeStereo(e.newValue === 'true');
      if (e.key === 'centerBassFreq' && e.newValue !== null) setCenterBassFreq(parseFloat(e.newValue));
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
    window.ipcRenderer.send('resize-advanced-stereo', 710, 560);
  }, []);

  useEffect(() => {
    return window.ipcRenderer.on('advanced-stereo-meter-frame', (data: StereoMeterFrame) => {
      if (!data?.spectrum || !data?.left || !data?.right) return;
      meterFrameRef.current = data;
    });
  }, []);

  useEffect(() => {
    const canvas = visualizerCanvasRef.current;
    if (!canvas) return;

    let animationFrameId: number;
    const dpr = window.devicePixelRatio || 1;
    const accent = activeSkin.accentColor;

    const drawGrid = (
      ctx: CanvasRenderingContext2D,
      x: number,
      y: number,
      width: number,
      height: number,
      rows: number,
      cols: number
    ) => {
      ctx.save();
      ctx.strokeStyle = isLight ? 'rgba(31,41,55,0.12)' : 'rgba(255,255,255,0.08)';
      ctx.lineWidth = 1;
      for (let i = 0; i <= rows; i++) {
        const yy = y + (height / rows) * i;
        ctx.beginPath();
        ctx.moveTo(x, yy);
        ctx.lineTo(x + width, yy);
        ctx.stroke();
      }
      for (let i = 0; i <= cols; i++) {
        const xx = x + (width / cols) * i;
        ctx.beginPath();
        ctx.moveTo(xx, y);
        ctx.lineTo(xx, y + height);
        ctx.stroke();
      }
      ctx.restore();
    };

    const drawLabel = (ctx: CanvasRenderingContext2D, text: string, x: number, y: number, color = 'rgba(255,255,255,0.55)') => {
      ctx.save();
      ctx.fillStyle = isLight ? 'rgba(31,41,55,0.6)' : color;
      ctx.font = '700 9px Inter, system-ui, sans-serif';
      ctx.letterSpacing = '0px';
      ctx.fillText(text, x, y);
      ctx.restore();
    };

    const draw = () => {
      const rect = canvas.getBoundingClientRect();
      const width = Math.max(1, Math.floor(rect.width));
      const height = Math.max(1, Math.floor(rect.height));

      if (canvas.width !== width * dpr || canvas.height !== height * dpr) {
        canvas.width = width * dpr;
        canvas.height = height * dpr;
      }

      const ctx = canvas.getContext('2d');
      if (!ctx) return;

      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      ctx.clearRect(0, 0, width, height);

      const frame = !enabled ? emptyFrame : meterFrameRef.current;
      const spectrum = frame.spectrum.length ? frame.spectrum : emptyFrame.spectrum;
      const left = frame.left.length ? frame.left : emptyFrame.left;
      const right = frame.right.length ? frame.right : emptyFrame.right;
      const now = performance.now() / 1000;
      const idlePulse = enabled ? (Math.sin(now * 2.2) + 1) * 0.5 : 0;

      const bg = ctx.createLinearGradient(0, 0, width, height);
      bg.addColorStop(0, isLight ? 'rgba(255,255,255,0.65)' : 'rgba(255,255,255,0.045)');
      bg.addColorStop(1, isLight ? 'rgba(243,244,246,0.5)' : 'rgba(0,0,0,0.18)');
      ctx.fillStyle = bg;
      ctx.fillRect(0, 0, width, height);

      const spectrumH = Math.floor(height * 0.52);
      const scopeY = spectrumH + 18;
      const scopeH = height - scopeY - 8;
      const scopeW = Math.floor(width * 0.48);
      const tonalX = scopeW + 16;
      const tonalW = width - tonalX - 8;

      drawGrid(ctx, 8, 20, width - 16, spectrumH - 26, 4, 5);
      drawLabel(ctx, 'SPECTRUM FFT', 10, 12);
      drawLabel(ctx, '20', 10, spectrumH - 2);
      drawLabel(ctx, '100', width * 0.28, spectrumH - 2);
      drawLabel(ctx, '1K', width * 0.55, spectrumH - 2);
      drawLabel(ctx, '20K', width - 34, spectrumH - 2);

      ctx.save();
      ctx.beginPath();
      const plotX = 8;
      const plotY = 20;
      const plotW = width - 16;
      const plotH = spectrumH - 30;

      for (let x = 0; x < plotW; x++) {
        const ratio = x / plotW;
        const logRatio = Math.pow(ratio, 2.35);
        const idx = Math.min(spectrum.length - 1, Math.floor(logRatio * spectrum.length));
        const raw = spectrum[idx] || 0;
        const magnitude = Math.max(0, Math.min(1, raw / 255));
        const y = plotY + plotH - (Math.pow(magnitude, 0.72) * plotH * 0.94 + idlePulse * 2);
        if (x === 0) ctx.moveTo(plotX + x, y);
        else ctx.lineTo(plotX + x, y);
      }

      const spectrumGradient = ctx.createLinearGradient(0, plotY, 0, plotY + plotH);
      spectrumGradient.addColorStop(0, accent);
      spectrumGradient.addColorStop(1, 'rgba(255,255,255,0.12)');
      ctx.strokeStyle = spectrumGradient;
      ctx.lineWidth = 2;
      ctx.shadowColor = accent;
      ctx.shadowBlur = 10;
      ctx.stroke();

      ctx.lineTo(plotX + plotW, plotY + plotH);
      ctx.lineTo(plotX, plotY + plotH);
      ctx.closePath();
      ctx.globalAlpha = 0.18;
      ctx.fillStyle = accent;
      ctx.fill();
      ctx.restore();

      const bands = [
        { start: 2, end: 10 },
        { start: 10, end: 42 },
        { start: 42, end: 150 },
        { start: 150, end: spectrum.length - 1 }
      ];
      const balance = bands.map(band => {
        let sum = 0;
        let count = 0;
        for (let i = band.start; i <= band.end; i++) {
          sum += spectrum[i] || 0;
          count += 1;
        }
        return count ? sum / count / 255 : 0;
      });

      drawLabel(ctx, 'VECTOR', 10, scopeY - 6);
      ctx.save();
      ctx.translate(8 + scopeW / 2, scopeY + scopeH / 2);
      const radius = Math.min(scopeW, scopeH) * 0.43;
      ctx.strokeStyle = isLight ? 'rgba(31,41,55,0.14)' : 'rgba(255,255,255,0.1)';
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.arc(0, 0, radius, 0, Math.PI * 2);
      ctx.stroke();
      ctx.beginPath();
      ctx.moveTo(-radius, 0);
      ctx.lineTo(radius, 0);
      ctx.moveTo(0, -radius);
      ctx.lineTo(0, radius);
      ctx.moveTo(-radius * 0.7, radius * 0.7);
      ctx.lineTo(radius * 0.7, -radius * 0.7);
      ctx.moveTo(-radius * 0.7, -radius * 0.7);
      ctx.lineTo(radius * 0.7, radius * 0.7);
      ctx.stroke();

      ctx.beginPath();
      const scopeLen = Math.min(left.length, right.length);
      for (let i = 0; i < scopeLen; i++) {
        const l = Math.max(-1, Math.min(1, left[i] || 0));
        const r = Math.max(-1, Math.min(1, right[i] || 0));
        const x = ((l - r) * 0.72) * radius;
        const y = (-(l + r) * 0.52) * radius;
        if (i === 0) ctx.moveTo(x, y);
        else ctx.lineTo(x, y);
      }
      ctx.strokeStyle = accent;
      ctx.lineWidth = 1.5;
      ctx.shadowColor = accent;
      ctx.shadowBlur = 9;
      ctx.stroke();
      ctx.restore();

      drawLabel(ctx, 'TONAL BALANCE', tonalX, scopeY - 6);
      const bandLabels = ['LOW', 'LM', 'HM', 'AIR'];
      balance.forEach((value, index) => {
        const y = scopeY + index * 24;
        const barW = tonalW - 30;
        ctx.fillStyle = isLight ? 'rgba(31,41,55,0.09)' : 'rgba(255,255,255,0.07)';
        ctx.fillRect(tonalX, y, barW, 8);
        ctx.fillStyle = 'rgba(255,255,255,0.16)';
        ctx.fillRect(tonalX + barW * 0.24, y - 2, barW * 0.52, 12);
        ctx.fillStyle = accent;
        ctx.fillRect(tonalX, y, Math.max(2, barW * Math.pow(value, 0.72)), 8);
        drawLabel(ctx, bandLabels[index], tonalX + barW + 6, y + 8);
      });

      const history = spectrumHistoryRef.current;
      const historyBins = [6, 16, 34, 68, 128, 220, 340, 480].map(i => Math.min(spectrum.length - 1, i));
      history.push(historyBins.map(i => spectrum[i] || 0));
      if (history.length > 34) history.shift();

      drawLabel(ctx, 'CASCADE', tonalX, scopeY + 112);
      const cellW = Math.max(3, tonalW / historyBins.length);
      const cellH = 3;
      history.forEach((row: any, rowIndex: any) => {
        row.forEach((value: any, colIndex: any) => {
          const intensity = value / 255;
          const hue = 215 - intensity * 165;
          ctx.fillStyle = `hsla(${hue}, 92%, ${38 + intensity * 28}%, ${0.28 + intensity * 0.58})`;
          ctx.fillRect(tonalX + colIndex * cellW, scopeY + 119 + rowIndex * cellH, cellW - 1, cellH - 1);
        });
      });

      animationFrameId = requestAnimationFrame(draw);
    };

    draw();

    return () => cancelAnimationFrame(animationFrameId);
  }, [activeSkin.accentColor, isLight, enabled]);

  const writeNumber = (key: string, value: number, setter: (value: number) => void) => {
    setter(value);
    localStorage.setItem(key, value.toString());
  };

  const writeBool = (key: string, value: boolean, setter: (value: boolean) => void) => {
    setter(value);
    localStorage.setItem(key, value.toString());
  };

  const toggleEnabled = () => {
    const next = !enabled;
    setEnabled(next);
    localStorage.setItem('advancedStereoEnabled', next.toString());
  };

  const handleReset = () => {
    writeNumber('stereoEnhancement', 0, setStereoEnhancement);
    writeNumber('stereoImage', 0, setStereoImage);
    writeNumber('stereoPhase', 0, setStereoPhase);
    writeNumber('stereoDelay', 0, setStereoDelay);
    writeNumber('stereoAmbience', 0, setStereoAmbience);
    writeBool('fakeStereo', false, setFakeStereo);
    writeNumber('centerBassFreq', 0, setCenterBassFreq);
    setEnabled(false);
    localStorage.setItem('advancedStereoEnabled', 'false');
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
            <h2 style={{ fontSize: '12px', fontWeight: 900, letterSpacing: '0.08em' }}>{t('advancedStereo').toUpperCase()}</h2>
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
            <button onClick={() => window.ipcRenderer.send('close-advanced-stereo')} className="control-btn"><X size={16} /></button>
          </div>
        </div>

        <div style={{ display: 'flex', gap: '14px', padding: '14px', background: 'rgba(0,0,0,0.16)', borderRadius: '8px', border: '1px solid rgba(255,255,255,0.05)', flex: 1, overflow: 'hidden' }}>
          <div style={{ width: '300px', minWidth: '300px', display: 'flex', flexDirection: 'column', gap: '14px', overflow: 'hidden', paddingRight: '2px' }}>
            {slider(t('stereoBoost'), stereoEnhancement, `${(1 + stereoEnhancement / 100).toFixed(2)}x`, 0, 100, 1, 'stereoEnhancement', setStereoEnhancement, 0)}
            {slider(t('stereoImage'), stereoImage, stereoImage === 0 ? t('normalLabel') : stereoImage < 0 ? `${t('narrowLabel')} ${Math.round(Math.abs(stereoImage))}` : `${t('wideLabel')} ${Math.round(stereoImage)}`, -100, 100, 1, 'stereoImage', setStereoImage, 0)}
            {slider(t('stereoPhase'), stereoPhase, stereoPhase === 0 ? '0 ms' : stereoPhase < 0 ? `${t('leftLabel')} ${Math.abs(stereoPhase * 40).toFixed(1)} ms` : `${t('rightLabel')} ${(stereoPhase * 40).toFixed(1)} ms`, -40, 40, 0.05, 'stereoPhase', setStereoPhase, 0)}
            {slider(t('stereoDelay'), stereoDelay, stereoDelay === 0 ? t('offLabel') : stereoDelay < 0 ? `${t('leftLabel')} ${Math.round(Math.abs(stereoDelay * 1000))} us` : `${t('rightLabel')} ${Math.round(stereoDelay * 1000)} us`, -30, 30, 0.1, 'stereoDelay', setStereoDelay, 0)}
            {slider(t('stereoAmbience'), stereoAmbience, `${Math.round(stereoAmbience)}%`, 0, 100, 1, 'stereoAmbience', setStereoAmbience, 0)}

            <button
              onClick={() => writeBool('fakeStereo', !fakeStereo, setFakeStereo)}
              className={`secondary-btn ${fakeStereo ? 'active' : ''}`}
              style={{
                justifyContent: 'space-between',
                fontSize: '10px',
                fontWeight: 900,
                padding: '8px 10px',
                borderRadius: '6px',
                background: fakeStereo ? 'var(--accent)' : 'rgba(255,255,255,0.06)',
                color: fakeStereo ? 'var(--text-on-accent)' : 'var(--text-main)'
              }}
            >
              <span>{t('fakeStereo').toUpperCase()}</span>
              <span>{fakeStereo ? t('onLabel') : t('offLabel')}</span>
            </button>

            {slider(t('centerBass'), centerBassFreq, centerBassFreq === 0 ? t('offLabel') : `${centerBassFreq} Hz`, 0, 300, 5, 'centerBassFreq', setCenterBassFreq, 0)}

            <div style={{ display: 'flex', justifyContent: 'flex-end', marginTop: '2px' }}>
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

          <div style={{ flex: 1, minWidth: 0, borderRadius: '8px', border: '1px solid rgba(255,255,255,0.06)', overflow: 'hidden', position: 'relative', background: isLight ? 'rgba(255,255,255,0.5)' : 'rgba(0,0,0,0.18)' }}>
            <canvas
              ref={visualizerCanvasRef}
              style={{ width: '100%', height: '100%', display: 'block' }}
            />
            <div style={{ position: 'absolute', right: '10px', top: '8px', fontSize: '8px', fontWeight: 900, letterSpacing: '0.12em', color: 'var(--accent)', opacity: 0.75, pointerEvents: 'none' }}>
              INSIGHT
            </div>
          </div>
        </div>
      </motion.div>
    </div>
  );
}

