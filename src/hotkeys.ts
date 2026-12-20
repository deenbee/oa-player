export interface HotkeyDef {
  id: string;
  combo: string;
  descKey: string;
  action: string;
}

export const HOTKEYS: HotkeyDef[] = [
  // DSP / Effects
  { id: 'dsp1', combo: 'F11', descKey: 'hkDsp', action: 'toggle-dsp' },
  { id: 'dsp2', combo: 'Ctrl+D', descKey: '', action: 'toggle-dsp' },
  // Equalizer
  { id: 'eq1', combo: 'F10', descKey: 'hkEq', action: 'toggle-equalizer' },
  { id: 'eq2', combo: 'Ctrl+E', descKey: '', action: 'toggle-equalizer' },
  // Settings
  { id: 'settings1', combo: 'Ctrl+P', descKey: 'hkSettings', action: 'toggle-settings' },
  { id: 'settings2', combo: 'Ctrl+S', descKey: '', action: 'toggle-settings' },
  { id: 'settings3', combo: 'F12', descKey: '', action: 'toggle-settings' },
  // Show/hide list
  { id: 'toggleList', combo: 'Ctrl+L', descKey: 'hkToggleList', action: 'toggle-list' },
  // Volume
  { id: 'volUp', combo: 'Ctrl+ArrowUp', descKey: 'hkVolUp', action: 'volume-up' },
  { id: 'volDown', combo: 'Ctrl+ArrowDown', descKey: 'hkVolDown', action: 'volume-down' },
  { id: 'volUpMedia', combo: 'AudioVolumeUp', descKey: '', action: 'volume-up' },
  { id: 'volDownMedia', combo: 'AudioVolumeDown', descKey: '', action: 'volume-down' },
  { id: 'volUpPlus', combo: '+', descKey: '', action: 'volume-up' },
  { id: 'volDownMinus', combo: '-', descKey: '', action: 'volume-down' },
  // Playback
  { id: 'playPause', combo: 'Space', descKey: 'hkPlayPause', action: 'play-pause' },
  { id: 'playPauseMedia', combo: 'MediaPlayPause', descKey: '', action: 'play-pause' },
  { id: 'stop', combo: 'Ctrl+Space', descKey: 'hkStop', action: 'stop' },
  { id: 'stopMedia', combo: 'MediaStop', descKey: '', action: 'stop' },
  { id: 'next', combo: 'F2', descKey: 'hkNext', action: 'next' },
  { id: 'nextMedia', combo: 'MediaTrackNext', descKey: '', action: 'next' },
  { id: 'prev', combo: 'F1', descKey: 'hkPrev', action: 'prev' },
  { id: 'prevMedia', combo: 'MediaTrackPrevious', descKey: '', action: 'prev' },
  // File info
  { id: 'fileInfo', combo: 'F4', descKey: 'hkFileInfo', action: 'file-info' },
  // Seek
  { id: 'seekForward', combo: 'Ctrl+ArrowRight', descKey: 'hkSeekFwd', action: 'seek-forward' },
  { id: 'seekBack', combo: 'Ctrl+ArrowLeft', descKey: 'hkSeekBack', action: 'seek-back' },
  // Playlist
  { id: 'addFile', combo: 'Ctrl+A', descKey: 'hkAddFile', action: 'add-file' },
  { id: 'addFolder', combo: 'Ctrl+F', descKey: 'hkAddFolder', action: 'add-folder' },
  { id: 'removeSelected', combo: 'Delete', descKey: 'hkRemoveSel', action: 'remove-selected' },
  { id: 'savePlaylist', combo: 'F5', descKey: 'hkSavePlaylist', action: 'save-playlist' },
  { id: 'loadPlaylist', combo: 'F9', descKey: 'hkLoadPlaylist', action: 'load-playlist' },
  { id: 'renamePlaylist', combo: 'Alt+R', descKey: 'hkRenameTab', action: 'rename-playlist' },
  // Radio & Streaming
  { id: 'addUrl', combo: 'Ctrl+U', descKey: 'hkAddUrl', action: 'add-url' },
  { id: 'webRadios', combo: 'Ctrl+R', descKey: 'hkWebRadios', action: 'web-radios' },
  { id: 'jamendo', combo: 'Ctrl+J', descKey: 'hkJamendo', action: 'jamendo' },
  // Shuffle & Repeat
  { id: 'shuffle', combo: 'Alt+S', descKey: 'hkShuffle', action: 'toggle-shuffle' },
  { id: 'repeat', combo: 'F6', descKey: 'hkRepeat', action: 'cycle-repeat' },
  // Mini app
  { id: 'miniApp', combo: 'Ctrl+M', descKey: 'hkMiniApp', action: 'toggle-mini' },
  // Tab navigation
  { id: 'nextTab', combo: 'Shift+ArrowRight', descKey: 'hkNextTab', action: 'next-playlist-tab' },
  { id: 'prevTab', combo: 'Shift+ArrowLeft', descKey: 'hkPrevTab', action: 'prev-playlist-tab' },
  // Selection
  { id: 'selUp', combo: 'Shift+ArrowUp', descKey: 'hkSelUp', action: 'select-up' },
  { id: 'selDown', combo: 'Shift+ArrowDown', descKey: 'hkSelDown', action: 'select-down' },
  // Quit
  { id: 'quit1', combo: 'Ctrl+Q', descKey: 'hkQuit', action: 'quit' },
  { id: 'quit2', combo: 'Alt+F4', descKey: '', action: 'quit' },
];

export type HotkeyAction =
  | 'toggle-dsp' | 'toggle-equalizer' | 'toggle-settings' | 'toggle-list'
  | 'volume-up' | 'volume-down'
  | 'play-pause' | 'stop' | 'next' | 'prev'
  | 'file-info'
  | 'seek-forward' | 'seek-back'
  | 'add-file' | 'add-folder' | 'remove-selected'
  | 'save-playlist' | 'load-playlist' | 'rename-playlist'
  | 'add-url' | 'web-radios' | 'jamendo'
  | 'toggle-shuffle' | 'cycle-repeat'
  | 'toggle-mini'
  | 'next-playlist-tab' | 'prev-playlist-tab'
  | 'select-up' | 'select-down'
  | 'quit';

export type HotkeyHandler = Record<HotkeyAction, () => void> | ((action: HotkeyAction) => void);

function parseCombo(combo: string): { ctrl: boolean; shift: boolean; alt: boolean; key: string } {
  const parts = combo.split('+');
  let ctrl = false, shift = false, alt = false;
  const keyParts: string[] = [];
  for (const p of parts) {
    const lower = p.toLowerCase();
    if (lower === 'ctrl' || lower === 'control') ctrl = true;
    else if (lower === 'shift') shift = true;
    else if (lower === 'alt') alt = true;
    else keyParts.push(p);
  }
  return { ctrl, shift, alt, key: keyParts.join('+') };
}

function normalizeKey(key: string): string {
  const k = key.toLowerCase();
  if (k === 'up') return 'arrowup';
  if (k === 'down') return 'arrowdown';
  if (k === 'left') return 'arrowleft';
  if (k === 'right') return 'arrowright';
  if (k === 'space' || k === 'spacebar' || k === ' ') return ' ';
  return k;
}

function matchEvent(combo: string, e: KeyboardEvent): boolean {
  const parsed = parseCombo(combo);
  if (e.ctrlKey !== parsed.ctrl) return false;
  if (e.shiftKey !== parsed.shift) return false;
  if (e.altKey !== parsed.alt) return false;

  // Additional reliability check for modifier keys
  // (e.ctrlKey can be unreliable on some systems, e.g., Wayland)
  try {
    if (parsed.ctrl && !e.getModifierState('Control')) return false;
    if (parsed.shift && !e.getModifierState('Shift')) return false;
    if (parsed.alt && !e.getModifierState('Alt')) return false;
  } catch (_) {}

  const pressedKey = e.key.toLowerCase();
  const targetKey = normalizeKey(parsed.key);

  // Special check for Space using e.code for maximum reliability
  if (targetKey === ' ') {
    if (e.code === 'Space') return true;
  }

  // Handle case where e.key is "Spacebar" (old browsers) or " "
  const normalizedPressed = (pressedKey === 'spacebar' || pressedKey === ' ') ? ' ' : pressedKey;

  return normalizedPressed === targetKey;
}

export function setupHotkeys(handlers: HotkeyHandler): () => void {
  const onKeyDown = (e: KeyboardEvent) => {
    const target = e.target as HTMLElement;
    const isInput = target.tagName === 'INPUT' || target.tagName === 'TEXTAREA' || target.tagName === 'SELECT';

    console.log('[Hotkeys] Keydown event - key:', e.key, 'code:', e.code, 'ctrl:', e.ctrlKey, 'shift:', e.shiftKey, 'alt:', e.altKey);

    for (const hk of HOTKEYS) {
      if (matchEvent(hk.combo, e)) {
        console.log('[Hotkeys] Matched hotkey combo:', hk.combo, 'action:', hk.action);
        if (isInput) {
          const isFKey = /^F\d+$/.test(hk.combo);
          const isMediaKey = hk.combo.startsWith('Media') || hk.combo.startsWith('Audio');
          if (!isFKey && !isMediaKey) {
            console.log('[Hotkeys] Ignored hotkey in input field:', hk.combo);
            continue;
          }
        }
        e.preventDefault();
        e.stopPropagation();
        
        if (typeof handlers === 'function') {
          console.log('[Hotkeys] Calling callback handler for action:', hk.action);
          handlers(hk.action as HotkeyAction);
        } else {
          const handler = handlers[hk.action as HotkeyAction];
          if (handler) {
            console.log('[Hotkeys] Calling map handler for action:', hk.action);
            handler();
          } else {
            console.warn('[Hotkeys] No handler registered for action:', hk.action);
          }
        }
        return;
      }
    }
  };

  window.addEventListener('keydown', onKeyDown, true);
  return () => window.removeEventListener('keydown', onKeyDown, true);
}

export function getHotkeysByAction(): Record<string, string[]> {
  const map: Record<string, string[]> = {};
  for (const hk of HOTKEYS) {
    if (!hk.descKey) continue;
    if (!map[hk.action]) map[hk.action] = [];
    map[hk.action].push(hk.combo);
  }
  return map;
}
