import React from 'react'
import { motion, AnimatePresence } from 'framer-motion'

interface CassetteType {
  id: string;
  nameKey: string;
  descKey: string;
  color: string;
  glow: string;
  accent: string;
}

const CASSETTE_TYPES: CassetteType[] = [
  { 
    id: 'type1', 
    nameKey: 'cassetteType1', 
    descKey: 'descType1', 
    color: '#450a0a', 
    glow: 'rgba(239, 68, 68, 0.3)',
    accent: '#ef4444' 
  },
  { 
    id: 'type2', 
    nameKey: 'cassetteType2', 
    descKey: 'descType2', 
    color: '#1a1a1a', 
    glow: 'rgba(0, 150, 255, 0.4)',
    accent: '#0096ff' 
  },
  { 
    id: 'type4', 
    nameKey: 'cassetteType4', 
    descKey: 'descType4', 
    color: '#0a0a0a', 
    glow: 'rgba(212, 175, 55, 0.5)',
    accent: '#d4af37' 
  },
  { 
    id: 'worn', 
    nameKey: 'cassetteWorn', 
    descKey: 'descWorn', 
    color: '#3d2b1f', 
    glow: 'rgba(205, 133, 63, 0.4)',
    accent: '#cd853f' 
  },
];

export const CassetteSelector = ({ t, selectedId, onSelect }: { t: (key: string) => string, selectedId: string, onSelect: (id: string) => void }) => {
  const selectedType = CASSETTE_TYPES.find(c => c.id === selectedId) || CASSETTE_TYPES[0];

  const renderCassetteIcon = (id: string, isActive: boolean) => {
    const type = CASSETTE_TYPES.find(t => t.id === id)!;
    const strokeColor = isActive ? type.accent : 'rgba(255,255,255,0.3)';
    
    return (
      <svg width="32" height="32" viewBox="0 0 24 24" fill="none" xmlns="http://www.w3.org/2000/svg">
        {/* Cassette Shell */}
        <rect x="2" y="5" width="20" height="14" rx="2" stroke={strokeColor} strokeWidth="1.5" />
        {/* Reels Area */}
        <rect x="5" y="9" width="14" height="6" rx="1" stroke={strokeColor} strokeWidth="1" strokeDasharray="1 1" />
        {/* Reels */}
        <circle cx="8" cy="12" r="2.5" stroke={strokeColor} strokeWidth="1.2" />
        <circle cx="16" cy="12" r="2.5" stroke={strokeColor} strokeWidth="1.2" />
        {/* Tape path bottom */}
        <path d="M7 19L9 16H15L17 19" stroke={strokeColor} strokeWidth="1" />
      </svg>
    );
  };

  return (
    <div className="cassette-selector" style={{
      display: 'flex',
      flexDirection: 'column',
      gap: '16px',
      padding: '12px',
      background: 'rgba(0,0,0,0.12)',
      borderRadius: '14px',
      border: '1px solid rgba(255,255,255,0.05)',
      boxShadow: 'inset 0 1px 1px rgba(255,255,255,0.05)',
      marginTop: '12px',
      width: '100%',
      maxWidth: '100%',
      overflow: 'hidden',
      boxSizing: 'border-box'
    }}>
      <div style={{ 
        display: 'grid', 
        gridTemplateColumns: 'repeat(4, 1fr)', 
        gap: '10px',
        padding: '4px'
      }}>
        {CASSETTE_TYPES.map((type) => {
          const isActive = selectedId === type.id;
          return (
            <div key={type.id} style={{ position: 'relative', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
              <motion.button
                onClick={() => onSelect(type.id)}
                whileHover={{ scale: 1.05, y: -2 }}
                whileTap={{ scale: 0.95 }}
                style={{
                  width: '100%',
                  height: '54px',
                  borderRadius: '10px',
                  background: type.color,
                  border: isActive ? `1px solid ${type.accent}` : '1px solid rgba(255,255,255,0.1)',
                  cursor: 'pointer',
                  position: 'relative',
                  zIndex: 2,
                  boxShadow: isActive 
                    ? `0 0 20px ${type.glow}, inset 0 2px 4px rgba(255,255,255,0.1)` 
                    : '0 4px 8px rgba(0,0,0,0.3)',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  outline: 'none',
                  padding: 0,
                  transition: 'border-color 0.3s ease'
                }}
              >
                {renderCassetteIcon(type.id, isActive)}

                {/* Surface reflection */}
                <div style={{
                  position: 'absolute',
                  top: '5%',
                  left: '5%',
                  right: '5%',
                  height: '10%',
                  background: 'linear-gradient(to bottom, rgba(255,255,255,0.1), transparent)',
                  borderRadius: '4px',
                  pointerEvents: 'none'
                }} />
              </motion.button>
              
              {isActive && (
                <motion.div
                  layoutId="active-ring-cassette"
                  style={{
                    position: 'absolute',
                    inset: '-4px',
                    borderRadius: '14px',
                    border: `2px solid ${type.accent}`,
                    boxShadow: `0 0 15px ${type.glow}`,
                    zIndex: 1
                  }}
                  initial={{ opacity: 0, scale: 0.8 }}
                  animate={{ opacity: 1, scale: 1 }}
                  transition={{ type: 'spring', stiffness: 300, damping: 20 }}
                />
              )}
            </div>
          )
        })}
      </div>

      <AnimatePresence mode="wait">
        <motion.div
          key={selectedId}
          initial={{ opacity: 0, y: 5 }}
          animate={{ opacity: 1, y: 0 }}
          exit={{ opacity: 0, y: -5 }}
          transition={{ duration: 0.2, ease: 'easeOut' }}
          style={{
            background: 'rgba(0,0,0,0.25)',
            padding: '16px',
            borderRadius: '12px',
            border: '1px solid rgba(255,255,255,0.05)',
            minHeight: '85px',
            display: 'flex',
            flexDirection: 'column',
            justifyContent: 'center',
            position: 'relative',
            overflow: 'hidden'
          }}
        >
          {/* Subtle background glow of selected cassette type */}
          <div style={{
            position: 'absolute',
            top: '-20px',
            right: '-20px',
            width: '80px',
            height: '80px',
            background: selectedType.glow,
            filter: 'blur(40px)',
            opacity: 0.15,
            pointerEvents: 'none'
          }} />

          <div style={{ 
            fontSize: '12px', 
            fontWeight: 800, 
            color: selectedType.accent, 
            letterSpacing: '0.08em', 
            marginBottom: '6px', 
            textTransform: 'uppercase',
            textShadow: '0 2px 4px rgba(0,0,0,0.3)'
          }}>
            {t(selectedType.nameKey)}
          </div>
          <div style={{ 
            fontSize: '10px', 
            color: 'var(--text-main)', 
            opacity: 0.85, 
            lineHeight: '1.6',
            letterSpacing: '0.01em'
          }}>
            {t(selectedType.descKey)}
          </div>
        </motion.div>
      </AnimatePresence>
    </div>
  )
}
