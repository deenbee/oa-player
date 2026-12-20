import React, { useState, useEffect, useRef, useCallback } from 'react';
import { motion, AnimatePresence, Reorder } from 'framer-motion';
import { X, Upload, Save, Plus, FolderOpen, Search, Shuffle, Repeat, Repeat1, ChevronLeft, ChevronRight, Trash2, Globe, Radio, Clock as ClockIcon, Edit, Info, LayoutList, Move } from 'lucide-react';
import { translations } from '../translations';
import { useThemeSync } from '../hooks/useThemeSync';

interface Track {
  id: string;
  title: string;
  artist: string;
  duration: string;
  url: string;
  cover?: string | null;
  image?: string | null;
  originalUrl?: string;
}

interface PlaylistTab {
  id: string;
  name: string;
  tracks: Track[];
  scrollTop: number;
}

// Display color palettes (same as OA Nature)
const DISPLAY_COLORS = [
  { bg: 'linear-gradient(180deg, #2a0000 0%, #0a0000 100%)', name: 'red', border: '#ff4444', glow: 'rgba(255,68,68,0.4)' },
  { bg: 'linear-gradient(180deg, #3a2000 0%, #1a0a00 100%)', name: 'orange', border: '#ff8833', glow: 'rgba(255,136,51,0.4)' },
  { bg: 'linear-gradient(180deg, #002a10 0%, #000a00 100%)', name: 'green', border: '#33cc66', glow: 'rgba(51,204,102,0.4)' },
  { bg: 'linear-gradient(180deg, #001a3a 0%, #00001a 100%)', name: 'blue', border: '#4488ff', glow: 'rgba(68,136,255,0.4)' },
  { bg: 'linear-gradient(180deg, #2a003a 0%, #0a001a 100%)', name: 'purple', border: '#aa44ff', glow: 'rgba(170,68,255,0.4)' },
  { bg: 'linear-gradient(180deg, #002a2a 0%, #000a0a 100%)', name: 'teal', border: '#33cccc', glow: 'rgba(51,204,204,0.4)' }
];

type RepeatMode = 'none' | 'all' | 'one';

const WINDOW_DEFAULT_WIDTH = 1160;
const WINDOW_DEFAULT_HEIGHT = 780;

export default function ExternalPlaylistWindow() {
  const { isLight } = useThemeSync();
  const [language, setLanguage] = useState(() => {
    const saved = localStorage.getItem('language');
    if (saved) return saved;
    const sysLang = window.navigator.language.split('-')[0];
    return translations[sysLang] ? sysLang : 'en';
  });

  const t = (key: keyof typeof translations['en']) => {
    return translations[language]?.[key] || translations['en']?.[key] || key;
  };

  useEffect(() => {
    const handleStorage = (e: StorageEvent) => {
      if (e.key === 'language' && e.newValue) setLanguage(e.newValue);
    };
    window.addEventListener('storage', handleStorage);
    return () => window.removeEventListener('storage', handleStorage);
  }, []);

  // Notify main window of initial size
  useEffect(() => {
    const saved = localStorage.getItem('externalPlaylistSize');
    if (saved) {
      try {
        const { width, height } = JSON.parse(saved);
        window.ipcRenderer.send('resize-external-playlist', width, height);
      } catch {
        window.ipcRenderer.send('resize-external-playlist', WINDOW_DEFAULT_WIDTH, WINDOW_DEFAULT_HEIGHT);
      }
    } else {
      window.ipcRenderer.send('resize-external-playlist', WINDOW_DEFAULT_WIDTH, WINDOW_DEFAULT_HEIGHT);
    }
  }, []);

  // ====== STATE FROM LOCAL STORAGE (polling) ======
  const [playlists, setPlaylists] = useState<PlaylistTab[]>(() => {
    try {
      const saved = localStorage.getItem('playlistsData');
      if (saved) {
        const parsed = JSON.parse(saved);
        if (Array.isArray(parsed) && parsed.length > 0) return parsed;
      }
    } catch { }
    return [{ id: 'default', name: 'Default', tracks: [], scrollTop: 0 }];
  });

  const [activePlaylistId, setActivePlaylistId] = useState<string>(() => {
    return localStorage.getItem('activePlaylistId') || 'default';
  });

  const [currentTrack, setCurrentTrack] = useState<Track>(() => {
    try {
      const saved = localStorage.getItem('currentTrack');
      if (saved) return JSON.parse(saved);
    } catch { }
    return { id: '0', title: '', artist: '', duration: '--:--', url: '' };
  });

  const [playbackPlaylistId, setPlaybackPlaylistId] = useState<string>(() => {
    return localStorage.getItem('playbackPlaylistId') || '';
  });

  const [isShuffle, setIsShuffle] = useState<boolean>(() => localStorage.getItem('isShuffle') === 'true');
  const [repeatMode, setRepeatMode] = useState<RepeatMode>(() => (localStorage.getItem('repeatMode') as RepeatMode) || 'none');
  const [searchQuery, setSearchQuery] = useState('');

  // Context menu state (for right-click on tabs and tracks)
  const [tabContextMenu, setTabContextMenu] = useState<{ x: number, y: number, playlistId: string } | null>(null);
  const [trackContextMenu, setTrackContextMenu] = useState<{ x: number, y: number, trackId: string } | null>(null);
  const [renameTabInput, setRenameTabInput] = useState('');
  const [renamingTabId, setRenamingTabId] = useState<string | null>(null);
  const resizeDragRef = useRef<{ pointerId: number; x: number; y: number; width: number; height: number } | null>(null);
  const moveDragRef = useRef<{ pointerId: number; x: number; y: number; windowX: number; windowY: number } | null>(null);

  // Delete warning modal state
  const [showDeleteWarning, setShowDeleteWarning] = useState<string | null>(null);

  // Clock state
  const [now, setNow] = useState(new Date());
  const [use24Hour, setUse24Hour] = useState(() => {
    const saved = localStorage.getItem('externalPlaylistUse24Hour');
    return saved !== null ? saved === 'true' : true;
  });

  useEffect(() => {
    const id = setInterval(() => setNow(new Date()), 1000);
    return () => clearInterval(id);
  }, []);

  useEffect(() => {
    localStorage.setItem('externalPlaylistUse24Hour', String(use24Hour));
  }, [use24Hour]);

  // Display position toggle: normal (top) vs alternative (bottom)
  const [displaysAtBottom, setDisplaysAtBottom] = useState(() => {
    return localStorage.getItem('externalPlaylistDisplaysAtBottom') === 'true';
  });
  useEffect(() => {
    localStorage.setItem('externalPlaylistDisplaysAtBottom', String(displaysAtBottom));
  }, [displaysAtBottom]);

  const timeStr = now.toLocaleTimeString(language, { hour: '2-digit', minute: '2-digit', hour12: !use24Hour });
  const dateStr = now.toLocaleDateString(language, { weekday: 'short', year: 'numeric', month: 'short', day: 'numeric' });

  // Playback progress (synced from main window)
  const [playerProgress, setPlayerProgress] = useState(() => {
    return parseFloat(localStorage.getItem('playerProgress') || '0');
  });

  const parseDuration = (d: string): number => {
    if (!d) return 0;
    const parts = d.split(':').map(Number);
    if (parts.length === 2) return parts[0] * 60 + parts[1];
    if (parts.length === 3) return parts[0] * 3600 + parts[1] * 60 + parts[2];
    return 0;
  };

  const formatTime = (seconds: number): string => {
    if (isNaN(seconds) || seconds <= 0 || !isFinite(seconds)) return '0:00';
    const mins = Math.floor(seconds / 60);
    const secs = Math.floor(seconds % 60);
    return `${mins}:${secs.toString().padStart(2, '0')}`;
  };

  const durationSecs = parseDuration(currentTrack.duration);
  const elapsed = playerProgress * durationSecs;
  const remaining = durationSecs - elapsed;

  // Track info modal state
  const [showInfoModal, setShowInfoModal] = useState(false);
  const [infoTrack, setInfoTrack] = useState<Track | null>(null);
  const [tooltip, setTooltip] = useState<{ x: number; y: number; track: Track; info: any } | null>(null);
  const hoverTimerRef = useRef<any>(null);
  const tabsRef = useRef<HTMLDivElement | null>(null);

  // Playlist visual config (synced from main app)
  const [playlistFontSize, setPlaylistFontSize] = useState<number>(() => {
    const saved = localStorage.getItem('playlistFontSize');
    if (saved) {
      const n = parseInt(saved, 10);
      if (!isNaN(n) && n >= 8 && n <= 20) return n;
    }
    return 11;
  });
  const [showTrackArtist, setShowTrackArtist] = useState<boolean>(() => localStorage.getItem('showTrackArtist') !== 'false');

  // Connection visibility flags (for showing/hiding icons in playlist section)
  const [showWebUrlIcon, setShowWebUrlIcon] = useState<boolean>(() => localStorage.getItem('showWebUrlIcon') !== 'false');
  const [showWebRadiosIcon, setShowWebRadiosIcon] = useState<boolean>(() => localStorage.getItem('showWebRadiosIcon') !== 'false');
  const [showJamendoIcon, setShowJamendoIcon] = useState<boolean>(() => localStorage.getItem('showJamendoIcon') !== 'false');
  const [showAudiusIcon, setShowAudiusIcon] = useState<boolean>(() => localStorage.getItem('showAudiusIcon') !== 'false');
  const [showClockIcon, setShowClockIcon] = useState<boolean>(() => localStorage.getItem('showClockIcon') !== 'false');

  // IsPlaying state (for hiding time info when paused/stopped)
  const [isPlaying, setIsPlaying] = useState(() => localStorage.getItem('isPlaying') === 'true');

  // 3 display colors (indices into DISPLAY_COLORS)
  const [displayColorIdx, setDisplayColorIdx] = useState<[number, number, number]>(() => {
    try {
      const saved = localStorage.getItem('externalPlaylistDisplayColors');
      if (saved) {
        const parsed = JSON.parse(saved) as [number, number, number];
        if (Array.isArray(parsed) && parsed.length === 3) return parsed;
      }
    } catch { }
    return [0, 3, 2]; // default: red (prev), blue (current), green (next)
  });

  // Previous-track state comes from the main player so automatic and manual
  // transitions use the same playback history.
  const [previousTrack, setPreviousTrack] = useState<Track | null>(null);

  // Active playlist's tracks (from playlists)
  const activePlaylist = playlists.find(p => p.id === activePlaylistId);
  const tracks = activePlaylist?.tracks || [];

  // ====== STORAGE SYNC ======
  useEffect(() => {
    const handleStorage = (e: StorageEvent) => {
      try {
        if (e.key === 'playlistFontSize' && e.newValue) {
          setPlaylistFontSize(parseInt(e.newValue, 10));
        } else if (e.key === 'showTrackArtist' && e.newValue !== null) {
          setShowTrackArtist(e.newValue !== 'false');
        } else if (e.key === 'showWebUrlIcon' && e.newValue !== null) {
          setShowWebUrlIcon(e.newValue !== 'false');
        } else if (e.key === 'showWebRadiosIcon' && e.newValue !== null) {
          setShowWebRadiosIcon(e.newValue !== 'false');
        } else if (e.key === 'showJamendoIcon' && e.newValue !== null) {
          setShowJamendoIcon(e.newValue !== 'false');
        } else if (e.key === 'showAudiusIcon' && e.newValue !== null) {
          setShowAudiusIcon(e.newValue !== 'false');
        } else if (e.key === 'showClockIcon' && e.newValue !== null) {
          setShowClockIcon(e.newValue !== 'false');
        }
      } catch (err) {
        // Ignore JSON parse errors
      }
    };
    window.addEventListener('storage', handleStorage);
    return () => window.removeEventListener('storage', handleStorage);
  }, []);

  // The main renderer is the single writer for playlist and playback state.
  // IPC snapshots avoid relying on cross-window storage-event timing.
  useEffect(() => {
    const applyState = (state: any) => {
      if (!state || typeof state !== 'object') return;
      if (Array.isArray(state.playlists) && state.playlists.length > 0) {
        setPlaylists(state.playlists);
        const activeId = state.playlists.some((p: PlaylistTab) => p.id === state.activePlaylistId)
          ? state.activePlaylistId
          : state.playlists[0].id;
        setActivePlaylistId(activeId);
      }
      if (typeof state.playbackPlaylistId === 'string') setPlaybackPlaylistId(state.playbackPlaylistId);
      if (state.currentTrack && typeof state.currentTrack === 'object') setCurrentTrack(state.currentTrack);
      setPreviousTrack(state.previousTrack && typeof state.previousTrack === 'object' ? state.previousTrack : null);
      if (typeof state.isShuffle === 'boolean') setIsShuffle(state.isShuffle);
      if (['none', 'all', 'one'].includes(state.repeatMode)) setRepeatMode(state.repeatMode);
      if (typeof state.isPlaying === 'boolean') setIsPlaying(state.isPlaying);
      if (typeof state.playerProgress === 'number') setPlayerProgress(state.playerProgress);
    };
    const cleanup = window.ipcRenderer.on('external-playlist-state', applyState);
    const cleanupProgress = window.ipcRenderer.on('external-playlist-progress', (progress: number) => {
      if (typeof progress === 'number' && Number.isFinite(progress)) setPlayerProgress(progress);
    });
    window.ipcRenderer.send('external-playlist-request-state');
    return () => {
      cleanup();
      cleanupProgress();
    };
  }, []);

  // ====== PERSIST DISPLAY COLORS ======
  useEffect(() => {
    localStorage.setItem('externalPlaylistDisplayColors', JSON.stringify(displayColorIdx));
  }, [displayColorIdx]);

  // ====== COMPUTED TRACKS ======
  // Compute next track based on shuffle/repeat (like RadioBoss)
  const computeNextTrack = useCallback((): Track | null => {
    if (!currentTrack || currentTrack.id === '0') return null;
    const playlist = playlists.find(p => p.id === playbackPlaylistId) || activePlaylist;
    if (!playlist || playlist.tracks.length === 0) return null;

    // Repeat one: same track
    if (repeatMode === 'one') return currentTrack;

    const currentIndex = playlist.tracks.findIndex(t => t.id === currentTrack.id);
    if (currentIndex === -1) return null;

    if (isShuffle) {
      // Pick a random track that's not the current
      const otherTracks = playlist.tracks.filter((_, i) => i !== currentIndex);
      if (otherTracks.length === 0) return null;
      const randomIdx = Math.floor(Math.random() * otherTracks.length);
      return otherTracks[randomIdx];
    } else {
      let nextIndex = currentIndex + 1;
      if (nextIndex >= playlist.tracks.length) {
        if (repeatMode === 'all') nextIndex = 0;
        else return null; // end of playlist
      }
      return playlist.tracks[nextIndex];
    }
  }, [currentTrack, playlists, playbackPlaylistId, activePlaylist, isShuffle, repeatMode]);

  const [nextTrack, setNextTrack] = useState<Track | null>(null);

  useEffect(() => {
    setNextTrack(computeNextTrack());
  }, [computeNextTrack]);

  // Recalculate next track when shuffle changes (to get a new random pick)
  useEffect(() => {
    if (isShuffle) {
      setNextTrack(computeNextTrack());
    }
  }, [isShuffle, computeNextTrack]);

  const displayedNextTrack = isShuffle && nextTrack
    ? { ...nextTrack, title: t('nextTrackRandom') as string, artist: '', duration: '', url: '' }
    : nextTrack;

  // ====== HANDLERS ======
  const cycleDisplayColor = (displayIdx: 0 | 1 | 2) => {
    setDisplayColorIdx(prev => {
      const newArr = [...prev] as [number, number, number];
      newArr[displayIdx] = (newArr[displayIdx] + 1) % DISPLAY_COLORS.length;
      return newArr;
    });
  };

  const handleTrackDoubleClick = (track: Track) => {
    window.ipcRenderer.send('external-playlist-command', {
      type: 'play-track', track, playlistId: activePlaylistId,
    });
  };

  const handleSwitchPlaylist = (playlistId: string) => {
    window.ipcRenderer.send('external-playlist-command', { type: 'select-playlist', playlistId });
  };

  const handleAddPlaylist = () => {
    window.ipcRenderer.send('external-playlist-command', { type: 'add-playlist' });
    setTimeout(() => { if (tabsRef.current) tabsRef.current.scrollLeft = tabsRef.current.scrollWidth; }, 50);
  };

  const handleRemoveTrack = (trackId?: string) => {
    if (!trackId) return;
    window.ipcRenderer.send('external-playlist-command', {
      type: 'remove-track', playlistId: activePlaylistId, trackId,
    });
  };

  const handleClose = () => {
    window.ipcRenderer.send('close-external-playlist');
  };

  const handleResizePointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    e.preventDefault();
    e.stopPropagation();
    resizeDragRef.current = {
      pointerId: e.pointerId,
      x: e.screenX,
      y: e.screenY,
      width: window.outerWidth,
      height: window.outerHeight,
    };
    e.currentTarget.setPointerCapture(e.pointerId);
  };

  const handleResizePointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    const drag = resizeDragRef.current;
    if (!drag || drag.pointerId !== e.pointerId) return;
    window.ipcRenderer.send(
      'resize-external-playlist-drag',
      drag.width + e.screenX - drag.x,
      drag.height + e.screenY - drag.y,
    );
  };

  const handleResizePointerEnd = (e: React.PointerEvent<HTMLDivElement>) => {
    if (resizeDragRef.current?.pointerId === e.pointerId) resizeDragRef.current = null;
  };

  const handleMovePointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    e.preventDefault();
    e.stopPropagation();
    moveDragRef.current = {
      pointerId: e.pointerId,
      x: e.screenX,
      y: e.screenY,
      windowX: window.screenX,
      windowY: window.screenY,
    };
    e.currentTarget.setPointerCapture(e.pointerId);
  };

  const handleMovePointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    const drag = moveDragRef.current;
    if (!drag || drag.pointerId !== e.pointerId) return;
    window.ipcRenderer.send(
      'move-external-playlist-drag',
      drag.windowX + e.screenX - drag.x,
      drag.windowY + e.screenY - drag.y,
    );
  };

  const handleMovePointerEnd = (e: React.PointerEvent<HTMLDivElement>) => {
    if (moveDragRef.current?.pointerId === e.pointerId) moveDragRef.current = null;
  };

  // ====== CONTEXT MENU HANDLERS ======
  // Close any open context menu on click anywhere
  useEffect(() => {
    const closeMenus = () => {
      setTabContextMenu(null);
      setTrackContextMenu(null);
    };
    window.addEventListener('mousedown', closeMenus);
    return () => window.removeEventListener('mousedown', closeMenus);
  }, []);

  const openTabRename = (playlistId: string) => {
    const p = playlists.find(pl => pl.id === playlistId);
    if (!p) return;
    setRenamingTabId(playlistId);
    setRenameTabInput(p.name);
    setTabContextMenu(null);
  };

  const confirmTabRename = () => {
    if (!renamingTabId) return;
    const newName = renameTabInput.trim();
    if (newName) {
      window.ipcRenderer.send('external-playlist-command', {
        type: 'rename-playlist', playlistId: renamingTabId, name: newName,
      });
    }
    setRenamingTabId(null);
    setRenameTabInput('');
  };

  const confirmDeleteTabExt = (playlistId: string) => {
    if (playlists.length <= 1) return;
    window.ipcRenderer.send('external-playlist-command', { type: 'delete-playlist', playlistId });
    setTabContextMenu(null);
  };

  const deleteTab = (playlistId: string) => {
    if (playlists.length <= 1) return;
    const pl = playlists.find(p => p.id === playlistId);
    if (pl && pl.tracks.length > 0) {
      setShowDeleteWarning(playlistId);
      setTabContextMenu(null);
    } else {
      confirmDeleteTabExt(playlistId);
    }
  };

  const openTrackInfo = (track: Track) => {
    setInfoTrack(track);
    setShowInfoModal(true);
    setTrackContextMenu(null);
  };

  // Mouse hover tooltip handlers (same as original playlist in App.tsx)
  const handleMouseEnter = (e: React.MouseEvent, track: Track) => {
    if (!track.url.startsWith('media:')) return;
    const x = e.clientX;
    const y = e.clientY;
    if (hoverTimerRef.current) clearTimeout(hoverTimerRef.current);
    hoverTimerRef.current = setTimeout(async () => {
      const filePath = track.url.replace('media:', '');
      try {
        const info = await window.electronAPI.getFileInfo(filePath, false);
        if (info) {
          const tooltipW = 280;
          const tooltipH = 280;
          const pad = 15;
          let posX = x + pad;
          let posY = y + pad;
          if (posX + tooltipW > window.innerWidth) posX = x - tooltipW - pad;
          if (posY + tooltipH > window.innerHeight) posY = y - tooltipH - pad;
          posX = Math.max(10, Math.min(posX, window.innerWidth - tooltipW - 10));
          posY = Math.max(10, Math.min(posY, window.innerHeight - tooltipH - 10));
          setTooltip({ x: posX, y: posY, track, info });
        }
      } catch { }
    }, 1500);
  };

  const handleMouseLeave = () => {
    if (hoverTimerRef.current) clearTimeout(hoverTimerRef.current);
    setTooltip(null);
  };

  const handleMouseMove = (e: React.MouseEvent, track: Track) => {
    if (tooltip) setTooltip(null);
    if (hoverTimerRef.current) clearTimeout(hoverTimerRef.current);
    handleMouseEnter(e, track);
  };

  const deleteTrack = (trackId: string) => {
    handleRemoveTrack(trackId);
    setTrackContextMenu(null);
  };

  // ====== FILTERED TRACKS ======
  const filteredTracks = searchQuery
    ? tracks.filter(t =>
      t.title.toLowerCase().includes(searchQuery.toLowerCase()) ||
      (t.artist && t.artist.toLowerCase().includes(searchQuery.toLowerCase()))
    )
    : tracks;

  // ====== RENDER DISPLAY ======
  const renderDisplay = (track: Track | null, displayIdx: 0 | 1 | 2, label: string) => {
    const colorIdx = displayColorIdx[displayIdx];
    const color = DISPLAY_COLORS[colorIdx];
    const trackFormat = track && track.url ? (track.url.startsWith('media:') ? track.url.split('.').pop()?.toUpperCase() : 'WEB') : '';
    return (
      <div
        onContextMenu={(e) => {
          e.preventDefault();
          cycleDisplayColor(displayIdx);
        }}
        title={t('colorChangeHint') as string}
        style={{
          flex: 1,
          height: '18px',
          background: color.bg,
          border: (displayIdx === 1 && isPlaying) ? `2px solid ${color.border}` : '2px solid #000',
          borderRadius: '6px',
          boxShadow: (displayIdx === 1 && isPlaying)
            ? `inset 0 4px 15px rgba(0,0,0,0.9), 0 1px 0 rgba(255,255,255,0.05), 0 0 12px ${color.glow}, 0 0 22px ${color.glow}, 0 0 12px ${color.glow}`
            : 'inset 0 4px 15px rgba(0,0,0,0.9), 0 1px 0 rgba(255,255,255,0.05)',
          position: 'relative',
          overflow: 'hidden',
          userSelect: 'none',
          cursor: 'pointer',
          display: 'flex',
          flexDirection: 'column',
          alignItems: 'center',
          justifyContent: 'center',
          padding: '12px',
          minWidth: 0
        }}
      >
        {/* Top gloss */}
        <div style={{
          position: 'absolute', top: 0, left: 0, right: 0, height: '40%',
          background: 'linear-gradient(180deg, rgba(255,255,255,0.12) 0%, rgba(255,255,255,0) 100%)',
          pointerEvents: 'none', zIndex: 1
        }} />
        {/* Label */}
        <div style={{
          position: 'absolute', top: '8px', left: 0, right: 0,
          display: 'flex', justifyContent: displayIdx === 1 ? 'space-between' : 'center', alignItems: 'center',
          padding: displayIdx === 1 ? '0 6px' : '0',
          fontSize: '9px',
          fontWeight: 800,
          opacity: 0.6,
          letterSpacing: '0.1em',
          textTransform: 'uppercase',
          color: '#ffffff'
        }}>
          {displayIdx === 1 ? (
            isPlaying ? (
              <>
                <span style={{ fontFamily: "'Courier New', Courier, monospace", fontWeight: 700 }}>{currentTrack && currentTrack.title ? formatTime(elapsed) : '--:--'}</span>
                <span>{label}</span>
                <span style={{ fontFamily: "'Courier New', Courier, monospace", fontWeight: 700 }}>{currentTrack && currentTrack.title && remaining > 0 ? `-${formatTime(remaining)}` : '--:--'}</span>
              </>
            ) : (
              <span style={{ textAlign: 'center', width: '100%' }}>{label}</span>
            )
          ) : (
            <span style={{ textAlign: 'center', width: '100%' }}>{label}</span>
          )}
        </div>
        {/* Track info */}
        <div style={{
          position: 'relative', zIndex: 2,
          width: '100%',
          textAlign: 'center',
          paddingTop: '18px',
          fontFamily: "'Courier New', Courier, monospace"
        }}>
          {track && track.title && (displayIdx !== 1 || isPlaying) ? (
            <>
              {displayIdx === 1 ? (
                <div style={{
                  overflow: 'hidden', whiteSpace: 'nowrap', width: '100%',
                  color: '#ffffff', fontSize: '13px', fontWeight: 'bold',
                  textShadow: '0 0 4px rgba(255,255,255,0.9), 0 0 10px rgba(255,255,255,0.5)'
                }}>
                  <span className="ep-marquee">
                    {track.title + (track.artist ? ` — ${track.artist}` : '') + `  [${trackFormat}]`}&nbsp;&nbsp;&nbsp;&nbsp;{track.title + (track.artist ? ` — ${track.artist}` : '') + `  [${trackFormat}]`}
                  </span>
                </div>
              ) : (
                <div style={{
                  color: '#ffffff',
                  fontSize: '13px',
                  fontWeight: 'bold',
                  textShadow: '0 0 4px rgba(255,255,255,0.9), 0 0 10px rgba(255,255,255,0.5)',
                  whiteSpace: 'nowrap',
                  overflow: 'hidden',
                  textOverflow: 'ellipsis',
                  maxWidth: '100%'
                }}>
                  {track.title.length > 22 ? track.title.slice(0, 22) + '..' : track.title}
                </div>
              )}
            </>
          ) : (
            <div style={{
              color: 'rgba(255,255,255,0.4)',
              fontSize: '11px',
              fontWeight: 'bold',
              fontStyle: 'italic',
              textShadow: '0 0 4px rgba(255,255,255,0.3)'
            }}>
              {t('noTrack') as string}
            </div>
          )}
        </div>
      </div>
    );
  };

  return (
    <div
      style={{
        background: 'transparent',
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
        height: '100vh',
        width: '100vw',
        padding: '12px',
        overflow: 'hidden',
        boxSizing: 'border-box',
        userSelect: 'none',
        WebkitUserSelect: 'none'
      }}
    >
      <div
        className="settings-modal glass"
        style={{
          width: '100%',
          height: '100%',
          maxWidth: '100%',
          position: 'relative',
          display: 'flex',
          flexDirection: 'column',
          overflow: 'hidden',
          userSelect: 'none',
          WebkitUserSelect: 'none'
        }}
      >
        {/* Header */}
        <div
          className="settings-header"
          style={{
            flexShrink: 0,
            WebkitAppRegion: 'drag',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between'
          } as any}
        >
          <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
            <span style={{ fontSize: '13px', fontWeight: 800, letterSpacing: '0.05em' }}>
              {t('externalPlaylistTitle') as string}
            </span>
          </div>
          <div style={{
            position: 'absolute', left: '50%', transform: 'translateX(-50%)',
            display: 'flex', alignItems: 'center', gap: '10px',
            fontSize: '10px', fontWeight: 700, opacity: 0.7,
            fontFamily: "'Courier New', Courier, monospace",
            letterSpacing: '0.04em',
            WebkitAppRegion: 'no-drag',
            userSelect: 'none'
          } as any}>
            <span>{dateStr}</span>
            <span onClick={() => setUse24Hour(v => !v)} style={{ color: 'var(--accent)', fontWeight: 900, fontSize: '11px', cursor: 'pointer' }} title={use24Hour ? '24h' : '12h'}>{timeStr}</span>
          </div>
          <button
            onClick={handleClose}
            className="control-btn"
            style={{ WebkitAppRegion: 'no-drag' } as any}
            title={t('closeExternalPlaylist') as string}
          >
            <X size={16} />
          </button>
        </div>

        {/* Content */}
        <div
          style={{
            display: 'flex',
            flexDirection: 'column',
            flex: 1,
            minHeight: 0,
            padding: '14px',
            gap: '12px'
          }}
        >
          {!displaysAtBottom && (
            <div style={{ display: 'flex', gap: '12px', flexShrink: 0 }}>
              {renderDisplay(previousTrack, 0, t('previousTrack') as string)}
              {renderDisplay(currentTrack, 1, t('nowPlaying') as string)}
              {renderDisplay(displayedNextTrack, 2, t('nextTrack') as string)}
            </div>
          )}

          {/* Playlist section */}
          <div
            className="playlist-side"
            style={{
              width: '100%',
              maxWidth: 'none',
              flex: 1,
              display: 'flex',
              flexDirection: 'column',
              minHeight: 0,
              background: 'rgba(0,0,0,0.16)',
              border: '1px solid rgba(255,255,255,0.05)',
              borderRadius: '8px',
              overflow: 'hidden'
            }}
          >
            {/* Header */}
            <div className="playlist-header">
              <span className="playlist-title" style={{ userSelect: 'none' }}>
                {t('tracks') as string} ({tracks.length})
              </span>
              <div style={{ display: 'flex', gap: '2px' }}>
                <button onClick={() => window.ipcRenderer.send('external-trigger-add-files')} title={t('addFiles') as string} className="secondary-btn"><Plus size={14} /></button>
                <button onClick={() => window.ipcRenderer.send('external-trigger-add-folder')} title={t('addFolder') as string} className="secondary-btn"><FolderOpen size={14} /></button>
                {showWebUrlIcon && <button onClick={() => window.ipcRenderer.send('external-trigger-add-url')} title={t('addUrl') as string} className="secondary-btn"><Globe size={14} /></button>}
                {showWebRadiosIcon && <button onClick={() => window.ipcRenderer.send('external-trigger-add-radios')} title={t('webRadios') as string} className="secondary-btn" style={{ color: '#10b981' }}><Radio size={14} /></button>}
                {showJamendoIcon && <button onClick={() => window.ipcRenderer.send('external-trigger-add-jamendo')} title="Jamendo" className="secondary-btn" style={{ color: 'var(--accent)', fontWeight: 'bold', fontSize: '9px' }}>JAM</button>}
                {showAudiusIcon && <button onClick={() => window.ipcRenderer.send('open-audius')} title={(t('audiusTitle') as string) || 'Audius'} className="secondary-btn" style={{ color: '#c084fc', fontWeight: 'bold', fontSize: '9px' }}>AUD</button>}
                {showClockIcon && <button onClick={() => window.ipcRenderer.send('open-clock')} title={t('clock') as string} className="secondary-btn"><ClockIcon size={14} /></button>}
                <button
                  onClick={() => handleRemoveTrack()}
                  title={t('removeSelected') as string}
                  className="secondary-btn"
                >
                  <Trash2 size={14} />
                </button>
                <button
                  onClick={() => setDisplaysAtBottom(v => !v)}
                  title={displaysAtBottom ? (t('displaysAtTop') as string) : (t('displaysAtBottom') as string)}
                  className="secondary-btn"
                  style={{ color: displaysAtBottom ? 'var(--accent)' : undefined }}
                >
                  <LayoutList size={14} />
                </button>
              </div>
            </div>

            {/* Tabs */}
            <div style={{ display: 'flex', background: 'rgba(255,255,255,0.01)', borderBottom: '1px solid rgba(255,255,255,0.03)', alignItems: 'center', padding: '0 4px', overflow: 'hidden' }}>
              <button
                onClick={() => { if (tabsRef.current) tabsRef.current.scrollLeft -= 50; }}
                style={{ padding: '4px', background: 'transparent', border: 'none', color: 'var(--text-main)', opacity: 0.5, cursor: 'pointer', display: 'flex', alignItems: 'center', justifyContent: 'center' }}
                title="Scroll Left"
              >
                <ChevronLeft size={14} />
              </button>
              <div
                ref={tabsRef}
                onWheel={(e) => { if (tabsRef.current) tabsRef.current.scrollLeft += e.deltaY; }}
                style={{ display: 'flex', gap: '4px', overflowX: 'auto', flex: 1, padding: '6px 0', scrollbarWidth: 'none', WebkitOverflowScrolling: 'touch' }}
              >
                {playlists.map(p => (
                  <div
                    key={p.id}
                    onClick={() => handleSwitchPlaylist(p.id)}
                    onContextMenu={(e) => {
                      e.preventDefault();
                      e.stopPropagation();
                      setTrackContextMenu(null);
                      setTabContextMenu({ x: e.clientX, y: e.clientY, playlistId: p.id });
                    }}
                    className={activePlaylistId === p.id ? 'active-tab' : ''}
                    style={{
                      padding: '4px 10px',
                      fontSize: '10px',
                      cursor: 'pointer',
                      userSelect: 'none',
                      background: activePlaylistId === p.id ? 'rgba(255,255,255,0.1)' : 'transparent',
                      borderRadius: '4px',
                      whiteSpace: 'nowrap',
                      borderBottom: activePlaylistId === p.id ? `2px solid var(--accent)` : '2px solid transparent',
                      transition: 'all 0.2s',
                      color: activePlaylistId === p.id ? 'var(--text-main)' : 'var(--text-dim)'
                    }}
                  >
                    {p.name}
                  </div>
                ))}
                <button
                  onClick={handleAddPlaylist}
                  style={{ padding: '4px 6px', background: 'transparent', border: 'none', color: 'var(--text-main)', opacity: 0.5, cursor: 'pointer', display: 'flex', alignItems: 'center', justifyContent: 'center' }}
                >
                  <Plus size={12} />
                </button>
              </div>
              <button
                onClick={() => { if (tabsRef.current) tabsRef.current.scrollLeft += 50; }}
                style={{ padding: '4px', background: 'transparent', border: 'none', color: 'var(--text-main)', opacity: 0.5, cursor: 'pointer', display: 'flex', alignItems: 'center', justifyContent: 'center' }}
                title="Scroll Right"
              >
                <ChevronRight size={14} />
              </button>
            </div>

            {/* Track list */}
            {activePlaylist && (
              <Reorder.Group
                axis="y"
                values={tracks}
                onReorder={(newTracks) => {
                  window.ipcRenderer.send('external-playlist-command', {
                    type: 'reorder-tracks', playlistId: activePlaylistId, tracks: newTracks,
                  });
                }}
                className="playlist-items"
                style={{ flex: 1, overflowY: 'auto' }}
              >
                {filteredTracks.map((track) => (
                  <Reorder.Item
                    key={track.id}
                    value={track}
                    className={`track-item ${currentTrack.id === track.id ? 'playing' : ''}`}
                    onDoubleClick={() => handleTrackDoubleClick(track)}
                    onContextMenu={(e) => {
                      e.preventDefault();
                      e.stopPropagation();
                      setTabContextMenu(null);
                      setTrackContextMenu({ x: e.clientX, y: e.clientY, trackId: track.id });
                    }}
                    onMouseEnter={(e) => handleMouseEnter(e, track)}
                    onMouseLeave={handleMouseLeave}
                    onMouseMove={(e) => handleMouseMove(e, track)}
                    style={{ cursor: 'pointer', fontSize: `${playlistFontSize}px` }}
                  >
                    <div style={{
                      fontSize: '7px',
                      fontWeight: 800,
                      width: '26px',
                      textAlign: 'center',
                      color: currentTrack.id === track.id ? 'var(--accent)' : 'var(--text-dim)',
                      border: `1px solid ${currentTrack.id === track.id ? 'var(--accent-glow)' : 'var(--border)'}`,
                      borderRadius: '3px',
                      padding: '2px 0',
                      flexShrink: 0
                    }}>
                      {track.url.startsWith('media:') ? track.url.split('.').pop()?.toUpperCase() : 'WEB'}
                    </div>
                    <div className="track-item-info">
                      {showTrackArtist ? (
                        <>
                          <div className="track-item-title" style={{ fontSize: `${playlistFontSize}px` }}>{track.title}</div>
                          {track.artist && <div className="track-item-artist" style={{ fontSize: `${playlistFontSize - 2}px` }}>{track.artist}</div>}
                        </>
                      ) : (
                        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', width: '100%' }}>
                          <div className="track-item-title" style={{ fontSize: `${playlistFontSize}px` }}>{track.title}</div>
                          {track.artist && <div className="track-item-artist" style={{ fontSize: `${playlistFontSize - 2}px`, textAlign: 'right', marginLeft: 'auto' }}>{track.artist}</div>}
        </div>
                      )}
                    </div>
                    <div className="track-item-duration" style={{ fontSize: `${playlistFontSize - 2}px` }}>{track.duration}</div>
                  </Reorder.Item>
                ))}
              </Reorder.Group>
            )}

            {/* Footer */}
            <div className="playlist-footer" style={{ padding: '8px 12px', background: 'rgba(255,255,255,0.02)', borderTop: '1px solid rgba(255,255,255,0.05)', display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
              <div style={{ display: 'flex', gap: '8px' }}>
                <button onClick={() => window.ipcRenderer.send('external-trigger-load-playlist')} className="secondary-btn" title={t('loadPlaylist') as string}>
                  <Upload size={14} />
                </button>
                <button onClick={() => window.ipcRenderer.send('external-trigger-save-playlist')} className="secondary-btn" title={t('savePlaylist') as string}>
                  <Save size={14} />
                </button>
              </div>
              <div style={{ display: 'flex', alignItems: 'center', gap: '6px', background: 'rgba(0,0,0,0.2)', padding: '4px 10px', borderRadius: '12px', flex: 1, maxWidth: '200px', margin: '0 10px' }}>
                <Search size={10} style={{ opacity: 0.4 }} />
                <input
                  type="text"
                  placeholder={t('search') as string}
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  style={{ background: 'transparent', border: 'none', color: 'var(--text-main)', fontSize: '10px', outline: 'none', width: '100%' }}
                />
              </div>
              <div style={{ display: 'flex', gap: '12px' }}>
                <button
                  onClick={() => {
                    const newShuffle = !isShuffle;
                    window.ipcRenderer.send('external-playlist-command', { type: 'set-shuffle', value: newShuffle });
                  }}
                  className={`secondary-btn ${isShuffle ? 'active' : ''}`}
                  style={{ color: isShuffle ? 'var(--accent)' : 'var(--text-main)', opacity: isShuffle ? 1 : 0.4 }}
                  title={t('shuffle') as string}
                >
                  <Shuffle size={14} />
                </button>
                <button
                  onClick={() => {
                    const modes: RepeatMode[] = ['none', 'all', 'one'];
                    const newMode = modes[(modes.indexOf(repeatMode) + 1) % modes.length];
                    window.ipcRenderer.send('external-playlist-command', { type: 'set-repeat-mode', value: newMode });
                  }}
                  className={`secondary-btn ${repeatMode !== 'none' ? 'active' : ''}`}
                  style={{ color: repeatMode !== 'none' ? 'var(--accent)' : 'var(--text-main)', opacity: repeatMode !== 'none' ? 1 : 0.4 }}
                  title={repeatMode === 'none' ? t('none') as string : repeatMode === 'all' ? t('all') as string : t('one') as string}
                >
                  {repeatMode === 'one' ? <Repeat1 size={14} /> : <Repeat size={14} />}
                </button>
              </div>
            </div>
          </div>
          {displaysAtBottom && (
            <div style={{ display: 'flex', gap: '12px', flexShrink: 0 }}>
              {renderDisplay(previousTrack, 0, t('previousTrack') as string)}
              {renderDisplay(currentTrack, 1, t('nowPlaying') as string)}
              {renderDisplay(displayedNextTrack, 2, t('nextTrack') as string)}
            </div>
          )}
        </div>
        <div
          aria-label="Move playlist window"
          title="Move window"
          onPointerDown={handleMovePointerDown}
          onPointerMove={handleMovePointerMove}
          onPointerUp={handleMovePointerEnd}
          onPointerCancel={handleMovePointerEnd}
          onLostPointerCapture={handleMovePointerEnd}
          style={{
            position: 'absolute',
            right: '25px',
            bottom: '3px',
            width: '22px',
            height: '22px',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            color: 'var(--accent)',
            cursor: 'move',
            touchAction: 'none',
            opacity: 0.38,
            transition: 'opacity 0.15s ease',
            WebkitAppRegion: 'no-drag',
          } as any}
          onPointerEnter={(e) => { e.currentTarget.style.opacity = '0.75'; }}
          onPointerLeave={(e) => { if (!moveDragRef.current) e.currentTarget.style.opacity = '0.38'; }}
        >
          <Move size={14} strokeWidth={1.7} style={{ pointerEvents: 'none' }} />
        </div>
        <div
          aria-label="Resize playlist window"
          title="Resize window"
          onPointerDown={handleResizePointerDown}
          onPointerMove={handleResizePointerMove}
          onPointerUp={handleResizePointerEnd}
          onPointerCancel={handleResizePointerEnd}
          onLostPointerCapture={handleResizePointerEnd}
          style={{
            position: 'absolute',
            right: '3px',
            bottom: '3px',
            width: '22px',
            height: '22px',
            display: 'flex',
            alignItems: 'flex-end',
            justifyContent: 'flex-end',
            cursor: 'nwse-resize',
            touchAction: 'none',
            opacity: 0.5,
            transition: 'opacity 0.15s ease',
            WebkitAppRegion: 'no-drag',
          } as any}
          onPointerEnter={(e) => { e.currentTarget.style.opacity = '0.85'; }}
          onPointerLeave={(e) => { if (!resizeDragRef.current) e.currentTarget.style.opacity = '0.5'; }}
        >
          <svg width="17" height="17" viewBox="0 0 18 18" aria-hidden="true" style={{ pointerEvents: 'none' }}>
            <path d="M4 16 16 4v12H4Z" fill="var(--accent)" fillOpacity="0.28" />
            <path d="M8 16 16 8M12 16l4-4" fill="none" stroke="var(--accent)" strokeOpacity="0.7" strokeWidth="1.3" strokeLinecap="round" />
          </svg>
        </div>
      </div>

      {/* Tab context menu */}
      {tabContextMenu && (
        <div
          style={{ position: 'fixed', top: tabContextMenu.y, left: tabContextMenu.x, zIndex: 10000 }}
          className="context-menu glass"
        >
          <button onMouseDown={(e) => { e.stopPropagation(); openTabRename(tabContextMenu.playlistId); }} className="menu-item">
            <Edit size={12} /> <span>{t('rename') as string}</span>
          </button>
          {playlists.length > 1 && (
            <button onMouseDown={(e) => { e.stopPropagation(); deleteTab(tabContextMenu.playlistId); }} className="menu-item delete">
              <Trash2 size={12} /> <span>{t('deletePlaylist') as string}</span>
            </button>
          )}
        </div>
      )}

      {/* Track context menu */}
      {trackContextMenu && (
        <div
          style={{ position: 'fixed', top: trackContextMenu.y, left: trackContextMenu.x, zIndex: 10000 }}
          className="context-menu glass"
        >
          <button onMouseDown={(e) => {
            e.stopPropagation();
            const track = tracks.find(tk => tk.id === trackContextMenu.trackId);
            if (track) openTrackInfo(track);
          }} className="menu-item">
            <Info size={12} /> <span>{t('info') as string}</span>
          </button>
          <button onMouseDown={(e) => { e.stopPropagation(); deleteTrack(trackContextMenu.trackId); }} className="menu-item delete">
            <Trash2 size={12} /> <span>{t('removeFromPlaylist') as string}</span>
          </button>
        </div>
      )}

      {/* Rename tab modal */}
      {renamingTabId && (
        <div style={{ position: 'fixed', inset: 0, background: 'rgba(0,0,0,0.5)', display: 'flex', alignItems: 'center', justifyContent: 'center', zIndex: 10001 }}>
          <div className="settings-modal glass" style={{ width: '320px', padding: '20px' }}>
            <h3 style={{ fontSize: '13px', fontWeight: 800, marginBottom: '12px' }}>{t('renamePlaylist') as string}</h3>
            <input
              type="text"
              value={renameTabInput}
              onChange={(e) => setRenameTabInput(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === 'Enter') confirmTabRename();
                if (e.key === 'Escape') { setRenamingTabId(null); setRenameTabInput(''); }
              }}
              maxLength={12}
              style={{ width: '100%', padding: '8px', background: 'rgba(0,0,0,0.2)', color: 'var(--text-main)', border: '1px solid rgba(255,255,255,0.1)', borderRadius: '4px', marginBottom: '12px', outline: 'none' }}
              autoFocus
            />
            <div style={{ display: 'flex', gap: '8px' }}>
              <button onClick={confirmTabRename} className="primary-btn" style={{ flex: 1, padding: '8px', background: 'var(--accent)', color: 'var(--text-on-accent)', border: 'none', borderRadius: '4px', fontWeight: 700, cursor: 'pointer' }}>{t('save') as string}</button>
              <button onClick={() => { setRenamingTabId(null); setRenameTabInput(''); }} className="primary-btn" style={{ flex: 1, padding: '8px', background: 'var(--bg-card)', color: 'var(--text-main)', border: '1px solid var(--border)', borderRadius: '4px', fontWeight: 700, cursor: 'pointer' }}>{t('cancel') as string}</button>
            </div>
          </div>
        </div>
      )}

      {/* Delete warning modal */}
      {showDeleteWarning && (
        <div style={{ position: 'fixed', inset: 0, background: 'rgba(0,0,0,0.5)', display: 'flex', alignItems: 'center', justifyContent: 'center', zIndex: 10001 }}>
          <div className="settings-modal glass" style={{ width: '320px', padding: '24px', textAlign: 'center' }}>
            <div style={{ fontSize: '10px', fontWeight: 800, opacity: 0.5, letterSpacing: '0.08em', textTransform: 'uppercase', marginBottom: '4px' }}>{t('deletePlaylist') as string}</div>
            <p style={{ fontSize: '11px', opacity: 0.7, marginBottom: '20px', lineHeight: '1.5' }}>
              {t('deleteWarning') as string}
            </p>
            <div style={{ display: 'flex', flexDirection: 'column', gap: '8px' }}>
              <button onClick={() => { confirmDeleteTabExt(showDeleteWarning); setShowDeleteWarning(null); }} className="primary-btn" style={{ background: '#ef4444', color: 'var(--text-main)', border: 'none', padding: '10px', borderRadius: '6px', fontWeight: 'bold', fontSize: '11px', cursor: 'pointer' }}>{(t('delete') as string || 'DELETE').toUpperCase()}</button>
              <button onClick={() => setShowDeleteWarning(null)} className="primary-btn" style={{ background: 'transparent', color: 'var(--text-main)', border: '1px solid var(--border)', padding: '10px', borderRadius: '6px', fontWeight: 'bold', fontSize: '11px', cursor: 'pointer', opacity: 0.7 }}>{(t('cancel') as string || 'CANCEL').toUpperCase()}</button>
            </div>
          </div>
        </div>
      )}

      {/* Track Info Modal */}
      {showInfoModal && infoTrack && (
        <div style={{ position: 'fixed', inset: 0, background: 'rgba(0,0,0,0.5)', display: 'flex', alignItems: 'center', justifyContent: 'center', zIndex: 10001 }}>
          <div className="settings-modal glass" style={{ width: '400px', maxHeight: '80vh', padding: '20px', overflow: 'auto' }}>
            <div className="settings-header">
              <h2 style={{ fontSize: '13px', fontWeight: 800, letterSpacing: '0.05em' }}>FILE INFO</h2>
              <button onClick={() => setShowInfoModal(false)} className="control-btn"><X size={16} /></button>
            </div>
            <div style={{ display: 'flex', flexDirection: 'column', gap: '12px', marginTop: '12px' }}>
              <div style={{ width: '100%', height: '180px', background: 'rgba(0,0,0,0.3)', borderRadius: '8px', display: 'flex', alignItems: 'center', justifyContent: 'center', overflow: 'hidden' }}>
                {infoTrack.image ? (
                  <img src={infoTrack.image} alt="" style={{ width: '100%', height: '100%', objectFit: 'cover' }} />
                ) : (
                  <div style={{ fontSize: '11px', fontWeight: 800, color: 'rgba(255,255,255,0.3)', textTransform: 'uppercase', letterSpacing: '0.1em' }}>
                    {infoTrack.url.split('.').pop()?.toUpperCase() || 'AUDIO'}
                  </div>
                )}
              </div>
              <div>
                <div style={{ fontSize: '10px', fontWeight: 800, opacity: 0.5, letterSpacing: '0.08em', textTransform: 'uppercase', marginBottom: '4px' }}>{t('title') as string || 'TITLE'}</div>
                <div style={{ fontSize: '12px', fontWeight: 700, color: 'var(--text-main)' }}>{infoTrack.title}</div>
              </div>
              <div>
                <div style={{ fontSize: '10px', fontWeight: 800, opacity: 0.5, letterSpacing: '0.08em', textTransform: 'uppercase', marginBottom: '4px' }}>{t('artist') as string || 'ARTIST'}</div>
                <div style={{ fontSize: '12px', fontWeight: 700, color: 'var(--text-main)' }}>{infoTrack.artist || '—'}</div>
              </div>
              <div>
                <div style={{ fontSize: '10px', fontWeight: 800, opacity: 0.5, letterSpacing: '0.08em', textTransform: 'uppercase', marginBottom: '4px' }}>{t('duration') as string || 'DURATION'}</div>
                <div style={{ fontSize: '12px', fontWeight: 700, color: 'var(--text-main)' }}>{infoTrack.duration}</div>
              </div>
              <div>
                <div style={{ fontSize: '10px', fontWeight: 800, opacity: 0.5, letterSpacing: '0.08em', textTransform: 'uppercase', marginBottom: '4px' }}>PATH</div>
                <div style={{ fontSize: '9px', opacity: 0.5, lineHeight: '1.4', wordBreak: 'break-all' }}>{infoTrack.url}</div>
              </div>
            </div>
            <button onClick={() => setShowInfoModal(false)} className="primary-btn" style={{ width: '100%', marginTop: '16px', padding: '10px', background: 'var(--bg-card)', color: 'var(--text-main)', border: '1px solid var(--border)', borderRadius: '8px', fontWeight: 800, cursor: 'pointer', fontSize: '12px', letterSpacing: '0.05em' }}>
              {t('close') as string}
            </button>
          </div>
        </div>
      )}

      <style>{`
        @keyframes ep-marquee-scroll {
          0% { transform: translateX(0); }
          100% { transform: translateX(-50%); }
        }
        .ep-marquee {
          display: inline-block;
          white-space: nowrap;
          animation: ep-marquee-scroll 15s linear infinite;
        }
      `}</style>

      {/* Tooltip */}
      {tooltip && (
        <div
          className="info-tooltip glass"
          style={{
            position: 'fixed',
            top: tooltip.y,
            left: tooltip.x,
            zIndex: 10002,
            width: '280px',
            padding: '12px',
            borderRadius: '8px',
            fontSize: '10px',
            pointerEvents: 'none'
          }}
        >
          <div style={{ display: 'flex', flexDirection: 'column', gap: '6px' }}>
            {tooltip.info?.image && (
              <div style={{ width: '100%', height: '120px', borderRadius: '6px', overflow: 'hidden', background: 'rgba(0,0,0,0.3)' }}>
                <img src={tooltip.info.image} alt="" style={{ width: '100%', height: '100%', objectFit: 'cover' }} />
              </div>
            )}
            <div>
              <div style={{ fontSize: '8px', fontWeight: 800, opacity: 0.5, letterSpacing: '0.1em', textTransform: 'uppercase', marginBottom: '2px' }}>{t('title') as string}</div>
              <div style={{ fontSize: '11px', fontWeight: 700 }}>{tooltip.info?.title || tooltip.track.title}</div>
            </div>
            {(tooltip.info?.artist || tooltip.track.artist) && (
              <div>
                <div style={{ fontSize: '8px', fontWeight: 800, opacity: 0.5, letterSpacing: '0.1em', textTransform: 'uppercase', marginBottom: '2px' }}>{t('artist') as string}</div>
                <div style={{ fontSize: '11px', fontWeight: 700 }}>{tooltip.info?.artist || tooltip.track.artist}</div>
              </div>
            )}
            <div>
              <div style={{ fontSize: '8px', fontWeight: 800, opacity: 0.5, letterSpacing: '0.1em', textTransform: 'uppercase', marginBottom: '2px' }}>{t('duration') as string}</div>
              <div style={{ fontSize: '11px', fontWeight: 700 }}>{tooltip.info?.duration || tooltip.track.duration}</div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
