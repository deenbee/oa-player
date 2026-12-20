import { useEffect, useState, useMemo } from 'react';
import { skinPresets } from '../skin_colors';

const hexToRgba = (hex: string, alpha: number) => {
  const r = parseInt(hex.slice(1, 3), 16);
  const g = parseInt(hex.slice(3, 5), 16);
  const b = parseInt(hex.slice(5, 7), 16);
  return `rgba(${r}, ${g}, ${b}, ${alpha})`;
};

const hexToRgb = (hex: string) => {
  const r = parseInt(hex.slice(1, 3), 16);
  const g = parseInt(hex.slice(3, 5), 16);
  const b = parseInt(hex.slice(5, 7), 16);
  return { r, g, b };
};

const parseColorToRgb = (color: string) => {
  if (color.startsWith('#')) {
    return hexToRgb(color);
  }
  const match = color.match(/rgba?\((\d+),\s*(\d+),\s*(\d+)/);
  if (match) {
    return { r: parseInt(match[1]), g: parseInt(match[2]), b: parseInt(match[3]) };
  }
  return { r: 255, g: 255, b: 255 };
};

export function useThemeSync() {
  const [selectedSkinPresetId, setSelectedSkinPresetId] = useState(() => {
    return localStorage.getItem('selectedSkinPresetId') || 'dark-orange';
  });

  const [opacity, setOpacity] = useState(() => {
    const saved = localStorage.getItem('opacity');
    return saved ? parseFloat(saved) : 0.95;
  });

  const activeSkin = useMemo(() => {
    return skinPresets.find(s => s.id === selectedSkinPresetId) || skinPresets[0];
  }, [selectedSkinPresetId]);

  const isLight = useMemo(() => {
    if (!activeSkin.background.startsWith('#')) return false;
    const { r, g, b } = hexToRgb(activeSkin.background);
    const brightness = (r * 299 + g * 587 + b * 114) / 1000;
    return brightness > 160;
  }, [activeSkin.background]);

  const isLightAccent = useMemo(() => {
    const hex = activeSkin.accentColor.replace('#', '');
    if (hex.length !== 6) return false;
    const { r, g, b } = hexToRgb(activeSkin.accentColor);
    const brightness = (r * 299 + g * 587 + b * 114) / 1000;
    return brightness > 180;
  }, [activeSkin.accentColor]);

  // Sync state from other windows via localStorage events
  useEffect(() => {
    const handleStorage = (e: StorageEvent) => {
      if (e.key === 'selectedSkinPresetId' && e.newValue) {
        setSelectedSkinPresetId(e.newValue);
      }
      if (e.key === 'opacity' && e.newValue) {
        setOpacity(parseFloat(e.newValue));
      }
      if (e.key === 'sliderThumbDesign' && e.newValue) {
        document.documentElement.setAttribute('data-thumb', e.newValue);
      }
    };
    window.addEventListener('storage', handleStorage);
    return () => window.removeEventListener('storage', handleStorage);
  }, []);

  // Apply to DOM
  useEffect(() => {
    const root = document.documentElement;
    root.style.setProperty('--bg-main', hexToRgba(activeSkin.background, opacity));
    root.style.setProperty('--bg-card', activeSkin.bgCard);
    root.style.setProperty('--text-main', activeSkin.textMain);
    root.style.setProperty('--text-dim', activeSkin.textDim);
    root.style.setProperty('--text-on-accent', activeSkin.textOnAccent);
    root.style.setProperty('--text-disabled', activeSkin.textDisabled);
    root.style.setProperty('--border', activeSkin.border);
    root.style.setProperty('--accent', activeSkin.accentColor);
    
    const { r, g, b } = hexToRgb(activeSkin.accentColor);
    root.style.setProperty('--accent-glow', `rgba(${r}, ${g}, ${b}, 0.3)`);
    root.style.setProperty('--eq-meter', `rgba(${r}, ${g}, ${b}, 0.35)`);
    
    root.style.setProperty('--bar-fill', activeSkin.barFill);
    root.style.setProperty('--bar-fill-disabled', activeSkin.barFillDisabled);
    root.style.setProperty('--btn-bg', activeSkin.buttonBg);
    const barRgb = parseColorToRgb(activeSkin.barFill);
    root.style.setProperty('--bar-fill-glow', `rgba(${barRgb.r}, ${barRgb.g}, ${barRgb.b}, 0.3)`);
    
    root.style.setProperty('--slider-track', isLight ? 'rgba(0, 0, 0, 0.1)' : 'rgba(255, 255, 255, 0.1)');
    root.style.setProperty('--bar-track', isLight ? 'rgba(0, 0, 0, 0.08)' : 'rgba(255, 255, 255, 0.08)');
    root.style.setProperty('--eq-slider-track', isLight ? 'rgba(31, 41, 55, 0.28)' : 'rgba(255, 255, 255, 0.22)');
    
    // Slider thumb design
    const savedThumb = localStorage.getItem('sliderThumbDesign') || 'default';
    root.setAttribute('data-thumb', savedThumb);
  }, [activeSkin, opacity, isLight]);

  return { activeSkin, selectedSkinPresetId, opacity, isLight, isLightAccent };
}
