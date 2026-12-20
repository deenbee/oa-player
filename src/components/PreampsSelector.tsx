import React, { useState } from 'react'
import { motion, AnimatePresence } from 'framer-motion'

interface Preamp {
  id: string;
  nameKey: string;
  descKey: string;
  color: string;
  glow: string;
  type: 'digital' | 'transistor' | 'valvular';
}

const PREAMPS: Preamp[] = [
  { id: 'digital', nameKey: 'preampDigital', descKey: 'descDigital', color: '#06b6d4', glow: 'rgba(6, 182, 212, 0.6)', type: 'digital' },
  { id: 'transA', nameKey: 'preampTransA', descKey: 'descTransA', color: '#f97316', glow: 'rgba(249, 115, 22, 0.6)', type: 'transistor' },
  { id: 'transB', nameKey: 'preampTransB', descKey: 'descTransB', color: '#d97706', glow: 'rgba(217, 119, 6, 0.6)', type: 'transistor' },
  { id: 'transC', nameKey: 'preampTransC', descKey: 'descTransC', color: '#94a3b8', glow: 'rgba(148, 163, 184, 0.6)', type: 'transistor' },
  { id: 'valvA', nameKey: 'preampValvA', descKey: 'descValvA', color: '#ea580c', glow: 'rgba(234, 88, 12, 0.6)', type: 'valvular' },
  { id: 'valvB', nameKey: 'preampValvB', descKey: 'descValvB', color: '#ef4444', glow: 'rgba(239, 68, 68, 0.6)', type: 'valvular' },
];

export const PreampsSelector = ({ t, selectedId, onSelect }: { t: (key: string) => string, selectedId: string, onSelect: (id: string) => void }) => {
  const selectedPreamp = PREAMPS.find(p => p.id === selectedId) || PREAMPS[0];

  const renderPreampIcon = (type: 'digital' | 'transistor' | 'valvular', color: string) => {
    switch (type) {
      case 'digital':
        return (
          <svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke={color} strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round">
            <rect x="3" y="3" width="18" height="18" rx="2" />
            <path d="M9 12h6" />
            <path d="M12 9v6" />
            <path d="M3 9h3" />
            <path d="M3 15h3" />
            <path d="M18 9h3" />
            <path d="M18 15h3" />
          </svg>
        );
      case 'transistor':
        return (
          <svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke={color} strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round">
            <path d="M12 3v6" />
            <path d="M8 9h8v4a4 4 0 0 1-8 0V9Z" />
            <path d="M10 13v8" />
            <path d="M14 13v8" />
          </svg>
        );
      case 'valvular':
        return (
          <svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke={color} strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round">
            {/* Válvula Izquierda (Movida a la izquierda) */}
            <path d="M3 18V8a3 3 0 0 1 6 0v10" />
            <path d="M5 8h2" />
            <path d="M5 11h2" />
            
            {/* Válvula Derecha (Movida a la derecha) */}
            <path d="M15 18V8a3 3 0 0 1 6 0v10" />
            <path d="M17 8h2" />
            <path d="M17 11h2" />

            {/* Base extendida */}
            <path d="M2 18h20" />
            <path d="M6 18v3" />
            <path d="M18 18v3" />
            <path d="M4 21h16" />
          </svg>
        );
    }
  };

  return (
    <div className="preamp-selector" style={{
      display: 'flex',
      flexDirection: 'column',
      gap: '12px',
      padding: '12px',
      background: 'rgba(0,0,0,0.12)',
      borderRadius: '14px',
      border: '1px solid rgba(255,255,255,0.05)',
      marginTop: '8px',
      width: '100%',
      maxWidth: '100%',
      overflow: 'hidden',
      boxSizing: 'border-box'
    }}>
      <div style={{ fontSize: '9px', fontWeight: 800, opacity: 0.3, letterSpacing: '0.1em', textTransform: 'uppercase', marginBottom: '4px' }}>
        {t('preampTab')}
      </div>
      
      <div style={{ 
        display: 'grid', 
        gridTemplateColumns: 'repeat(3, 1fr)', 
        gap: '8px'
      }}>
        {PREAMPS.map((preamp) => {
          const isActive = selectedId === preamp.id;
          return (
            <motion.button
              key={preamp.id}
              onClick={() => onSelect(preamp.id)}
              whileHover={{ scale: 1.02 }}
              whileTap={{ scale: 0.98 }}
              animate={isActive ? {
                boxShadow: [
                  `0 0 12px ${preamp.glow}`,
                  `0 0 22px ${preamp.glow}`,
                  `0 0 12px ${preamp.glow}`
                ],
                borderColor: [
                  preamp.color,
                  `${preamp.color}aa`,
                  preamp.color
                ]
              } : {
                boxShadow: 'none',
                borderColor: 'rgba(255,255,255,0.05)'
              }}
              transition={isActive ? {
                duration: 3.5,
                repeat: Infinity,
                ease: "easeInOut"
              } : {
                duration: 0.3
              }}
              style={{
                background: isActive ? 'rgba(255,255,255,0.08)' : 'rgba(0,0,0,0.2)',
                border: `1px solid ${isActive ? preamp.color : 'rgba(255,255,255,0.05)'}`,
                borderRadius: '10px',
                padding: '10px',
                cursor: 'pointer',
                display: 'flex',
                flexDirection: 'column',
                alignItems: 'center',
                gap: '6px',
                outline: 'none'
              }}
            >
              <motion.div 
                animate={isActive ? { 
                  opacity: [0.6, 1, 0.6],
                  filter: [
                    `drop-shadow(0 0 6px ${preamp.glow})`,
                    `drop-shadow(0 0 12px ${preamp.glow})`,
                    `drop-shadow(0 0 6px ${preamp.glow})`
                  ]
                } : { 
                  opacity: 0.5,
                  filter: 'none'
                }}
                transition={isActive ? {
                  duration: 3.5,
                  repeat: Infinity,
                  ease: "easeInOut"
                } : {
                  duration: 0.3
                }}
              >
                {renderPreampIcon(preamp.type, preamp.color)}
              </motion.div>
              <motion.span 
                animate={isActive ? { 
                  opacity: [0.7, 1, 0.7] 
                } : { 
                  opacity: 1 
                }}
                transition={isActive ? { 
                  duration: 3.5, 
                  repeat: Infinity, 
                  ease: "easeInOut" 
                } : { 
                  duration: 0.3 
                }}
                style={{ 
                  fontSize: '8px', 
                  fontWeight: 800, 
                  color: isActive ? preamp.color : 'var(--text-dim)',
                  textTransform: 'uppercase',
                  letterSpacing: '0.02em',
                  textAlign: 'center'
                }}
              >
                {t(preamp.nameKey).split('(')[0].trim()}
              </motion.span>
            </motion.button>
          )
        })}
      </div>

      <AnimatePresence mode="wait">
        <motion.div
          key={selectedId}
          initial={{ opacity: 0, y: 5 }}
          animate={{ opacity: 1, y: 0 }}
          exit={{ opacity: 0, y: -5 }}
          transition={{ duration: 0.2 }}
          style={{
            background: 'rgba(0,0,0,0.25)',
            padding: '12px',
            borderRadius: '10px',
            borderLeft: `3px solid ${selectedPreamp.color}`,
            minHeight: '50px',
            display: 'flex',
            flexDirection: 'column',
            justifyContent: 'center'
          }}
        >
          <div style={{ 
            fontSize: '11px', 
            fontWeight: 800, 
            color: selectedPreamp.color, 
            marginBottom: '2px',
            textTransform: 'uppercase'
          }}>
            {t(selectedPreamp.nameKey)}
          </div>
          <div style={{ 
            fontSize: '9px', 
            color: 'var(--text-main)', 
            opacity: 0.7, 
            lineHeight: '1.4'
          }}>
            {t(selectedPreamp.descKey)}
          </div>
        </motion.div>
      </AnimatePresence>
    </div>
  )
}
