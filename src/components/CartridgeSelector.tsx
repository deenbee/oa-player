import React, { useState } from 'react'
import { motion, AnimatePresence } from 'framer-motion'

interface Cartridge {
  id: string;
  nameKey: string;
  descKey: string;
  color: string;
  glow: string;
  border?: string;
}

export const CARTRIDGES: Cartridge[] = [
  { id: 'retro', nameKey: 'cartridgeRetro70s', descKey: 'descRetro70s', color: '#eae0c8', glow: 'rgba(234, 224, 200, 0.8)' },
  { id: 'green', nameKey: 'cartridgeGreenTech', descKey: 'descGreenTech', color: '#10b981', glow: 'rgba(16, 185, 129, 0.8)' },
  { id: 'silver', nameKey: 'cartridgeStudioSilver', descKey: 'descStudioSilver', color: '#cbd5e1', glow: 'rgba(203, 213, 225, 0.8)' },
  { id: 'ruby', nameKey: 'cartridgeRubyRed', descKey: 'descRubyRed', color: '#ef4444', glow: 'rgba(239, 68, 68, 0.8)' },
  { id: 'sky', nameKey: 'cartridgeSkyBlue', descKey: 'descSkyBlue', color: '#3b82f6', glow: 'rgba(59, 130, 246, 0.8)' },
  { id: 'obsidian', nameKey: 'cartridgeObsidianBlack', descKey: 'descObsidianBlack', color: '#1a1a1a', glow: '#d4af37', border: '#d4af37' },
];

export const CartridgeSelector = ({ t, selectedId, onSelect, crackleType, onCrackleTypeChange }: { t: (key: string) => string, selectedId: string, onSelect: (id: string) => void, crackleType: string, onCrackleTypeChange: (type: string) => void }) => {
  const selectedCartridge = CARTRIDGES.find(c => c.id === selectedId) || CARTRIDGES[0];

  const renderCartridgeIcon = (id: string) => {
    // Determine style: first 3 are AT95 style, last 3 are Ortofon 2M style
    const isATStyle = ['retro', 'green', 'silver'].includes(id);
    const strokeColor = id === 'obsidian' ? '#d4af37' : 'rgba(0,0,0,0.5)';
    
    if (isATStyle) {
      // AT95 Style: Rectangular with slanted front
      return (
        <svg width="28" height="28" viewBox="0 0 24 24" fill="none" xmlns="http://www.w3.org/2000/svg">
          <path d="M4 7H15L19 14H4V7Z" fill="rgba(255,255,255,0.15)" stroke={strokeColor} strokeWidth="1.5" strokeLinejoin="round"/>
          <path d="M19 14L17 18.5" stroke={strokeColor} strokeWidth="1.5" strokeLinecap="round"/>
          <circle cx="17" cy="18.5" r="0.5" fill={strokeColor} />
        </svg>
      );
    } else {
      // Ortofon 2M Style: Angular, faceted
      return (
        <svg width="28" height="28" viewBox="0 0 24 24" fill="none" xmlns="http://www.w3.org/2000/svg">
          <path d="M5 6H19L17 14L12 19L7 14L5 6Z" fill="rgba(255,255,255,0.15)" stroke={strokeColor} strokeWidth="1.5" strokeLinejoin="round"/>
          <path d="M12 19L12 22" stroke={strokeColor} strokeWidth="1.5" strokeLinecap="round"/>
          <circle cx="12" cy="22" r="0.5" fill={strokeColor} />
        </svg>
      );
    }
  };

  return (
    <div className="cartridge-selector" style={{
      display: 'flex',
      flexDirection: 'column',
      gap: '16px',
      padding: '12px',
      background: 'rgba(0,0,0,0.12)',
      borderRadius: '14px',
      border: '1px solid rgba(255,255,255,0.05)',
      boxShadow: 'inset 0 1px 1px rgba(255,255,255,0.05)',
      width: '100%',
      maxWidth: '100%',
      overflow: 'hidden',
      boxSizing: 'border-box'
    }}>
      <div style={{ 
        display: 'flex', 
        justifyContent: 'space-between', 
        alignItems: 'center', 
        padding: '4px 8px'
      }}>
        {CARTRIDGES.map((cartridge) => {
          const isActive = selectedId === cartridge.id;
          return (
            <div key={cartridge.id} style={{ position: 'relative', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
              <motion.button
                onClick={() => onSelect(cartridge.id)}
                whileHover={{ scale: 1.05, y: -2 }}
                whileTap={{ scale: 0.95 }}
                style={{
                  width: '48px',
                  height: '48px',
                  borderRadius: '10px',
                  background: cartridge.color,
                  border: cartridge.border ? `1px solid ${cartridge.border}` : 'none',
                  cursor: 'pointer',
                  position: 'relative',
                  zIndex: 2,
                  boxShadow: isActive 
                    ? `0 0 20px ${cartridge.glow}, inset 0 2px 4px rgba(255,255,255,0.2)` 
                    : '0 4px 8px rgba(0,0,0,0.4)',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  outline: 'none',
                  padding: 0
                }}
              >
                {/* Minimalist Cartridge Icon */}
                {renderCartridgeIcon(cartridge.id)}

                {/* Surface reflection */}
                <div style={{
                  position: 'absolute',
                  top: '10%',
                  left: '10%',
                  width: '30%',
                  height: '15%',
                  background: 'rgba(255,255,255,0.2)',
                  borderRadius: '4px',
                  filter: 'blur(1px)'
                }} />
              </motion.button>
              
              {isActive && (
                <motion.div
                  layoutId="active-ring"
                  style={{
                    position: 'absolute',
                    width: '58px',
                    height: '58px',
                    borderRadius: '14px',
                    border: `2px solid ${cartridge.glow}`,
                    boxShadow: `0 0 15px ${cartridge.glow}`,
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

      {/* Cartridge Type selector */}
      <div style={{ display: 'flex', flexDirection: 'column', gap: '8px' }}>
        <div style={{ fontSize: '9px', fontWeight: 800, opacity: 0.55, letterSpacing: '0.08em', textTransform: 'uppercase' }}>
          {t('cartridgeType')}
        </div>
        <div style={{ display: 'flex', gap: '6px' }}>
          {['MM', 'MC', 'DJ'].map(type => {
            const isActive = crackleType === type;
            return (
              <button
                key={type}
                onClick={() => onCrackleTypeChange(type)}
                style={{
                  flex: 1,
                  padding: '4px 8px',
                  fontSize: '9px',
                  fontWeight: 800,
                  letterSpacing: '0.05em',
                  borderRadius: '4px',
                  border: 'none',
                  cursor: 'pointer',
                  background: isActive ? 'var(--accent)' : 'rgba(255,255,255,0.03)',
                  color: isActive ? 'var(--text-main)' : 'var(--text-dim)',
                  height: '26px',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center'
                }}
              >
                {type}
              </button>
            );
          })}
        </div>
      </div>

      <AnimatePresence mode="wait">
        <motion.div
          key={selectedId}
          initial={{ opacity: 0, x: -10 }}
          animate={{ opacity: 1, x: 0 }}
          exit={{ opacity: 0, x: 10 }}
          transition={{ duration: 0.25, ease: 'easeOut' }}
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
          {/* Subtle background glow of selected cartridge */}
          <div style={{
            position: 'absolute',
            top: '-20px',
            right: '-20px',
            width: '80px',
            height: '80px',
            background: selectedCartridge.glow,
            filter: 'blur(40px)',
            opacity: 0.15,
            pointerEvents: 'none'
          }} />

          <div style={{ 
            fontSize: '12px', 
            fontWeight: 800, 
            color: 'var(--accent)', 
            letterSpacing: '0.08em', 
            marginBottom: '6px', 
            textTransform: 'uppercase',
            textShadow: '0 2px 4px rgba(0,0,0,0.3)'
          }}>
            {t(selectedCartridge.nameKey)}
          </div>
          <div style={{ 
            fontSize: '10px', 
            color: 'var(--text-main)', 
            opacity: 0.85, 
            lineHeight: '1.6',
            letterSpacing: '0.01em'
          }}>
            {t(selectedCartridge.descKey)}
          </div>
        </motion.div>
      </AnimatePresence>
    </div>
  )
}
