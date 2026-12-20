import React from 'react'

interface VuMeterProps {
  level: number
  channel: 'left' | 'right'
  width?: number
  height?: number
  segmentCount?: number
  styleName?: 'classic' | 'cyber' | 'aurora'
  shapeName?: 'block' | 'circle' | 'big-circle'
  isHorizontal?: boolean
  onClick?: () => void
  onContextMenu?: () => void
}

const SEGMENT_COLORS_MAP = {
  classic: [
    { threshold: -3, color: '#ef4444' },   // Red (Peak)
    { threshold: -9, color: '#f97316' },   // Orange
    { threshold: -18, color: '#eab308' },  // Yellow
    { threshold: -60, color: '#22c55e' },  // Green (Normal)
  ],
  cyber: [
    { threshold: -3, color: '#d946ef' },   // Fuchsia (Peak)
    { threshold: -9, color: '#a855f7' },   // Violet
    { threshold: -18, color: '#00f0ff' },  // Neon Cyan
    { threshold: -60, color: '#3b82f6' },  // Neon Blue (Normal)
  ],
  aurora: [
    { threshold: -3, color: '#facc15' },   // Electric Yellow (Peak)
    { threshold: -9, color: '#ec4899' },   // Hot Pink
    { threshold: -18, color: '#8b5cf6' },  // Purple/Violet
    { threshold: -60, color: '#00f5d4' },  // Electric Mint/Teal (Normal)
  ]
}

function getSegmentColors(levelDb: number, segmentThreshold: number, styleName: 'classic' | 'cyber' | 'aurora'): { activeColor: string; inactiveColor: string; isActive: boolean } {
  const colors = SEGMENT_COLORS_MAP[styleName] || SEGMENT_COLORS_MAP.classic
  let targetColor = colors[3].color
  let inactiveColor = 'rgba(34, 197, 94, 0.12)'
  
  if (styleName === 'cyber') {
    inactiveColor = 'rgba(59, 130, 246, 0.12)'
  } else if (styleName === 'aurora') {
    inactiveColor = 'rgba(0, 245, 212, 0.12)'
  }

  for (const c of colors) {
    if (segmentThreshold >= c.threshold) {
      targetColor = c.color
      if (styleName === 'cyber') {
        if (c.color === '#d946ef') {
          inactiveColor = 'rgba(217, 70, 239, 0.12)'
        } else if (c.color === '#a855f7') {
          inactiveColor = 'rgba(168, 85, 247, 0.12)'
        } else if (c.color === '#00f0ff') {
          inactiveColor = 'rgba(0, 240, 255, 0.12)'
        } else {
          inactiveColor = 'rgba(59, 130, 246, 0.12)'
        }
      } else if (styleName === 'aurora') {
        if (c.color === '#facc15') {
          inactiveColor = 'rgba(250, 204, 21, 0.12)'
        } else if (c.color === '#ec4899') {
          inactiveColor = 'rgba(236, 72, 153, 0.12)'
        } else if (c.color === '#8b5cf6') {
          inactiveColor = 'rgba(139, 92, 246, 0.12)'
        } else {
          inactiveColor = 'rgba(0, 245, 212, 0.12)'
        }
      } else {
        if (c.color === '#ef4444') {
          inactiveColor = 'rgba(239, 68, 68, 0.12)'
        } else if (c.color === '#f97316') {
          inactiveColor = 'rgba(249, 115, 22, 0.12)'
        } else if (c.color === '#eab308') {
          inactiveColor = 'rgba(234, 179, 8, 0.12)'
        } else {
          inactiveColor = 'rgba(34, 197, 94, 0.12)'
        }
      }
      break
    }
  }

  const isActive = levelDb >= segmentThreshold
  return {
    activeColor: targetColor,
    inactiveColor,
    isActive
  }
}

export default function VuMeter({ 
  level, 
  channel, 
  width = 17, 
  height = 240, 
  segmentCount = 24, 
  styleName = 'classic', 
  shapeName = 'block',
  isHorizontal = false,
  onClick,
  onContextMenu
}: VuMeterProps) {
  const finalSegmentCount = shapeName === 'big-circle' ? 12 : segmentCount
  const segments: React.ReactNode[] = []
  const dbPerSegment = 60 / finalSegmentCount
  for (let i = 0; i < finalSegmentCount; i++) {
    const segmentThreshold = -60 + (i + 1) * dbPerSegment
    const { activeColor, inactiveColor, isActive } = getSegmentColors(level, segmentThreshold, styleName)
    
    const ledSize = shapeName === 'big-circle' ? '12px' : shapeName === 'circle' ? '8px' : '100%'
    
    segments.push(
      <div
        key={i}
        className="vu-segment"
        style={{
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'center',
          flex: 1,
          width: isHorizontal ? undefined : '100%',
          height: isHorizontal ? '100%' : undefined,
          minHeight: isHorizontal ? undefined : (shapeName === 'big-circle' ? '6px' : '3px'),
          minWidth: isHorizontal ? (shapeName === 'big-circle' ? '6px' : '3px') : undefined,
        }}
      >
        <div
          className="vu-led"
          style={{
            width: ledSize,
            height: ledSize,
            borderRadius: shapeName === 'block' ? '2px' : '50%',
            background: isActive ? activeColor : inactiveColor,
            boxShadow: isActive ? `0 0 6px ${activeColor}` : 'none',
            transition: 'background 0.05s, box-shadow 0.05s, width 0.25s cubic-bezier(0.4, 0, 0.2, 1), height 0.25s cubic-bezier(0.4, 0, 0.2, 1), border-radius 0.25s ease',
          }}
        />
      </div>
    )
  }
  return (
    <div 
      className="vu-meter" 
      style={isHorizontal ? { width, height } : { height }} 
      data-channel={channel} 
      onClick={onClick}
      onContextMenu={(e) => {
        e.preventDefault()
        onContextMenu?.()
      }}
    >
      <div 
        className="vu-channel" 
        style={isHorizontal ? { 
          width, 
          height, 
          display: 'flex', 
          flexDirection: 'row', 
          gap: '2px' 
        } : { 
          width, 
          height 
        }}
      >
        {segments}
      </div>
    </div>
  )
}
