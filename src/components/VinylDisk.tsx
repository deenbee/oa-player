import React, { useState } from 'react';
import { motion } from 'framer-motion';
import { translations } from '../translations';

export type VinylDesign = 'classic' | 'rasta' | 'synthwave' | 'metal' | 'nature' | 'chiptune';

interface VinylDiskProps {
  vinylControls: any;
  design: VinylDesign;
  onCycleDesign: () => void;
  /** Brazo opcional, fijo por encima del disco que gira. */
  arm?: React.ReactNode;
}

export const VinylDisk: React.FC<VinylDiskProps> = ({
  vinylControls,
  design,
  onCycleDesign,
  arm,
}) => {
  const [language] = useState(() => {
    const saved = localStorage.getItem('language');
    return saved || window.navigator.language.split('-')[0] || 'en';
  });
  const t = (key: string) => (translations as any)[language]?.[key] || (translations as any)['en']?.[key] || key;
  const handleContextMenu = (e: React.MouseEvent) => {
    e.preventDefault();
    e.stopPropagation();
    // Cycle style on right click
    onCycleDesign();
  };

  const renderLabelContent = () => {
    switch (design) {
      case 'rasta':
        return (
          <svg viewBox="0 0 80 80" className="vinyl-label-svg" fill="none" xmlns="http://www.w3.org/2000/svg">
            <circle cx="40" cy="40" r="38" fill="#16a34a" />
            <circle cx="40" cy="40" r="26" fill="#facc15" />
            <circle cx="40" cy="40" r="14" fill="#dc2626" />
            {/* Small palm tree silhouette in the red center */}
            <path d="M40 26 C 40 22, 36 20, 33 20" stroke="#141414" strokeWidth="1" strokeLinecap="round" />
            <path d="M40 26 C 41 22, 45 20, 47 20" stroke="#141414" strokeWidth="1" strokeLinecap="round" />
            <path d="M40 26 L40 33" stroke="#141414" strokeWidth="1.2" strokeLinecap="round" />
          </svg>
        );
      case 'synthwave':
        return (
          <svg viewBox="0 0 80 80" className="vinyl-label-svg" fill="none" xmlns="http://www.w3.org/2000/svg">
            <defs>
              <linearGradient id="synth-grad-vinyl" x1="0" y1="0" x2="0" y2="1">
                <stop offset="0%" stopColor="#090514" />
                <stop offset="100%" stopColor="#1a0f30" />
              </linearGradient>
              <linearGradient id="sun-grad-vinyl" x1="0" y1="0" x2="0" y2="1">
                <stop offset="0%" stopColor="#ff007f" />
                <stop offset="100%" stopColor="#ffeb3b" />
              </linearGradient>
            </defs>
            <circle cx="40" cy="40" r="38" fill="url(#synth-grad-vinyl)" />
            {/* Sun */}
            <circle cx="40" cy="35" r="14" fill="url(#sun-grad-vinyl)" />
            {/* Sun scanlines */}
            <line x1="24" y1="28" x2="56" y2="28" stroke="#1a0f30" strokeWidth="1.2" />
            <line x1="24" y1="33" x2="56" y2="33" stroke="#1a0f30" strokeWidth="1.2" />
            <line x1="24" y1="39" x2="56" y2="39" stroke="#1a0f30" strokeWidth="1.5" />
            {/* Neon grid lines */}
            <g stroke="#00f2ff" strokeWidth="0.5" opacity="0.8">
              <line x1="40" y1="46" x2="40" y2="78" />
              <line x1="40" y1="46" x2="22" y2="78" />
              <line x1="40" y1="46" x2="58" y2="78" />
              <line x1="40" y1="46" x2="6" y2="70" />
              <line x1="40" y1="46" x2="74" y2="70" />
              <line x1="14" y1="54" x2="66" y2="54" />
              <line x1="9" y1="62" x2="71" y2="62" />
              <line x1="4" y1="70" x2="76" y2="70" />
            </g>
          </svg>
        );
      case 'metal':
        return (
          <svg viewBox="0 0 80 80" className="vinyl-label-svg" fill="none" xmlns="http://www.w3.org/2000/svg">
            <defs>
              <linearGradient id="metal-grad-vinyl" x1="0" y1="0" x2="1" y2="1">
                <stop offset="0%" stopColor="#1e293b" />
                <stop offset="50%" stopColor="#111827" />
                <stop offset="100%" stopColor="#030712" />
              </linearGradient>
            </defs>
            <circle cx="40" cy="40" r="38" fill="url(#metal-grad-vinyl)" />
            {/* Lightning bolt */}
            <path d="M43 14 L32 38 L41 38 L29 64 L50 34 L41 34 Z" fill="rgba(239, 68, 68, 0.2)" stroke="#ef4444" strokeWidth="1.2" strokeLinejoin="round" />
          </svg>
        );
      case 'nature':
        return (
          <svg viewBox="0 0 80 80" className="vinyl-label-svg" fill="none" xmlns="http://www.w3.org/2000/svg">
            <defs>
              <linearGradient id="nature-grad-vinyl" x1="0" y1="0" x2="0" y2="1">
                <stop offset="0%" stopColor="#bae6fd" />
                <stop offset="100%" stopColor="#fef3c7" />
              </linearGradient>
            </defs>
            <circle cx="40" cy="40" r="38" fill="url(#nature-grad-vinyl)" />
            {/* Sun */}
            <circle cx="40" cy="38" r="8" fill="#fed7aa" opacity="0.8" />
            {/* Mountain silhouettes */}
            <path d="M12 60 L32 36 L54 60 Z" fill="#94a3b8" opacity="0.6" />
            <path d="M30 60 L52 30 L72 60 Z" fill="#64748b" opacity="0.8" />
            {/* Birds */}
            <path d="M22 26 Q 24 24 26 26 Q 28 24 30 26" stroke="#475569" strokeWidth="0.6" strokeLinecap="round" fill="none" />
            <path d="M50 23 Q 52 21 54 23 Q 56 21 58 23" stroke="#475569" strokeWidth="0.5" strokeLinecap="round" fill="none" />
          </svg>
        );
      case 'chiptune':
        return (
          <svg viewBox="0 0 80 80" className="vinyl-label-svg" fill="none" xmlns="http://www.w3.org/2000/svg">
            <circle cx="40" cy="40" r="38" fill="#8bac0f" stroke="#306230" strokeWidth="1" />
            <circle cx="40" cy="40" r="32" stroke="#306230" strokeWidth="0.8" strokeDasharray="2 2" opacity="0.4" />
            {/* Pixel Heart in center */}
            <path d="
              M30,26 h4 v2 h-4 z M38,26 h4 v2 h-4 z
              M28,28 h8 v2 h-8 z M36,28 h8 v2 h-8 z
              M28,30 h16 v2 h-16 z
              M28,32 h16 v2 h-16 z
              M30,34 h12 v2 h-12 z
              M32,36 h8 v2 h-8 z
              M34,38 h4 v2 h-4 z
            " fill="#0f380f" transform="translate(4, 4)" />
          </svg>
        );
      case 'classic':
      default:
        return null;
    }
  };

  return (
    <div 
      className="vinyl-player"
      onContextMenu={handleContextMenu}
      title={t('vinylRightClickHint')}
    >
      <motion.div
        className="vinyl-disk"
        animate={vinylControls}
      >
        <div className={`vinyl-label design-${design}`}>
          {renderLabelContent()}
        </div>
      </motion.div>
      {arm}
    </div>
  );
};
