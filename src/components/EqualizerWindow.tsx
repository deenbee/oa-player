import React, { useEffect, useState, useRef, useMemo } from 'react';
import { useThemeSync } from '../hooks/useThemeSync';
import { motion } from 'framer-motion';
import { Sliders, Power, X, ChevronLeft, ChevronRight } from 'lucide-react';
import { translations } from '../translations';
import { EqMode, EQ_FREQUENCIES, EQ_PRESETS, formatEqFrequency, resampleEqGains } from '../utils/eqUtils';

export default function EqualizerWindow() {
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

  const [eqMode, setEqMode] = useState<EqMode>(() => {
    const saved = localStorage.getItem('eqMode');
    return saved ? parseInt(saved) as EqMode : 10;
  });

  const [eqGains, setEqGains] = useState<number[]>(() => {
    const saved = localStorage.getItem('eqGains');
    return saved ? JSON.parse(saved) : new Array(10).fill(0);
  });

  const [eqEnabled, setEqEnabled] = useState(() => localStorage.getItem('eqEnabled') === 'true');
  const [selectedEqPreset, setSelectedEqPreset] = useState('flat');
  const [tooltipBand, setTooltipBand] = useState<number | null>(null);
  const tooltipTimeoutRef = useRef<any>(null);
  const sliderRefs = useRef<(HTMLDivElement | null)[]>([]);

  const showTooltip = (i: number, value: number) => {
    setTooltipBand(i);
    if (tooltipTimeoutRef.current) clearTimeout(tooltipTimeoutRef.current);
    tooltipTimeoutRef.current = setTimeout(() => setTooltipBand(null), 1200);
  };

  const hideTooltip = () => {
    if (tooltipTimeoutRef.current) clearTimeout(tooltipTimeoutRef.current);
    tooltipTimeoutRef.current = setTimeout(() => setTooltipBand(null), 300);
  };

  useEffect(() => {
    const handleStorage = (e: StorageEvent) => {
      if (e.key === 'language' && e.newValue) setLanguage(e.newValue);
      if (e.key === 'eqMode' && e.newValue) setEqMode(parseInt(e.newValue) as EqMode);
      if (e.key === 'eqGains' && e.newValue) setEqGains(JSON.parse(e.newValue));
      if (e.key === 'eqEnabled' && e.newValue) setEqEnabled(e.newValue === 'true');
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
    const width = eqMode === 10 ? 430 : eqMode === 16 ? 620 : 1040;
    window.ipcRenderer.send('resize-equalizer', width + 60, 500); // Padding for shadows and reset button
  }, [eqMode]);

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
          width: eqMode === 10 ? '430px' : eqMode === 16 ? '620px' : '1040px',
          margin: 0,
          display: 'block',
          position: 'relative',
          zIndex: 100,
          transition: 'width 0.3s ease',
          boxShadow: '0 8px 32px rgba(0, 0, 0, 0.10)',
          overflow: 'hidden'
        }}
      >
        <div className="settings-header" style={{ WebkitAppRegion: 'drag', position: 'relative', zIndex: 50, userSelect: 'none', WebkitUserSelect: 'none' } as any}>
          <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
            <Sliders size={14} style={{ color: 'var(--accent)' }} />
            <h2 style={{ fontSize: '13px', fontWeight: 800, letterSpacing: '0.05em' }}>{t('equalizer').toUpperCase()}</h2>
          </div>
          <div style={{ display: 'flex', gap: '8px', WebkitAppRegion: 'no-drag' } as any}>
            <button
              onClick={() => {
                const newState = !eqEnabled;
                setEqEnabled(newState);
                localStorage.setItem('eqEnabled', newState.toString());
              }}
              className={`secondary-btn ${eqEnabled ? 'active' : ''}`}
              style={{
                background: eqEnabled ? 'var(--accent)' : isLight ? 'rgba(31,41,55,0.18)' : 'rgba(255,255,255,0.05)',
                color: eqEnabled ? 'var(--text-main)' : 'var(--text-disabled)',
                opacity: 1
              }}
            >
              <Power size={14} />
            </button>
            <button onClick={() => window.ipcRenderer.send('close-equalizer')} className="control-btn"><X size={16} /></button>
          </div>
        </div>

        <div style={{ marginTop: '14px' }}>
          <div style={{ display: 'flex', gap: '4px', marginBottom: '10px' }}>
            {([10, 16, 32] as EqMode[]).map(mode => (
              <button
                key={mode}
                onClick={() => {
                  setEqMode(mode);
                  const newGains = resampleEqGains(eqGains, eqMode, mode);
                  setEqGains(newGains);
                  localStorage.setItem('eqMode', mode.toString());
                  localStorage.setItem('eqGains', JSON.stringify(newGains));
                }}
                className="secondary-btn"
                style={{
                  flex: 1,
                  justifyContent: 'center',
                  background: eqMode === mode ? 'var(--accent)' : 'rgba(255,255,255,0.03)',
                  color: eqMode === mode ? 'var(--text-on-accent)' : 'var(--text-main)',
                  fontSize: '9px',
                  fontWeight: 900,
                  padding: '6px',
                  borderRadius: '4px'
                }}
              >
                {mode} BANDAS
              </button>
            ))}
          </div>

          <div style={{ padding: '16px 20px', background: 'rgba(0,0,0,0.2)', borderRadius: '12px', border: '1px solid rgba(255,255,255,0.05)', overflow: 'hidden' }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', height: '150px', alignItems: 'flex-end', gap: '8px', width: '100%' }}>
              {EQ_FREQUENCIES[eqMode].map((freq, i) => (
                <div key={i} style={{ flex: 1, display: 'flex', flexDirection: 'column', alignItems: 'center', gap: '10px', height: '100%' }}>
                  <div ref={el => sliderRefs.current[i] = el} style={{ position: 'relative', flex: 1, width: '22px', background: 'transparent', borderRadius: '2px', display: 'flex', justifyContent: 'center', overflow: 'visible' }}>
                    <input
                      className="eq-band-slider"
                      type="range"
                      min="-12"
                      max="12"
                      step="0.1"
                      value={eqGains[i] ?? 0}
                      onContextMenu={(e) => {
                        e.preventDefault();
                        const newGains = [...eqGains];
                        newGains[i] = 0;
                        setEqGains(newGains);
                        localStorage.setItem('eqGains', JSON.stringify(newGains));
                      }}
                      onChange={(e) => {
                        const val = parseFloat(e.target.value);
                        const newGains = [...eqGains];
                        newGains[i] = val;
                        setEqGains(newGains);
                        localStorage.setItem('eqGains', JSON.stringify(newGains));
                        showTooltip(i, val);
                      }}
                      onPointerDown={() => showTooltip(i, eqGains[i] ?? 0)}
                      onPointerUp={() => hideTooltip()}
                      onPointerLeave={() => hideTooltip()}
                      style={{
                        width: '150px',
                        position: 'absolute',
                        top: '50%',
                        left: '50%',
                        transform: 'translate(-50%, -50%) rotate(-90deg)',
                        cursor: 'pointer',
                        zIndex: 3,
                        outline: 'none'
                      }}
                    />
                    {tooltipBand === i && (
                      <div className="eq-tooltip" style={{
                        position: 'absolute',
                        top: '-14px',
                        left: '50%',
                        transform: 'translateX(-50%)',
                        zIndex: 10,
                        pointerEvents: 'none'
                      }}>
                        {eqGains[i] != null ? (eqGains[i] > 0 ? '+' : '') + eqGains[i].toFixed(1) + ' dB' : '0.0 dB'}
                      </div>
                    )}
                  </div>
                  <span style={{ fontSize: '8px', opacity: 0.4, fontWeight: 'bold' }}>
                    {formatEqFrequency(EQ_FREQUENCIES[eqMode][i])}
                  </span>
                </div>
              ))}
            </div>
          </div>

          <div className="setting-row" style={{ marginTop: '14px' }}>
            <span className="setting-label" style={{ fontSize: '9px', fontWeight: 800, opacity: 0.5, marginBottom: '6px', display: 'block' }}>{t('presets').toUpperCase()}</span>
            <div className="select-cycle-control">
              <select
                value={selectedEqPreset}
                onChange={(e) => {
                  const presetId = e.target.value;
                  setSelectedEqPreset(presetId);
                  const newGains = resampleEqGains(EQ_PRESETS[presetId], 10, eqMode);
                  setEqGains(newGains);
                  localStorage.setItem('eqGains', JSON.stringify(newGains));
                }}
                className="settings-select"
                style={{ width: '130px', flex: 'none' }}
              >
                <option value="flat">{t('presetFlat')}</option>
                <option value="pop">{t('presetPop')}</option>
                <option value="rock">{t('presetRock')}</option>
                <option value="jazz">{t('presetJazz')}</option>
                <option value="classical">{t('presetClassical')}</option>
                <option value="dance">{t('presetDance')}</option>
                <option value="electronic">{t('presetElectronic')}</option>
                <option value="bassBoost">{t('presetBassBoost')}</option>
                <option value="trebleBoost">{t('presetTrebleBoost')}</option>
                <option value="vocal">{t('presetVocal')}</option>
                <option value="techno">{t('presetTechno')}</option>
                <option value="house">{t('presetHouse')}</option>
                <option value="disco">{t('presetDisco')}</option>
                <option value="vaporwave">{t('presetVaporwave')}</option>
                <option value="chill">{t('presetChill')}</option>
              </select>
              <div className="select-cycle-buttons">
                <button
                  type="button"
                  className="select-cycle-btn"
                  onClick={() => {
                    const options = [
                      'flat','pop','rock','jazz','classical',
                      'dance','electronic','bassBoost','trebleBoost','vocal',
                      'techno','house','disco','vaporwave','chill'
                    ];
                    const idx = options.indexOf(selectedEqPreset);
                    const prev = options[(idx - 1 + options.length) % options.length];
                    setSelectedEqPreset(prev);
                    const newGains = resampleEqGains(EQ_PRESETS[prev], 10, eqMode);
                    setEqGains(newGains);
                    localStorage.setItem('eqGains', JSON.stringify(newGains));
                  }}
                >
                  <ChevronLeft size={13} />
                </button>
                <button
                  type="button"
                  className="select-cycle-btn"
                  onClick={() => {
                    const options = [
                      'flat','pop','rock','jazz','classical',
                      'dance','electronic','bassBoost','trebleBoost','vocal',
                      'techno','house','disco','vaporwave','chill'
                    ];
                    const idx = options.indexOf(selectedEqPreset);
                    const next = options[(idx + 1) % options.length];
                    setSelectedEqPreset(next);
                    const newGains = resampleEqGains(EQ_PRESETS[next], 10, eqMode);
                    setEqGains(newGains);
                    localStorage.setItem('eqGains', JSON.stringify(newGains));
                  }}
                >
                  <ChevronRight size={13} />
                </button>
              </div>
            </div>
          </div>

          <div style={{ marginTop: '16px', display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
            <button
              onClick={() => {
                const reset = new Array(EQ_FREQUENCIES[eqMode].length).fill(0);
                setEqGains(reset);
                setSelectedEqPreset('flat');
                localStorage.setItem('eqGains', JSON.stringify(reset));
              }}
              className="secondary-btn"
              style={{ fontSize: '10px', padding: '4px 12px', borderRadius: '4px', background: 'rgba(255,255,255,0.05)' }}
            >
              {t('reset').toUpperCase()}
            </button>
            <div style={{ fontSize: '9px', opacity: 0.3, fontWeight: 800 }}>{eqMode} {t('bands').toUpperCase()}</div>
          </div>
        </div>
      </motion.div>
    </div>
  );
}
