import React from 'react'
import { HOTKEYS, getHotkeysByAction } from '../hotkeys'

interface Props {
  t: (key: string) => string;
}

const CATEGORIES = [
  { action: 'play-pause', label: 'Playback' },
  { action: 'next', label: 'Navigation' },
  { action: 'volume-up', label: 'Volume' },
  { action: 'seek-forward', label: 'Seek' },
  { action: 'toggle-dsp', label: 'DSP' },
  { action: 'toggle-settings', label: 'Settings' },
  { action: 'toggle-list', label: 'List' },
  { action: 'toggle-mini', label: 'Mini' },
  { action: 'add-file', label: 'Files' },
  { action: 'remove-selected', label: 'Playlist' },
  { action: 'save-playlist', label: 'Playlist' },
  { action: 'load-playlist', label: 'Playlist' },
  { action: 'rename-playlist', label: 'Playlist' },
  { action: 'next-playlist-tab', label: 'Playlist' },
  { action: 'add-url', label: 'Radio' },
  { action: 'web-radios', label: 'Radio' },
  { action: 'toggle-shuffle', label: 'Playback' },
  { action: 'cycle-repeat', label: 'Playback' },
  { action: 'quit', label: 'App' },
];

export default function HotkeysTab({ t }: Props) {
  const actionMap = getHotkeysByAction();

  const items = CATEGORIES.map(cat => {
    const combos = actionMap[cat.action] || [];
    const hk = HOTKEYS.find(h => h.action === cat.action && h.descKey);
    return {
      category: cat.label,
      combo: combos.join(' / '),
      desc: hk ? t(hk.descKey) : cat.action,
    };
  });

  // Group by category
  const grouped: Record<string, typeof items> = {};
  for (const item of items) {
    if (!grouped[item.category]) grouped[item.category] = [];
    grouped[item.category].push(item);
  }

  return (
    <div style={{ position: 'relative', overflow: 'hidden', height: '100%' }}>
      <div style={{
        fontSize: '9px',
        fontWeight: 800,
        opacity: 0.35,
        letterSpacing: '0.1em',
        marginBottom: '8px',
        textTransform: 'uppercase',
        position: 'sticky',
        top: 0,
        background: 'var(--bg-card)',
        zIndex: 2,
        padding: '4px 0'
      }}>
        {t('hotkeysInfo')}
      </div>
      <div style={{
        overflowY: 'auto',
        height: 'calc(100% - 28px)',
        scrollbarWidth: 'thin',
      }}>
        {Object.entries(grouped).map(([category, catItems]) => (
          <div key={category} style={{ marginBottom: '12px' }}>
            <div style={{
              fontSize: '8px',
              fontWeight: 900,
              opacity: 0.4,
              letterSpacing: '0.08em',
              textTransform: 'uppercase',
              marginBottom: '4px',
              color: 'var(--accent)'
            }}>
              {category}
            </div>
            {catItems.map((item, i) => (
              <div key={i} style={{
                display: 'flex',
                justifyContent: 'space-between',
                alignItems: 'center',
                padding: '3px 0',
                borderBottom: '1px solid rgba(255,255,255,0.04)'
              }}>
                <span style={{ fontSize: '9px', opacity: 0.7 }}>{item.desc}</span>
                <span style={{
                  fontSize: '8px',
                  fontWeight: 900,
                  fontFamily: 'monospace',
                  background: 'rgba(255,255,255,0.07)',
                  padding: '1px 6px',
                  borderRadius: '3px',
                  color: 'var(--accent)',
                  whiteSpace: 'nowrap',
                  marginLeft: '8px'
                }}>
                  {item.combo}
                </span>
              </div>
            ))}
          </div>
        ))}
      </div>
    </div>
  )
}
