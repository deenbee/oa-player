import React from 'react'
import { motion, AnimatePresence } from 'framer-motion'

interface HeadType {
  id: string;
  nameKey: string;
  descKey: string;
  color: string;
  glow: string;
  accent: string;
}

const HEAD_TYPES: HeadType[] = [
  { 
    id: 'standard', 
    nameKey: 'headStandard', 
    descKey: 'descHeadStandard', 
    color: '#450a0a', 
    glow: 'rgba(239, 68, 68, 0.4)',
    accent: '#ef4444' 
  },
  { 
    id: 'ferrite', 
    nameKey: 'headFerrite', 
    descKey: 'descHeadFerrite', 
    color: '#1e293b', 
    glow: 'rgba(56, 189, 248, 0.4)',
    accent: '#38bdf8' 
  },
  { 
    id: 'misaligned', 
    nameKey: 'headMisaligned', 
    descKey: 'descHeadMisaligned', 
    color: '#2d2417', 
    glow: 'rgba(234, 179, 8, 0.3)',
    accent: '#eab308' 
  },
  { 
    id: 'highend', 
    nameKey: 'headHighEnd', 
    descKey: 'descHeadHighEnd', 
    color: '#1a1a1a', 
    glow: 'rgba(168, 85, 247, 0.5)',
    accent: '#a855f7' 
  },
];

export const HeadsSelector = ({ t, selectedId, onSelect }: { t: (key: string) => string, selectedId: string, onSelect: (id: string) => void }) => {
  const selectedHead = HEAD_TYPES.find(h => h.id === selectedId) || HEAD_TYPES[0];

  const renderHeadIcon = (id: string, isActive: boolean) => {
    const head = HEAD_TYPES.find(h => h.id === id)!;
    const strokeColor = isActive ? head.accent : 'rgba(255,255,255,0.3)';
    
    return (
      <svg width="24" height="24" viewBox="0 0 24 24" fill="none" xmlns="http://www.w3.org/2000/svg">
        {/* Head Base */}
        <rect x="6" y="8" width="12" height="8" rx="1" stroke={strokeColor} strokeWidth="1.5" />
        {/* Core/Gap */}
        <line x1="12" y1="11" x2="12" y2="13" stroke={strokeColor} strokeWidth="2" strokeLinecap="round" />
        
        {id === 'misaligned' && (
           <path d="M4 6L20 18" stroke={head.accent} strokeWidth="0.5" opacity="0.3" strokeDasharray="2 2" />
        )}
        
        {id === 'ferrite' && (
           <circle cx="12" cy="12" r="5" stroke={head.accent} strokeWidth="0.5" opacity="0.2" />
        )}
        
        {id === 'highend' && (
           <>
             <line x1="10" y1="11" x2="10" y2="13" stroke={head.accent} strokeWidth="1" />
             <line x1="14" y1="11" x2="14" y2="13" stroke={head.accent} strokeWidth="1" />
           </>
        )}

        {/* Wires */}
        <path d="M12 16V20" stroke={strokeColor} strokeWidth="1" strokeDasharray="1 1" />
      </svg>
    );
  };

  return (
    <div className="heads-selector" style={{
      display: 'flex',
      flexDirection: 'column',
      gap: '12px',
      padding: '12px',
      background: 'rgba(0,0,0,0.12)',
      borderRadius: '14px',
      border: '1px solid rgba(255,255,255,0.05)',
      boxShadow: 'inset 0 1px 1px rgba(255,255,255,0.05)',
      marginTop: '8px',
      width: '100%',
      maxWidth: '100%',
      overflow: 'hidden',
      boxSizing: 'border-box'
    }}>
      <div style={{ 
        fontSize: '9px', 
        fontWeight: 800, 
        opacity: 0.3, 
        letterSpacing: '0.1em', 
        textTransform: 'uppercase', 
        marginBottom: '4px' 
      }}>
        {t('headsTab')}
      </div>

      <div style={{ 
        display: 'grid', 
        gridTemplateColumns: 'repeat(4, 1fr)', 
        gap: '8px'
      }}>
        {HEAD_TYPES.map((head) => {
          const isActive = selectedId === head.id;
          return (
            <motion.button
              key={head.id}
              onClick={() => onSelect(head.id)}
              whileHover={{ scale: 1.02 }}
              whileTap={{ scale: 0.98 }}
              style={{
                background: isActive ? 'rgba(255,255,255,0.08)' : 'rgba(0,0,0,0.2)',
                border: `1px solid ${isActive ? head.accent : 'rgba(255,255,255,0.05)'}`,
                borderRadius: '10px',
                padding: '12px 6px',
                cursor: 'pointer',
                display: 'flex',
                flexDirection: 'column',
                alignItems: 'center',
                gap: '6px',
                transition: 'all 0.3s ease',
                boxShadow: isActive ? `0 0 15px ${head.glow}` : 'none',
                outline: 'none',
                position: 'relative',
                overflow: 'hidden'
              }}
            >
              <div style={{ 
                opacity: isActive ? 1 : 0.4,
                transition: 'all 0.3s ease',
                transform: head.id === 'misaligned' ? 'rotate(5deg)' : 'none'
              }}>
                {renderHeadIcon(head.id, isActive)}
              </div>
              
              {isActive && (
                <div style={{
                  position: 'absolute',
                  top: 0,
                  left: 0,
                  right: 0,
                  height: '2px',
                  background: head.accent,
                  boxShadow: `0 0 10px ${head.accent}`
                }} />
              )}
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
            borderLeft: `3px solid ${selectedHead.accent}`,
            minHeight: '60px',
            display: 'flex',
            flexDirection: 'column',
            justifyContent: 'center'
          }}
        >
          <div style={{ 
            fontSize: '11px', 
            fontWeight: 800, 
            color: selectedHead.accent, 
            marginBottom: '4px',
            textTransform: 'uppercase',
            letterSpacing: '0.02em'
          }}>
            {t(selectedHead.nameKey)}
          </div>
          <div style={{ 
            fontSize: '9px', 
            color: 'var(--text-main)', 
            opacity: 0.7, 
            lineHeight: '1.4'
          }}>
            {t(selectedHead.descKey)}
          </div>
        </motion.div>
      </AnimatePresence>
    </div>
  )
}
