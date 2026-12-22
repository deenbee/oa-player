import React, { useState, useMemo, useEffect, useRef, useCallback } from 'react'
import { Play, Pause, SkipForward, SkipBack, Volume2, List, Settings as SettingsIcon, Minus, Square, X, Music, Search, Plus, FolderOpen, Trash2, Info, Globe, Activity, BarChart2, Waves, Sliders, Power, Shuffle, Repeat, Repeat1, Download, Upload, Save, AlertTriangle, Edit, Radio, LogOut, GripVertical, ExternalLink, RefreshCw, AlignLeft, PaintBucket, Keyboard, Circle, ChevronLeft, ChevronRight, Layers, Box, Clock, Disc3 } from 'lucide-react'
// Ensure the rename modal imports Edit icon at top if not already imported

import { motion, AnimatePresence, useAnimation, Reorder } from 'framer-motion'
import { usePlayer } from './hooks/usePlayer'
import { player } from './audio/Player'
import { DTR_DEFAULTS } from './audio/DtrEngine'
import { OA_NATURE_DEFAULTS, setAmbientSettings, startAmbientSound, stopAmbientSound } from './audio/OaNature'
import { getClockPlaylist } from './utils/clockAudio'
import logo from './assets/OA_logo.png'
import { translations } from './translations'
import dspPresetData from './dsp_presets.json'
import { EqMode, EQ_PRESETS, EQ_FREQUENCIES, formatEqFrequency, resampleEqGains } from './utils/eqUtils'
import radiosData from './radios.json'
import { setupHotkeys, type HotkeyAction, HOTKEYS } from './hotkeys'
import { CassetteTape, CassetteDesign } from './components/CassetteTape'
import { LicenseModal } from './components/LicenseModal'
import { VinylDisk, VinylDesign } from './components/VinylDisk'
import { VinylArmTop } from './components/VinylArmTop'
import VuMeter from './components/VuMeter'
import { skinPresets } from './skin_colors'
import { useThemeSync } from './hooks/useThemeSync'


const LED_COLORS = {
  classic: {
    normal: '#22c55e',
    mid: '#eab308',
    warning: '#f97316',
    peak: '#ef4444'
  },
  cyber: {
    normal: '#3b82f6',
    mid: '#00f0ff',
    warning: '#a855f7',
    peak: '#d946ef'
  },
  aurora: {
    normal: '#00f5d4',
    mid: '#8b5cf6',
    warning: '#ec4899',
    peak: '#facc15'
  }
};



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

const normalizePlaylistTab = (playlist: any, fallbackName = 'Default'): PlaylistTab => ({
  id: typeof playlist?.id === 'string' ? playlist.id : `pl-${Date.now()}`,
  name: typeof playlist?.name === 'string' ? playlist.name : fallbackName,
  tracks: Array.isArray(playlist?.tracks) ? playlist.tracks : [],
  scrollTop: Number.isFinite(Number(playlist?.scrollTop)) ? Number(playlist.scrollTop) : 0
});


interface RadioData {
  name: string;
  genre: string;
  url: string;
  image?: string;
}

declare global {
  interface Window {
    ipcRenderer: {
      send: (channel: string, ...args: any[]) => void;
      on: (channel: string, func: (...args: any[]) => void) => (() => void);
      invoke: (channel: string, ...args: any[]) => Promise<any>;
    };
    electronAPI: {
      openFiles: () => Promise<string[]>;
      openFolder: () => Promise<string[]>;
      getCover: (path: string, includeEmbedded?: boolean) => Promise<string | null>;
      getFileInfo: (path: string, includeImage?: boolean) => Promise<{
        size: string,
        format: string,
        sampleRate: number,
        bitrate: number | string,
        vbr: string,
        artist: string,
        title: string,
        year: string | number,
        label: string,
        genre: string,
        channels: string,
        bitsPerSample: string,
        lossless: string,
        duration?: number
      } | null>;
      resizeWindow: (width: number, height: number) => void;
      updateWindowMode: (mode: 'horiz-list' | 'horiz-no-list' | 'vert-list' | 'vert-no-list') => void;
      savePlaylist: (tracks: string, defaultName?: string) => Promise<boolean>;
      loadPlaylist: () => Promise<{ paths: string[], name: string } | null>;
      getDrives: () => Promise<{ name: string, path: string }[]>;
      readDirectories: (dirPath: string) => Promise<{ name: string, path: string }[]>;
      scanFoldersRecursive: (folders: string[]) => Promise<string[]>;
      readLicense: () => Promise<string>;
    }
  }
}

const isWindows = typeof window !== 'undefined' && window.navigator.userAgent.toLowerCase().includes('win');
const INITIAL_TRACKS: Track[] = []
const APP_VERSION = '1.8.1'
const GENRES = ['Rock', 'Pop', 'Electronic', 'Jazz', 'Classical', 'Hip-Hop', 'Metal', 'Blues', 'Country', 'Reggae', 'Chillout', 'Acoustic'];
const DEFAULT_NATURAL_DYNAMICS_CROSSOVERS = [60, 250, 1000, 4000, 8000];
const DEFAULT_NATURAL_DYNAMICS_INTENSITIES = new Array(6).fill(0);
type NaturalDynamicsPlacement = 'pre-tone' | 'post-stereo';
type AdvancedBassPlacement = 'pre-texture' | 'post-texture';
type DspPresetSettings = {
  [key: string]: any;
  eqMode?: EqMode;
  eqGains?: number[];
  selectedEqPreset?: string;
};
type DspPreset = {
  id: string;
  name: string;
  readonly?: boolean;
  settings: DspPresetSettings;
};

const USER_DSP_PRESETS_STORAGE_KEY = 'userDspPresets';
const SELECTED_DSP_PRESET_STORAGE_KEY = 'selectedDspPresetId';
const DEFAULT_DSP_PRESETS = ((dspPresetData as any).presets || []) as DspPreset[];
const IS_DEV_BUILD = import.meta.env.DEV;

const formatTime = (seconds: number) => {
  if (isNaN(seconds) || seconds === 0 || !isFinite(seconds)) return '0:00';
  const mins = Math.floor(seconds / 60);
  const secs = Math.floor(seconds % 60);
  return `${mins}:${secs.toString().padStart(2, '0')}`;
}

const hexToRgb = (hex: string) => {
  const clean = hex.replace('#', '');
  if (clean.length !== 6) return { r: 249, g: 115, b: 22 };
  return {
    r: parseInt(clean.slice(0, 2), 16),
    g: parseInt(clean.slice(2, 4), 16),
    b: parseInt(clean.slice(4, 6), 16)
  };
}

const hexToRgba = (hex: string, alpha: number) => {
  const r = parseInt(hex.slice(1, 3), 16);
  const g = parseInt(hex.slice(3, 5), 16);
  const b = parseInt(hex.slice(5, 7), 16);
  return `rgba(${r}, ${g}, ${b}, ${alpha})`;
};

const createWaveformPeaks = (seedText: string, count: number) => {
  let seed = 2166136261;
  for (let i = 0; i < seedText.length; i++) {
    seed ^= seedText.charCodeAt(i);
    seed = Math.imul(seed, 16777619);
  }

  const peaks: number[] = [];
  let previous = 0.45;
  for (let i = 0; i < count; i++) {
    seed = Math.imul(seed ^ (seed >>> 15), 2246822507);
    seed = Math.imul(seed ^ (seed >>> 13), 3266489909);
    const random = ((seed ^ (seed >>> 16)) >>> 0) / 4294967295;
    const envelope = 0.62 + Math.sin((i / count) * Math.PI) * 0.18;
    const peak = Math.max(0.12, Math.min(0.96, (previous * 0.42 + random * 0.58) * envelope));
    peaks.push(peak);
    previous = peak;
  }
  return peaks;
}

const WaveformProgress = ({
  trackKey,
  progress,
  duration,
  currentTime,
  displayDuration,
  accentColor,
  restColor,
  onSeek
}: {
  trackKey: string;
  progress: number;
  duration: number;
  currentTime: number;
  displayDuration: string;
  accentColor: string;
  restColor: string;
  onSeek: (percent: number) => void;
}) => {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const peaks = useMemo(() => createWaveformPeaks(trackKey || 'empty-waveform', 180), [trackKey]);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const dpr = window.devicePixelRatio || 1;
    const rect = canvas.getBoundingClientRect();
    const width = Math.max(1, Math.floor(rect.width));
    const height = Math.max(1, Math.floor(rect.height));
    canvas.width = width * dpr;
    canvas.height = height * dpr;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.clearRect(0, 0, width, height);

    const { r, g, b } = hexToRgb(accentColor);
    const playedColor = `rgb(${r}, ${g}, ${b})`;
    const restColorStr = restColor;
    const mid = height / 2;
    const gap = 1.4;
    const barWidth = Math.max(1, (width - (peaks.length - 1) * gap) / peaks.length);
    const playedX = width * Math.max(0, Math.min(1, progress || 0));

    peaks.forEach((peak, index) => {
      const x = index * (barWidth + gap);
      const barHeight = Math.max(2, peak * height * 0.86);
      const y = mid - barHeight / 2;
      ctx.fillStyle = x <= playedX ? playedColor : restColorStr;
      ctx.globalAlpha = x <= playedX ? 0.95 : 0.82;
      ctx.fillRect(x, y, barWidth, barHeight);
    });

    ctx.globalAlpha = 1;
    ctx.fillStyle = `rgba(${r}, ${g}, ${b}, 0.9)`;
    ctx.fillRect(Math.max(0, playedX - 1), 2, 1, height - 4);
  }, [accentColor, restColor, peaks, progress]);

  const handlePointer = (e: React.MouseEvent<HTMLCanvasElement>) => {
    const rect = e.currentTarget.getBoundingClientRect();
    onSeek(Math.max(0, Math.min(1, (e.clientX - rect.left) / rect.width)));
  };

  return (
    <div className="waveform-progress">
      <canvas
        ref={canvasRef}
        className="waveform-canvas"
        onClick={handlePointer}
        onContextMenu={(e) => {
          e.preventDefault();
          onSeek(0);
        }}
      />
      <div className="time-info">
        <span>{formatTime(currentTime)}</span>
        <span>{duration > 0 ? formatTime(duration) : displayDuration}</span>
      </div>
    </div>
  );
}

const Visualizer = ({ isPlaying, mode, accentColor, isCentered, onToggleCenter }: { isPlaying: boolean, mode: 'bars' | 'oscilloscope' | 'waveform', accentColor: string, isCentered: boolean, onToggleCenter: () => void }) => {
  const canvasRef = useRef<HTMLCanvasElement>(null)
  const animationRef = useRef<number>()

  useEffect(() => {
    const canvas = canvasRef.current
    if (!canvas) return
    const ctx = canvas.getContext('2d')
    if (!ctx) return

    let analyser = player.getAnalyser()
    let dataArray = analyser ? new Uint8Array(analyser.frequencyBinCount) : new Uint8Array(1024)

    const dpr = window.devicePixelRatio || 1

    const resizeCanvas = () => {
      const rect = canvas.getBoundingClientRect()
      if (rect.width === 0 || rect.height === 0) return
      canvas.width = rect.width * dpr
      canvas.height = rect.height * dpr
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0)
    }

    resizeCanvas()
    const observer = new ResizeObserver(resizeCanvas)
    observer.observe(canvas)

    const draw = () => {
      animationRef.current = requestAnimationFrame(draw)

      // Try to get analyser again if it was null previously
      if (!analyser) {
        analyser = player.getAnalyser()
        if (analyser && dataArray.length !== analyser.frequencyBinCount) {
          dataArray = new Uint8Array(analyser.frequencyBinCount)
        }
      }

      if (!analyser) return

      if (mode === 'oscilloscope') {
        analyser.getByteTimeDomainData(dataArray)
      } else {
        analyser.getByteFrequencyData(dataArray)
      }

      const w = canvas.width / dpr
      const h = canvas.height / dpr

      if (w === 0 || h === 0) return

      ctx.clearRect(0, 0, w, h)
      ctx.lineWidth = 1.5
      ctx.strokeStyle = accentColor
      ctx.fillStyle = accentColor

      if (mode === 'bars') {
        const barCount = 40;
        const barWidth = (w / barCount)
        for (let i = 0; i < barCount; i++) {
          const val = dataArray[i * 2] * 2.5
          const barHeight = (Math.min(val, 255) / 255) * h * 0.8
          ctx.globalAlpha = 0.5
          ctx.fillRect(i * barWidth + 1, h - barHeight, barWidth - 2, barHeight)
        }
      } else if (mode === 'oscilloscope') {
        ctx.beginPath()
        const sliceWidth = w * 1.0 / analyser.frequencyBinCount
        let x = 0
        for (let i = 0; i < analyser.frequencyBinCount; i++) {
          const v = dataArray[i] / 128.0
          const y = (v * h / 2)
          if (i === 0) ctx.moveTo(x, y)
          else ctx.lineTo(x, y)
          x += sliceWidth
        }
        ctx.globalAlpha = 0.4
        ctx.stroke()
      } else if (mode === 'waveform') {
        const barWidth = (w / 30)
        for (let i = 0; i < 30; i++) {
          const val = Math.abs(dataArray[i * 3] - 128) * 2.5
          const barHeight = (Math.min(val, 128) / 128) * h / 3
          ctx.globalAlpha = 0.2
          ctx.fillRect(i * barWidth, (h / 2) - barHeight, barWidth - 2, barHeight * 2)
        }
      }
    }

    draw()
    return () => {
      if (animationRef.current) cancelAnimationFrame(animationRef.current)
      observer.disconnect()
    }
  }, [mode, accentColor, isPlaying])

  const handleContextMenu = (e: React.MouseEvent) => {
    e.preventDefault();
    onToggleCenter();
  }

  return (
    <canvas
      ref={canvasRef}
      onContextMenu={handleContextMenu}
      style={{
        position: 'absolute',
        zIndex: 10,
        opacity: isPlaying ? 1 : 0,
        transition: 'all 0.5s cubic-bezier(0.4, 0, 0.2, 1)',
        pointerEvents: 'auto',
        cursor: 'context-menu',
        maxWidth: '450px',
        ...(isCentered ? {
          bottom: '50%',
          left: '50%',
          width: '80%',
          height: '200px',
          transform: 'translate(-50%, 50%)',
          filter: 'drop-shadow(0 0 20px var(--accent-glow))',
        } : {
          bottom: '90px',
          left: '50%',
          width: '100%',
          height: '100px',
          transform: 'translateX(-50%)',
        })
      }}
    />
  )
}

function App() {

  const { isPlaying, volume, progress, duration, togglePlay, playTrack, updateVolume, seek, stop } = usePlayer()

  useEffect(() => {
    // On app start: if external playlist was left open, reset to normal
    if (localStorage.getItem('showExternalPlaylist') === 'true') {
      const prev = localStorage.getItem('externalPlaylistPrevState');
      if (prev !== null) {
        setShowPlaylist(prev === 'true');
        localStorage.removeItem('externalPlaylistPrevState');
      } else {
        setShowPlaylist(true);
      }
      setShowExternalPlaylist(false);
      localStorage.setItem('showExternalPlaylist', 'false');
    }
    window.ipcRenderer.send('app-ready');
  }, []);
  const [playlists, setPlaylists] = useState<PlaylistTab[]>(() => {
    try {
      const pData = localStorage.getItem('playlistsData')
      if (pData) {
        let parsed = JSON.parse(pData)
        const restored = parsed
          .map((p: any, index: number) => normalizePlaylistTab(p, `Playlist ${index + 1}`))
        if (restored.length === 0) {
          return [{ id: 'default', name: 'Default', tracks: [], scrollTop: 0 }]
        }
        const aId = localStorage.getItem('activePlaylistId') || 'default'
        if (!restored.find((p: PlaylistTab) => p.id === aId)) {
          localStorage.setItem('activePlaylistId', restored[0].id)
        }
        localStorage.setItem('playlistsData', JSON.stringify(restored))
        return restored
      }
      const saved = localStorage.getItem('playlist')
      let defaultTracks = []
      if (saved) {
        const parsed = JSON.parse(saved)
        defaultTracks = parsed.map((t: Track) => t.artist === 'Local File' || t.artist === '---' ? { ...t, artist: '' } : t)
      }
      return [{ id: 'default', name: 'Default', tracks: defaultTracks, scrollTop: 0 }]
    } catch (e) {
      return [{ id: 'default', name: 'Default', tracks: [], scrollTop: 0 }]
    }
  })
  const [activePlaylistId, setActivePlaylistId] = useState(() => localStorage.getItem('activePlaylistId') || 'default')
  const [playbackPlaylistId, setPlaybackPlaylistId] = useState(() => localStorage.getItem('playbackPlaylistId') || localStorage.getItem('activePlaylistId') || 'default')

  const [tracks, setTracks] = useState<Track[]>(() => {
    try {
      const pData = localStorage.getItem('playlistsData')
      const aId = localStorage.getItem('activePlaylistId') || 'default'
      if (pData) {
        const parsed = JSON.parse(pData).map((p: any, index: number) => normalizePlaylistTab(p, `Playlist ${index + 1}`))
        const p = parsed.find((x: PlaylistTab) => x.id === aId)
        if (p) return p.tracks
      }
      return []
    } catch (e) {
      return []
    }
  })
  const [currentTrack, setCurrentTrack] = useState<Track>(() => {
    try {
      const saved = localStorage.getItem('currentTrack')
      if (saved) return JSON.parse(saved)
    } catch (e) { }
    return { id: '0', title: 'No track', artist: '', duration: '--:--', url: '' }
  })
  const [previousTrack, setPreviousTrack] = useState<Track | null>(null)
  const currentTrackHistoryRef = useRef(currentTrack)
  const [showPlaylist, setShowPlaylist] = useState(true)
  const [showExternalPlaylist, setShowExternalPlaylist] = useState(() => localStorage.getItem('showExternalPlaylist') === 'true')
  const [showSettings, setShowSettings] = useState(false)
  const [settingsTab, setSettingsTab] = useState<'general' | 'appearance' | 'audio' | 'playlist'>('general')
  const [showDsp, setShowDsp] = useState(false)
  const [showEqualizer, setShowEqualizer] = useState(false)
  const [showNaturalDynamics, setShowNaturalDynamics] = useState(false)
  const [showAgc, setShowAgc] = useState(false)
  const [agcEnabled, setAgcEnabled] = useState(() => localStorage.getItem('agcEnabled') === 'true')
  const [showReverb, setShowReverb] = useState(false)
  const [reverbEnabled, setReverbEnabled] = useState(() => localStorage.getItem('reverbEnabled') === 'true')
  const [showWebUrlIcon, setShowWebUrlIcon] = useState(() => localStorage.getItem('showWebUrlIcon') !== 'false')
  const [showClockIcon, setShowClockIcon] = useState(() => localStorage.getItem('showClockIcon') !== 'false')
  const [showWebRadiosIcon, setShowWebRadiosIcon] = useState(() => localStorage.getItem('showWebRadiosIcon') !== 'false')
  const [showJamendoIcon, setShowJamendoIcon] = useState(() => localStorage.getItem('showJamendoIcon') !== 'false')
  const [showTrackArtist, setShowTrackArtist] = useState(() => localStorage.getItem('showTrackArtist') !== 'false')
  const [snapEnabled, setSnapEnabled] = useState(() => localStorage.getItem('snapEnabled') !== 'false')
  const [playlistFontSize, setPlaylistFontSize] = useState<number>(() => {
    const saved = localStorage.getItem('playlistFontSize')
    return saved ? parseInt(saved) : 11
  })
  const [dspTab, setDspTab] = useState<'fx' | 'texture' | 'vinyl' | 'cassette' | 'master'>('fx')
  const [masterSourceGain, setMasterSourceGain] = useState(() => {
    const saved = localStorage.getItem('masterSourceGain');
    return saved ? parseFloat(saved) : 0;
  });
  const [masterLimiterThreshold, setMasterLimiterThreshold] = useState(() => {
    const saved = localStorage.getItem('masterLimiterThreshold');
    return saved ? parseFloat(saved) : -6;
  });
  const [masterLimiterRatio, setMasterLimiterRatio] = useState(() => {
    const saved = localStorage.getItem('masterLimiterRatio');
    return saved ? parseFloat(saved) : 10;
  });
  const [masterLimiterAttack, setMasterLimiterAttack] = useState(() => {
    const saved = localStorage.getItem('masterLimiterAttack');
    return saved ? parseFloat(saved) : 0.002;
  });
  const [masterMaximizer, setMasterMaximizer] = useState(() => localStorage.getItem('masterMaximizer') === 'true');

  const [sourceGainPeak, setSourceGainPeak] = useState(-100);
  const [showLimiterWindow, setShowLimiterWindow] = useState(false);
  const [masterLimiterEnabled, setMasterLimiterEnabled] = useState(() => localStorage.getItem('masterLimiterEnabled') !== 'false');
  const [showDigitalToReel, setShowDigitalToReel] = useState(false);
  const [digitalToReelEnabled, setDigitalToReelEnabled] = useState(() => localStorage.getItem('digitalToReelEnabled') !== 'false');
  const [oaNatureEnabled, setOaNatureEnabled] = useState(() => localStorage.getItem('oaNatureEnabled') === 'true');
  const [oaNatureMusicDepth, setOaNatureMusicDepth] = useState(() => parseFloat(localStorage.getItem('oaNatureMusicDepth') || '0'));
  const [oaNatureMasterVolume, setOaNatureMasterVolume] = useState(() => parseFloat(localStorage.getItem('oaNatureMasterVolume') || OA_NATURE_DEFAULTS.masterVolume.toString()));
  const [oaNatureRainVolume, setOaNatureRainVolume] = useState(() => parseFloat(localStorage.getItem('oaNatureRainVolume') || OA_NATURE_DEFAULTS.rainVolume.toString()));
  const [oaNatureWindVolume, setOaNatureWindVolume] = useState(() => parseFloat(localStorage.getItem('oaNatureWindVolume') || OA_NATURE_DEFAULTS.windVolume.toString()));
  const [oaNatureRainTone, setOaNatureRainTone] = useState(() => parseFloat(localStorage.getItem('oaNatureRainTone') || OA_NATURE_DEFAULTS.rainTone.toString()));
  const [oaNatureWindIntensity, setOaNatureWindIntensity] = useState(() => parseFloat(localStorage.getItem('oaNatureWindIntensity') || OA_NATURE_DEFAULTS.windIntensity.toString()));
  const [oaNatureWindowClosed, setOaNatureWindowClosed] = useState(() => localStorage.getItem('oaNatureWindowClosed') === 'true');
  const [oaNatureStereoWidth, setOaNatureStereoWidth] = useState(() => parseFloat(localStorage.getItem('oaNatureStereoWidth') || OA_NATURE_DEFAULTS.stereoWidth.toString()));
  const [oaNatureAeroPhaseDepth, setOaNatureAeroPhaseDepth] = useState(() => parseFloat(localStorage.getItem('oaNatureAeroPhaseDepth') || OA_NATURE_DEFAULTS.aeroPhaseDepth.toString()));
  const [oaNatureAeroPhaseRate, setOaNatureAeroPhaseRate] = useState(() => parseFloat(localStorage.getItem('oaNatureAeroPhaseRate') || OA_NATURE_DEFAULTS.aeroPhaseRate.toString()));
  const [oaNatureAeroPhaseWaveform, setOaNatureAeroPhaseWaveform] = useState(() => localStorage.getItem('oaNatureAeroPhaseWaveform') || OA_NATURE_DEFAULTS.aeroPhaseWaveform);
  const [oaNatureRainLoopMode, setOaNatureRainLoopMode] = useState(() => localStorage.getItem('oaNatureRainLoopMode') || OA_NATURE_DEFAULTS.rainLoopMode);
  const [oaNatureDropDensities, setOaNatureDropDensities] = useState<number[]>(() => {
    try {
      const parsed = JSON.parse(localStorage.getItem('oaNatureDropDensities') || 'null');
      return Array.isArray(parsed) ? parsed.slice(0, 5).map(value => Math.max(0, Math.min(1, Number(value) || 0))) : OA_NATURE_DEFAULTS.dropDensities;
    } catch (_) {
      return OA_NATURE_DEFAULTS.dropDensities;
    }
  });
  const [oaNatureThunderVolume, setOaNatureThunderVolume] = useState(() => parseFloat(localStorage.getItem('oaNatureThunderVolume') || OA_NATURE_DEFAULTS.thunderVolume.toString()));
  const [oaNatureThunderDensity, setOaNatureThunderDensity] = useState(() => parseFloat(localStorage.getItem('oaNatureThunderDensity') || OA_NATURE_DEFAULTS.thunderDensity.toString()));
  const [dtrDrive, setDtrDrive] = useState(() => parseFloat(localStorage.getItem('dtrDrive') || '0'));
  const [dtrTapeHiss, setDtrTapeHiss] = useState(() => parseFloat(localStorage.getItem('dtrTapeHiss') || '0.1'));
  const [dtrWowFreq, setDtrWowFreq] = useState(() => parseFloat(localStorage.getItem('dtrWowFreq') || '1.0'));
  const [dtrWowDepth, setDtrWowDepth] = useState(() => parseFloat(localStorage.getItem('dtrWowDepth') || '0.05'));
  const [dtrFlutterFreq, setDtrFlutterFreq] = useState(() => parseFloat(localStorage.getItem('dtrFlutterFreq') || '15.0'));
  const [dtrFlutterDepth, setDtrFlutterDepth] = useState(() => parseFloat(localStorage.getItem('dtrFlutterDepth') || '0.05'));
  const [dtrTapeSpeed, setDtrTapeSpeed] = useState<string>(() => localStorage.getItem('dtrTapeSpeed') || '30ips');
  const [dtrTapeWidth, setDtrTapeWidth] = useState<string>(() => localStorage.getItem('dtrTapeWidth') || '1/2');
  const [dtrAeroPhaseDepth, setDtrAeroPhaseDepth] = useState(() => parseFloat(localStorage.getItem('dtrAeroPhaseDepth') || DTR_DEFAULTS.AERO_PHASE_DEPTH.DEFAULT.toString()));
  const [dtrAeroPhaseRate, setDtrAeroPhaseRate] = useState(() => parseFloat(localStorage.getItem('dtrAeroPhaseRate') || DTR_DEFAULTS.AERO_PHASE_RATE.DEFAULT.toString()));
  const [dtrAeroPhaseWaveform, setDtrAeroPhaseWaveform] = useState(() => localStorage.getItem('dtrAeroPhaseWaveform') || DTR_DEFAULTS.AERO_PHASE_WAVEFORM.DEFAULT);
  const [showHighsExciter, setShowHighsExciter] = useState(false);
  const [showAdvancedBassWindow, setShowAdvancedBassWindow] = useState(false);
  const [showAdvancedStereoWindow, setShowAdvancedStereoWindow] = useState(false);
  const [highsExciterEnabled, setHighsExciterEnabled] = useState(() => localStorage.getItem('highsExciterEnabled') === 'true');
  const [highsExciterStrength, setHighsExciterStrength] = useState(() => {
    const saved = localStorage.getItem('highsExciterStrength');
    return saved ? parseFloat(saved) : 0.0;
  });
  const [highsExciterNoEffectBelow, setHighsExciterNoEffectBelow] = useState(() => {
    const saved = localStorage.getItem('highsExciterNoEffectBelow');
    return saved ? parseFloat(saved) : 2000;
  });
  const [highsExciterFullEffectAbove, setHighsExciterFullEffectAbove] = useState(() => {
    const saved = localStorage.getItem('highsExciterFullEffectAbove');
    return saved ? parseFloat(saved) : 6000;
  });
  const [highsExciterLpf, setHighsExciterLpf] = useState(() => {
    const saved = localStorage.getItem('highsExciterLpf');
    return saved ? parseFloat(saved) : 22100;
  });
  const [highsExciterSwapChannels, setHighsExciterSwapChannels] = useState(() => localStorage.getItem('highsExciterSwapChannels') === 'true');
  const [highsExciterInvertPhase, setHighsExciterInvertPhase] = useState(() => localStorage.getItem('highsExciterInvertPhase') === 'true');
  const [naturalDynamicsEnabled, setNaturalDynamicsEnabled] = useState(() => localStorage.getItem('naturalDynamicsEnabled') === 'true');
  const [naturalDynamicsMultiplier, setNaturalDynamicsMultiplier] = useState(() => {
    const saved = localStorage.getItem('naturalDynamicsGlobalMultiplier');
    return saved ? parseFloat(saved) : 1;
  });
  const [naturalDynamicsThreshold, setNaturalDynamicsThreshold] = useState(() => {
    const saved = localStorage.getItem('naturalDynamicsThreshold');
    return saved ? parseFloat(saved) : -36;
  });
  const [naturalDynamicsAttack, setNaturalDynamicsAttack] = useState(() => {
    const saved = localStorage.getItem('naturalDynamicsAttack');
    return saved ? parseFloat(saved) : 20;
  });
  const [naturalDynamicsRelease, setNaturalDynamicsRelease] = useState(() => {
    const saved = localStorage.getItem('naturalDynamicsRelease');
    return saved ? parseFloat(saved) : 180;
  });
  const [naturalDynamicsCrossovers, setNaturalDynamicsCrossovers] = useState<number[]>(() => {
    try {
      const saved = localStorage.getItem('naturalDynamicsCrossovers');
      return saved ? JSON.parse(saved).slice(0, 5) : DEFAULT_NATURAL_DYNAMICS_CROSSOVERS;
    } catch (_) {
      return DEFAULT_NATURAL_DYNAMICS_CROSSOVERS;
    }
  });
  const [naturalDynamicsIntensities, setNaturalDynamicsIntensities] = useState<number[]>(() => {
    try {
      const saved = localStorage.getItem('naturalDynamicsIntensities');
      return saved ? JSON.parse(saved).slice(0, 6) : DEFAULT_NATURAL_DYNAMICS_INTENSITIES;
    } catch (_) {
      return DEFAULT_NATURAL_DYNAMICS_INTENSITIES;
    }
  });
  const [naturalDynamicsPlacement, setNaturalDynamicsPlacement] = useState<NaturalDynamicsPlacement>(() => {
    return localStorage.getItem('naturalDynamicsPlacement') === 'post-stereo' ? 'post-stereo' : 'pre-tone';
  });
  const [advancedBassPlacement, setAdvancedBassPlacement] = useState<AdvancedBassPlacement>(() => {
    return localStorage.getItem('advancedBassPlacement') === 'pre-texture' ? 'pre-texture' : 'post-texture';
  });
  const [vuLevels, setVuLevels] = useState({ left: -100, right: -100 });
  const [isVisCentered, setIsVisCentered] = useState(false)
  const [eqEnabled, setEqEnabled] = useState(() => localStorage.getItem('eqEnabled') === 'true')
  const [eqMode, setEqMode] = useState<EqMode>(() => {
    const saved = parseInt(localStorage.getItem('eqMode') || '10', 10);
    return saved === 16 || saved === 32 ? saved : 10;
  })
  const [eqGains, setEqGains] = useState<number[]>(() => {
    try {
      const saved = localStorage.getItem('eqGains')
      const savedMode = parseInt(localStorage.getItem('eqMode') || '10', 10);
      const mode = savedMode === 16 || savedMode === 32 ? savedMode : 10;
      return saved ? resampleEqGains(JSON.parse(saved), mode as EqMode, mode as EqMode) : new Array(EQ_FREQUENCIES[mode as EqMode].length).fill(0)
    } catch (e) {
      return new Array(EQ_FREQUENCIES[10].length).fill(0)
    }
  })
  const [selectedEqPreset, setSelectedEqPreset] = useState('flat')
  const [balance, setBalance] = useState(() => {
    const saved = localStorage.getItem('balance')
    return saved ? parseFloat(saved) : 0
  })
  const [showVinylArm, setShowVinylArm] = useState(() => localStorage.getItem('showVinylArm') === 'true')
  const [confirmClose, setConfirmClose] = useState(() => localStorage.getItem('confirmClose') === 'true')
  const [showVuMeters, setShowVuMeters] = useState(() => localStorage.getItem('showVuMeters') !== 'false')
  const [vuMeterStyle, setVuMeterStyle] = useState<'classic' | 'cyber' | 'aurora'>(() => (localStorage.getItem('vuMeterStyle') as any) || 'classic')
  const [vuMeterShape, setVuMeterShape] = useState<'block' | 'circle' | 'big-circle'>(() => (localStorage.getItem('vuMeterShape') as any) || 'block')
  const [showExitConfirm, setShowExitConfirm] = useState(false)
  const [bassBoost, setBassBoost] = useState(() => {
    const saved = localStorage.getItem('bassBoost')
    return saved ? parseFloat(saved) : 0
  })
  const [hpfCleaner, setHpfCleaner] = useState(() => {
    const saved = localStorage.getItem('hpfCleaner')
    return saved ? parseFloat(saved) : 0
  })
  const [advancedBassEnabled, setAdvancedBassEnabled] = useState(() => localStorage.getItem('advancedBassEnabled') !== 'false')
  const [pitch432Enabled, setPitch432Enabled] = useState(() => localStorage.getItem('pitch432Enabled') === 'true')
  const [bassEq60, setBassEq60] = useState(() => {
    const saved = localStorage.getItem('bassEq60')
    return saved ? parseFloat(saved) : 0
  })
  const [bassEq100, setBassEq100] = useState(() => {
    const saved = localStorage.getItem('bassEq100')
    return saved ? parseFloat(saved) : 0
  })
  const [bassEq300, setBassEq300] = useState(() => {
    const saved = localStorage.getItem('bassEq300')
    return saved ? parseFloat(saved) : 0
  })
  const [trueBass1Hz, setTrueBass1Hz] = useState(() => {
    const saved = localStorage.getItem('trueBass1Hz')
    return saved ? parseFloat(saved) : 55
  })
  const [trueBass1Strength, setTrueBass1Strength] = useState(() => {
    const saved = localStorage.getItem('trueBass1Strength')
    return saved ? parseFloat(saved) : 0
  })
  const [trueBass2Hz, setTrueBass2Hz] = useState(() => {
    const saved = localStorage.getItem('trueBass2Hz')
    return saved ? parseFloat(saved) : 95
  })
  const [trueBass2Strength, setTrueBass2Strength] = useState(() => {
    const saved = localStorage.getItem('trueBass2Strength')
    return saved ? parseFloat(saved) : 0
  })
  const [stereoEnhancement, setStereoEnhancement] = useState(() => {
    const saved = localStorage.getItem('stereoEnhancement')
    return saved ? parseFloat(saved) : 0
  })
  const [advancedStereoEnabled, setAdvancedStereoEnabled] = useState(() => localStorage.getItem('advancedStereoEnabled') !== 'false')
  const [stereoImage, setStereoImage] = useState(() => {
    const saved = localStorage.getItem('stereoImage')
    return saved ? parseFloat(saved) : 0
  })
  const [stereoPhase, setStereoPhase] = useState(() => {
    const saved = localStorage.getItem('stereoPhase')
    return saved ? parseFloat(saved) : 0
  })
  const [stereoDelay, setStereoDelay] = useState(() => {
    const saved = localStorage.getItem('stereoDelay')
    return saved ? parseFloat(saved) : 0
  })
  const [stereoAmbience, setStereoAmbience] = useState(() => {
    const saved = localStorage.getItem('stereoAmbience')
    return saved ? parseFloat(saved) : 0
  })
  const [fakeStereo, setFakeStereo] = useState(() => localStorage.getItem('fakeStereo') === 'true')
  const [centerBassFreq, setCenterBassFreq] = useState(() => {
    const saved = localStorage.getItem('centerBassFreq')
    return saved ? parseFloat(saved) : 0
  })
  const [isShuffle, setIsShuffle] = useState(() => localStorage.getItem('isShuffle') === 'true')
  const [repeatMode, setRepeatMode] = useState<'none' | 'all' | 'one'>(() => (localStorage.getItem('repeatMode') as any) || 'none')
  const [searchQuery, setSearchQuery] = useState('')
  const [opacity, setOpacity] = useState(() => {
    const saved = localStorage.getItem('opacity')
    return saved ? parseFloat(saved) : 0.95
  })
  const [sliderThumbDesign, setSliderThumbDesign] = useState(() => {
    return localStorage.getItem('sliderThumbDesign') || 'default'
  })
  const [showVolumeTooltip, setShowVolumeTooltip] = useState(false)
  const [showProgressTooltip, setShowProgressTooltip] = useState(false)
  const volTooltipTimeoutRef = useRef<any>(null)

  const [contextMenu, setContextMenu] = useState<{ x: number, y: number, track: Track } | null>(null)
  const [tabContextMenu, setTabContextMenu] = useState<{ x: number, y: number, playlistId: string } | null>(null)
  const [showTabDeleteWarning, setShowTabDeleteWarning] = useState<string | null>(null)
  const [showUrlModal, setShowUrlModal] = useState(false)
  const [showInfoModal, setShowInfoModal] = useState(false)
  const [infoTrack, setInfoTrack] = useState<Track | null>(null)
  const [visualMode, setVisualMode] = useState<'normal' | 'vinyl' | 'cassette'>(() => {
    return (localStorage.getItem('visualMode') as any) || 'normal'
  })
  const [showAbout, setShowAbout] = useState(false)
  const [showLicense, setShowLicense] = useState(false)
  const [showJamendoModal, setShowJamendoModal] = useState(false)
  const [showRadiosModal, setShowRadiosModal] = useState(false)
  const [showVisualizer, setShowVisualizer] = useState(() => {
    const saved = localStorage.getItem('showVisualizer')
    return saved === null ? true : saved === 'true'
  })
  const [visType, setVisType] = useState<'bars' | 'oscilloscope' | 'waveform'>(() => {
    return (localStorage.getItem('visType') as any) || 'bars'
  })
  const [showVisualizerWindow, setShowVisualizerWindow] = useState(false)

  useEffect(() => {
    const cleanup = window.ipcRenderer?.on('visualizer-closed', () => setShowVisualizerWindow(false))
    return () => cleanup?.()
  }, [])
  const vinylControls = useAnimation()
  const cassetteControls = useAnimation()
  const rotationRef = useRef(0)

  const { activeSkin, selectedSkinPresetId, isLight, isLightAccent } = useThemeSync();

  const [newUrl, setNewUrl] = useState('')
  const [isMaximized, setIsMaximized] = useState(false)
  const [tooltip, setTooltip] = useState<{ x: number, y: number, track: Track, info: any } | null>(null)
  const [modalInfo, setModalInfo] = useState<any>(null)
  const [playlistPos, setPlaylistPos] = useState<'right' | 'left' | 'top' | 'bottom'>(() => {
    return (localStorage.getItem('playlistPos') as any) || 'right'
  })
  const [selectedTrackId, setSelectedTrackId] = useState<string | null>(null)
  const [selectedTrackIds, setSelectedTrackIds] = useState<string[]>([])
  const lastClickedIdxRef = useRef<number>(-1)
  const hoverTimerRef = useRef<any>(null)
  const eqLevelsRef = useRef<HTMLDivElement[]>([])
  const eqAnimRef = useRef<number>()
  const previousEqModeRef = useRef<EqMode>(eqMode)
  const scrollContainerRef = useRef<HTMLDivElement>(null)
  const playlistScrollTopsRef = useRef<Record<string, number>>({})
  const volumeRef = useRef(volume)
  volumeRef.current = volume
  const progressRef = useRef(progress)
  progressRef.current = progress
  const durationRef = useRef(duration)
  durationRef.current = duration
  const currentTrackRef = useRef(currentTrack)
  currentTrackRef.current = currentTrack
  const tracksRef = useRef(tracks)
  tracksRef.current = tracks
  const playlistsRef = useRef(playlists)
  playlistsRef.current = playlists
  const playbackPlaylistIdRef = useRef(playbackPlaylistId)
  playbackPlaylistIdRef.current = playbackPlaylistId
  const isShuffleRef = useRef(isShuffle)
  isShuffleRef.current = isShuffle
  const repeatModeRef = useRef(repeatMode)
  repeatModeRef.current = repeatMode
  const hotkeyHandlersRef = useRef<any>(null)
  const playlistTabsRef = useRef<HTMLDivElement>(null)
  const metadataQueueRef = useRef<{ id: string; path: string }[]>([]);
  const isProcessingMetadataRef = useRef<boolean>(false);

  const [showImportWarning, setShowImportWarning] = useState(false)
  const [pendingPlaylistPaths, setPendingPlaylistPaths] = useState<string[]>([])
  const [pendingPlaylistName, setPendingPlaylistName] = useState<string | null>(null)

  // Rename modal state
  const [showRenameModal, setShowRenameModal] = useState(false)
  const [renameTargetId, setRenameTargetId] = useState<string | null>(null)
  const [renameInput, setRenameInput] = useState('')
  const [showCleanupNotify, setShowCleanupNotify] = useState(false)
  const [showDspPresetNameModal, setShowDspPresetNameModal] = useState(false)
  const [showDspPresetDeleteModal, setShowDspPresetDeleteModal] = useState(false)
  const [dspPresetNameInput, setDspPresetNameInput] = useState('')



  const [outputDevices, setOutputDevices] = useState<MediaDeviceInfo[]>([])
  const [selectedDeviceId, setSelectedDeviceId] = useState(() => localStorage.getItem('selectedDeviceId') || 'default')
  const [sampleRate, setSampleRate] = useState(() => localStorage.getItem('sampleRate') || '48000')
  const [bitDepth, setBitDepth] = useState(() => localStorage.getItem('bitDepth') || '32')
  const [latencyMode, setLatencyMode] = useState<'interactive' | 'playback'>(() => (localStorage.getItem('latencyMode') as any) || 'interactive')
  const [bufferSize, setBufferSize] = useState(() => localStorage.getItem('bufferSize') || '512')
  const [progressStyle, setProgressStyle] = useState<'waveform' | 'bar' | 'slider'>(() => (localStorage.getItem('progressStyle') as any) || 'waveform')
  const [textureEffect, setTextureEffect] = useState<'clean' | 'vinyl' | 'cassette'>(() => (localStorage.getItem('textureEffect') as any) || 'clean')
  const [textureMix, setTextureMix] = useState(() => {
    const saved = localStorage.getItem('textureMix')
    return saved ? parseFloat(saved) : 35
  })
  const [vinylNoiseVol, setVinylNoiseVol] = useState(() => {
    const saved = localStorage.getItem('vinylNoiseVol')
    return saved ? parseFloat(saved) : 0.3
  })
  const [vinylCrackleVol, setVinylCrackleVol] = useState(() => {
    const saved = localStorage.getItem('vinylCrackleVol')
    return saved ? parseFloat(saved) : 0.2
  })
  const [vinylClicksVol, setVinylClicksVol] = useState(() => {
    const saved = localStorage.getItem('vinylClicksVol')
    return saved ? parseFloat(saved) : 0.15
  })
  const isFirstSpeedChange = useRef(true)
  const [vinylWowRate, setVinylWowRate] = useState(() => {
    const saved = localStorage.getItem('vinylWowRate')
    return saved ? parseFloat(saved) : 0.75
  })
  const [vinylWowDepth, setVinylWowDepth] = useState(() => {
    const saved = localStorage.getItem('vinylWowDepth')
    return saved ? parseFloat(saved) : 1
  })
  const [vinylFlutterRate, setVinylFlutterRate] = useState(() => {
    const saved = localStorage.getItem('vinylFlutterRate')
    return saved ? parseFloat(saved) : 1.3
  })
  const [vinylFlutterDepth, setVinylFlutterDepth] = useState(() => {
    const saved = localStorage.getItem('vinylFlutterDepth')
    return saved ? parseFloat(saved) : 0.5
  })
  const [vinylModulationEnabled, setVinylModulationEnabled] = useState(() => localStorage.getItem('vinylModulationEnabled') !== 'false')
  const [vinylCrackleType, setVinylCrackleType] = useState(() => localStorage.getItem('vinylCrackleType') || 'MC')
  const vinylSpeed: '33' | '45' = '33' // hardcodeado no se usa mas por el momento
  const [vinylCartridge, setVinylCartridge] = useState(() => localStorage.getItem('vinylCartridge') || 'retro')
  const [vinylPreamp, setVinylPreamp] = useState(() => localStorage.getItem('vinylPreamp') || 'digital')
  const [cassetteType, setCassetteType] = useState(() => localStorage.getItem('cassetteType') || 'type1')
  const [cassetteHead, setCassetteHead] = useState(() => localStorage.getItem('cassetteHead') || 'standard')
  const [cassetteDesign, setCassetteDesign] = useState<CassetteDesign>(() => {
    return (localStorage.getItem('cassetteDesign') as any) || 'classic'
  })
  const [vinylDesign, setVinylDesign] = useState<VinylDesign>(() => {
    return (localStorage.getItem('vinylDesign') as any) || 'classic'
  })
  const [vinylSubTab, setVinylSubTab] = useState<'cartridge' | 'preamp'>('cartridge')
  const [cassetteSubTab, setCassetteSubTab] = useState<'tape' | 'heads'>('tape')
  const [language, setLanguage] = useState(() => {
    const saved = localStorage.getItem('language');
    if (saved) return saved;
    const sysLang = window.navigator.language.split('-')[0];
    return translations[sysLang] ? sysLang : 'en';
  })
  const [useMiniApp, setUseMiniApp] = useState(() => localStorage.getItem('useMiniApp') !== 'false')
  const [showAudiusIcon, setShowAudiusIcon] = useState(() => localStorage.getItem('showAudiusIcon') !== 'false')

  const [isMini, setIsMini] = useState(false)
  const [miniState, setMiniState] = useState<number>(() => {
    const saved = localStorage.getItem('miniState')
    return saved ? parseInt(saved, 10) : 0
  })

  const cycleCassetteDesign = () => {
    const designs: CassetteDesign[] = ['classic', 'rasta', 'synthwave', 'metal', 'nature', 'chiptune', '90s_rave', 'indie', 'urban']
    setCassetteDesign(prev => designs[(designs.indexOf(prev) + 1) % designs.length])
  }

  const cycleVinylDesign = () => {
    const designs: VinylDesign[] = ['classic', 'rasta', 'synthwave', 'metal', 'nature', 'chiptune']
    setVinylDesign(prev => designs[(designs.indexOf(prev) + 1) % designs.length])
  }

  const cycleMiniState = () => {
    setMiniState(prev => {
      const next = (prev + 1) % 3;
      localStorage.setItem('miniState', next.toString());

      // Update window height based on state
      const height = next === 1 ? 90 : 140;
      window.ipcRenderer.send('window-resize', 320, height);

      return next;
    });
  };

  const t = (key: string) => {
    return translations[language]?.[key] || translations['en']?.[key] || key;
  };

  const [userDspPresets, setUserDspPresets] = useState<DspPreset[]>(() => {
    try {
      const saved = localStorage.getItem(USER_DSP_PRESETS_STORAGE_KEY);
      const parsed = saved ? JSON.parse(saved) : [];
      return Array.isArray(parsed) ? parsed : [];
    } catch (_) {
      return [];
    }
  });
  const [selectedDspPresetId, setSelectedDspPresetId] = useState(() => {
    return localStorage.getItem(SELECTED_DSP_PRESET_STORAGE_KEY) || DEFAULT_DSP_PRESETS[0]?.id || '';
  });

  const dspPresets = useMemo(() => [...DEFAULT_DSP_PRESETS, ...userDspPresets], [userDspPresets]);

  const writeDspStorageValue = (key: string, value: any) => {
    localStorage.setItem(key, Array.isArray(value) || typeof value === 'object' ? JSON.stringify(value) : String(value));
  };

  const persistDspSettingsToStorage = (settings: DspPresetSettings) => {
    Object.entries(settings).forEach(([key, value]) => writeDspStorageValue(key, value));
  };

  const collectDspSettings = (): DspPresetSettings => {
    const agcParams = player.getAgcParams();
    return {
      balance,
      bassBoost,
      advancedBassEnabled,
      advancedBassPlacement,
      hpfCleaner,
      bassEq60,
      bassEq100,
      bassEq300,
      trueBass1Hz,
      trueBass1Strength,
      trueBass2Hz,
      trueBass2Strength,
      stereoEnhancement,
      advancedStereoEnabled,
      stereoImage,
      stereoPhase,
      stereoDelay,
      stereoAmbience,
      fakeStereo,
      centerBassFreq,
      textureEffect,
      textureMix,
      vinylNoiseVol,
      vinylCrackleVol,
      vinylClicksVol,
      vinylWowRate,
      vinylWowDepth,
      vinylFlutterRate,
      vinylFlutterDepth,
      vinylModulationEnabled,
      vinylCrackleType,
      vinylCartridge,
      vinylPreamp,
      cassetteType,
      cassetteHead,
      masterSourceGain,
      masterLimiterEnabled,
      masterLimiterThreshold,
      masterLimiterRatio,
      masterLimiterAttack,
      masterMaximizer,
      eqEnabled,
      eqMode,
      eqGains,
      selectedEqPreset,
      naturalDynamicsEnabled,
      naturalDynamicsMultiplier,
      naturalDynamicsThreshold,
      naturalDynamicsAttack,
      naturalDynamicsRelease,
      naturalDynamicsCrossovers,
      naturalDynamicsIntensities,
      naturalDynamicsPlacement,
      highsExciterEnabled,
      highsExciterStrength,
      highsExciterNoEffectBelow,
      highsExciterFullEffectAbove,
      highsExciterLpf,
      highsExciterSwapChannels,
      highsExciterInvertPhase,
      agcEnabled: agcParams.enabled,
      agcPreEq: agcParams.preEq,
      agcThreshold: agcParams.threshold,
      agcKnee: agcParams.knee,
      agcRatio: agcParams.ratio,
      agcAttack: agcParams.attack,
      agcRelease: agcParams.release,
      reverbEnabled: player.getReverbParams().enabled,
      reverbMix: player.getReverbParams().mix,
      reverbSize: player.getReverbParams().size,
      reverbDamping: player.getReverbParams().damping,
      reverbDecay: player.getReverbParams().decay,
      reverbWide: player.getReverbParams().wide,
      digitalToReelEnabled,
      dtrDrive,
      dtrTapeHiss,
      dtrWowFreq,
      dtrWowDepth,
      dtrFlutterFreq,
      dtrFlutterDepth,
      dtrTapeSpeed,
      dtrTapeWidth,
      dtrAeroPhaseDepth,
      dtrAeroPhaseRate,
      dtrAeroPhaseWaveform,
      oaNatureEnabled,
      oaNatureMasterVolume,
      oaNatureRainVolume,
      oaNatureWindVolume,
      oaNatureRainTone,
      oaNatureWindIntensity,
      oaNatureWindowClosed,
      oaNatureStereoWidth,
      oaNatureAeroPhaseDepth,
      oaNatureAeroPhaseRate,
      oaNatureAeroPhaseWaveform,
      oaNatureRainLoopMode,
      oaNatureDropDensities,
      oaNatureThunderVolume,
      oaNatureThunderDensity,
      oaNatureMusicDepth,
      pitch432Enabled
    };
  };

  const applyDspPresetSettings = (settings: DspPresetSettings) => {
    player.beginDspPresetBatch();
    const finishDspPresetBatch = () => {
      requestAnimationFrame(() => {
        requestAnimationFrame(() => player.endDspPresetBatch());
      });
    };

    try {
      persistDspSettingsToStorage(settings);
      if (settings.balance !== undefined) setBalance(Number(settings.balance));
      if (settings.bassBoost !== undefined) setBassBoost(Number(settings.bassBoost));
      if (settings.advancedBassEnabled !== undefined) setAdvancedBassEnabled(Boolean(settings.advancedBassEnabled));
      if (settings.pitch432Enabled !== undefined) setPitch432Enabled(Boolean(settings.pitch432Enabled));
      if (settings.advancedBassPlacement !== undefined) setAdvancedBassPlacement(settings.advancedBassPlacement === 'pre-texture' ? 'pre-texture' : 'post-texture');
      if (settings.hpfCleaner !== undefined) setHpfCleaner(Number(settings.hpfCleaner));
      if (settings.bassEq60 !== undefined) setBassEq60(Number(settings.bassEq60));
      if (settings.bassEq100 !== undefined) setBassEq100(Number(settings.bassEq100));
      if (settings.bassEq300 !== undefined) setBassEq300(Number(settings.bassEq300));
      if (settings.trueBass1Hz !== undefined) setTrueBass1Hz(Number(settings.trueBass1Hz));
      if (settings.trueBass1Strength !== undefined) setTrueBass1Strength(Number(settings.trueBass1Strength));
      if (settings.trueBass2Hz !== undefined) setTrueBass2Hz(Number(settings.trueBass2Hz));
      if (settings.trueBass2Strength !== undefined) setTrueBass2Strength(Number(settings.trueBass2Strength));
      if (settings.stereoEnhancement !== undefined) setStereoEnhancement(Number(settings.stereoEnhancement));
      if (settings.advancedStereoEnabled !== undefined) setAdvancedStereoEnabled(Boolean(settings.advancedStereoEnabled));
      if (settings.stereoImage !== undefined) setStereoImage(Number(settings.stereoImage));
      if (settings.stereoPhase !== undefined) setStereoPhase(Number(settings.stereoPhase));
      if (settings.stereoDelay !== undefined) setStereoDelay(Number(settings.stereoDelay));
      if (settings.stereoAmbience !== undefined) setStereoAmbience(Number(settings.stereoAmbience));
      if (settings.fakeStereo !== undefined) setFakeStereo(Boolean(settings.fakeStereo));
      if (settings.centerBassFreq !== undefined) setCenterBassFreq(Number(settings.centerBassFreq));
      if (settings.textureEffect !== undefined) setTextureEffect(['clean', 'vinyl', 'cassette'].includes(settings.textureEffect) ? settings.textureEffect : 'clean');
      if (settings.textureMix !== undefined) setTextureMix(Number(settings.textureMix));
      if (settings.vinylNoiseVol !== undefined) setVinylNoiseVol(Number(settings.vinylNoiseVol));
      if (settings.vinylCrackleVol !== undefined) setVinylCrackleVol(Number(settings.vinylCrackleVol));
      if (settings.vinylClicksVol !== undefined) setVinylClicksVol(Number(settings.vinylClicksVol));
      if (settings.vinylWowRate !== undefined) setVinylWowRate(Number(settings.vinylWowRate));
      if (settings.vinylWowDepth !== undefined) setVinylWowDepth(Number(settings.vinylWowDepth));
      if (settings.vinylFlutterRate !== undefined) setVinylFlutterRate(Number(settings.vinylFlutterRate));
      if (settings.vinylFlutterDepth !== undefined) setVinylFlutterDepth(Number(settings.vinylFlutterDepth));
      if (settings.vinylModulationEnabled !== undefined) setVinylModulationEnabled(Boolean(settings.vinylModulationEnabled));
      if (settings.vinylCrackleType !== undefined) setVinylCrackleType(String(settings.vinylCrackleType));
      if (settings.vinylCartridge !== undefined) setVinylCartridge(String(settings.vinylCartridge));
      if (settings.vinylPreamp !== undefined) setVinylPreamp(String(settings.vinylPreamp));
      if (settings.cassetteType !== undefined) setCassetteType(String(settings.cassetteType));
      if (settings.cassetteHead !== undefined) setCassetteHead(String(settings.cassetteHead));
      if (settings.masterSourceGain !== undefined) setMasterSourceGain(Number(settings.masterSourceGain));
      if (settings.masterLimiterEnabled !== undefined) setMasterLimiterEnabled(Boolean(settings.masterLimiterEnabled));
      if (settings.digitalToReelEnabled !== undefined) setDigitalToReelEnabled(Boolean(settings.digitalToReelEnabled));
      if (settings.oaNatureAeroPhaseWaveform !== undefined) setOaNatureAeroPhaseWaveform(settings.oaNatureAeroPhaseWaveform);
      if (settings.oaNatureRainLoopMode !== undefined) setOaNatureRainLoopMode(settings.oaNatureRainLoopMode);
      if (settings.oaNatureDropDensities !== undefined) setOaNatureDropDensities(settings.oaNatureDropDensities);
      if (settings.oaNatureThunderVolume !== undefined) setOaNatureThunderVolume(Number(settings.oaNatureThunderVolume));
      if (settings.oaNatureThunderDensity !== undefined) setOaNatureThunderDensity(Number(settings.oaNatureThunderDensity));
      if (settings.dtrDrive !== undefined) setDtrDrive(Number(settings.dtrDrive));
      if (settings.dtrTapeHiss !== undefined) setDtrTapeHiss(Number(settings.dtrTapeHiss));
      if (settings.dtrWowFreq !== undefined) setDtrWowFreq(Number(settings.dtrWowFreq));
      if (settings.dtrWowDepth !== undefined) setDtrWowDepth(Number(settings.dtrWowDepth));
      if (settings.dtrFlutterFreq !== undefined) setDtrFlutterFreq(Number(settings.dtrFlutterFreq));
      if (settings.dtrFlutterDepth !== undefined) setDtrFlutterDepth(Number(settings.dtrFlutterDepth));
      if (settings.dtrTapeSpeed !== undefined) setDtrTapeSpeed(String(settings.dtrTapeSpeed));
      if (settings.dtrTapeWidth !== undefined) setDtrTapeWidth(String(settings.dtrTapeWidth));
      if (settings.dtrAeroPhaseDepth !== undefined) setDtrAeroPhaseDepth(Number(settings.dtrAeroPhaseDepth));
      if (settings.dtrAeroPhaseRate !== undefined) setDtrAeroPhaseRate(Number(settings.dtrAeroPhaseRate));
      if (settings.dtrAeroPhaseWaveform !== undefined) setDtrAeroPhaseWaveform(String(settings.dtrAeroPhaseWaveform));
      if (settings.oaNatureEnabled !== undefined) setOaNatureEnabled(Boolean(settings.oaNatureEnabled));
      if (settings.oaNatureMasterVolume !== undefined) setOaNatureMasterVolume(Number(settings.oaNatureMasterVolume));
      if (settings.oaNatureRainVolume !== undefined) setOaNatureRainVolume(Number(settings.oaNatureRainVolume));
      if (settings.oaNatureWindVolume !== undefined) setOaNatureWindVolume(Number(settings.oaNatureWindVolume));
      if (settings.oaNatureRainTone !== undefined) setOaNatureRainTone(Number(settings.oaNatureRainTone));
      if (settings.oaNatureWindIntensity !== undefined) setOaNatureWindIntensity(Number(settings.oaNatureWindIntensity));
      if (settings.oaNatureMusicDepth !== undefined) {
        setOaNatureMusicDepth(Number(settings.oaNatureMusicDepth));
        localStorage.removeItem('oaNatureMusicDepthSaved');
      }
      if (settings.oaNatureWindowClosed !== undefined) setOaNatureWindowClosed(Boolean(settings.oaNatureWindowClosed));
      if (settings.oaNatureStereoWidth !== undefined) setOaNatureStereoWidth(Number(settings.oaNatureStereoWidth));
      if (settings.oaNatureAeroPhaseDepth !== undefined) setOaNatureAeroPhaseDepth(Number(settings.oaNatureAeroPhaseDepth));
      if (settings.oaNatureAeroPhaseRate !== undefined) setOaNatureAeroPhaseRate(Number(settings.oaNatureAeroPhaseRate));
      if (settings.oaNatureAeroPhaseWaveform !== undefined) setOaNatureAeroPhaseWaveform(String(settings.oaNatureAeroPhaseWaveform));
      if (settings.oaNatureRainLoopMode !== undefined) setOaNatureRainLoopMode(settings.oaNatureRainLoopMode === 'loop2' ? 'loop2' : 'loop1');
      if (Array.isArray(settings.oaNatureDropDensities)) setOaNatureDropDensities(settings.oaNatureDropDensities.slice(0, 5).map(value => Math.max(0, Math.min(1, Number(value) || 0))));
      if (settings.masterLimiterThreshold !== undefined) setMasterLimiterThreshold(Number(settings.masterLimiterThreshold));
      if (settings.masterLimiterRatio !== undefined) setMasterLimiterRatio(Number(settings.masterLimiterRatio));
      if (settings.masterLimiterAttack !== undefined) setMasterLimiterAttack(Number(settings.masterLimiterAttack));
      if (settings.masterMaximizer !== undefined) setMasterMaximizer(Boolean(settings.masterMaximizer));

      if (settings.naturalDynamicsEnabled !== undefined) setNaturalDynamicsEnabled(Boolean(settings.naturalDynamicsEnabled));
      if (settings.naturalDynamicsMultiplier !== undefined) setNaturalDynamicsMultiplier(Number(settings.naturalDynamicsMultiplier));
      if (settings.naturalDynamicsThreshold !== undefined) setNaturalDynamicsThreshold(Number(settings.naturalDynamicsThreshold));
      if (settings.naturalDynamicsAttack !== undefined) setNaturalDynamicsAttack(Number(settings.naturalDynamicsAttack));
      if (settings.naturalDynamicsRelease !== undefined) setNaturalDynamicsRelease(Number(settings.naturalDynamicsRelease));
      if (Array.isArray(settings.naturalDynamicsCrossovers)) setNaturalDynamicsCrossovers(settings.naturalDynamicsCrossovers.slice(0, 5).map(Number));
      if (Array.isArray(settings.naturalDynamicsIntensities)) setNaturalDynamicsIntensities(settings.naturalDynamicsIntensities.slice(0, 6).map(Number));
      if (settings.naturalDynamicsPlacement !== undefined) setNaturalDynamicsPlacement(settings.naturalDynamicsPlacement === 'post-stereo' ? 'post-stereo' : 'pre-tone');
      if (settings.highsExciterEnabled !== undefined) setHighsExciterEnabled(Boolean(settings.highsExciterEnabled));
      if (settings.highsExciterStrength !== undefined) setHighsExciterStrength(Number(settings.highsExciterStrength));
      if (settings.highsExciterNoEffectBelow !== undefined) setHighsExciterNoEffectBelow(Number(settings.highsExciterNoEffectBelow));
      if (settings.highsExciterFullEffectAbove !== undefined) setHighsExciterFullEffectAbove(Number(settings.highsExciterFullEffectAbove));
      if (settings.highsExciterLpf !== undefined) setHighsExciterLpf(Number(settings.highsExciterLpf));
      if (settings.highsExciterSwapChannels !== undefined) setHighsExciterSwapChannels(Boolean(settings.highsExciterSwapChannels));
      if (settings.highsExciterInvertPhase !== undefined) setHighsExciterInvertPhase(Boolean(settings.highsExciterInvertPhase));
      if (settings.agcEnabled !== undefined) {
        const val = Boolean(settings.agcEnabled);
        setAgcEnabled(val);
        player.toggleAGC(val);
      }
      if (settings.reverbEnabled !== undefined) {
        const val = Boolean(settings.reverbEnabled);
        setReverbEnabled(val);
        player.toggleReverb(val);
      }
      if (settings.reverbMix !== undefined) player.setReverbMix(Number(settings.reverbMix));
      if (settings.reverbSize !== undefined) player.setReverbSize(Number(settings.reverbSize));
      if (settings.reverbDecay !== undefined) player.setReverbDecay(Number(settings.reverbDecay));
      if (settings.reverbDamping !== undefined) player.setReverbDamping(Number(settings.reverbDamping));
      if (settings.reverbWide !== undefined) player.setReverbWide(Number(settings.reverbWide));
      if (settings.agcPreEq !== undefined) {
        player.setAgcPreEq(Boolean(settings.agcPreEq));
      }
      if (settings.agcThreshold !== undefined || settings.agcKnee !== undefined || settings.agcRatio !== undefined || settings.agcAttack !== undefined || settings.agcRelease !== undefined) {
        const threshold = settings.agcThreshold !== undefined ? Number(settings.agcThreshold) : parseFloat(localStorage.getItem('agcThreshold') || '-12.0');
        const knee = settings.agcKnee !== undefined ? Number(settings.agcKnee) : parseFloat(localStorage.getItem('agcKnee') || '40.0');
        const ratio = settings.agcRatio !== undefined ? Number(settings.agcRatio) : parseFloat(localStorage.getItem('agcRatio') || '4.0');
        const attack = settings.agcAttack !== undefined ? Number(settings.agcAttack) : parseFloat(localStorage.getItem('agcAttack') || '0.42');
        const release = settings.agcRelease !== undefined ? Number(settings.agcRelease) : parseFloat(localStorage.getItem('agcRelease') || '1.05');
        player.updateAgcParams(threshold, knee, ratio, attack, release);
      }
      // 1. Primero configuramos la estructura física (Cuántas bandas son)
      if (settings.eqMode !== undefined) {
        setEqMode(settings.eqMode === 16 || settings.eqMode === 32 ? settings.eqMode : 10);
      }
      // 2. Segundo, inyectamos el vector numérico de las ganancias
      if (Array.isArray(settings.eqGains)) {
        setEqGains(settings.eqGains.map(Number));
      }
      // 3. Tercero, le asignamos el nombre del preset de ecualización
      if (settings.selectedEqPreset !== undefined) {
        setSelectedEqPreset(String(settings.selectedEqPreset));
      }
      // 4. AL FINAL DEL TODO, encendemos el ecualizador con un micro-retraso
      if (settings.eqEnabled !== undefined) {
        // Un retraso de 10-15ms asegura que los 3 estados de arriba ya impactaron en la memoria
        // antes de que el motor de Web Audio intente procesar el sonido
        setTimeout(() => {
          setEqEnabled(Boolean(settings.eqEnabled));
        }, 15);
      }

    } finally {
      finishDspPresetBatch();
    }
  };

  const handleLoadDspPreset = () => {
    const preset = dspPresets.find(item => item.id === selectedDspPresetId);
    if (!preset) return;
    applyDspPresetSettings(preset.settings);
    localStorage.setItem(SELECTED_DSP_PRESET_STORAGE_KEY, preset.id);
  };

  const handleSaveDspPreset = () => {
    const selectedPreset = dspPresets.find(item => item.id === selectedDspPresetId);
    setDspPresetNameInput(selectedPreset?.readonly ? '' : selectedPreset?.name || '');
    setShowDspPresetNameModal(true);
  };

  const handleConfirmSaveDspPreset = () => {
    const name = dspPresetNameInput.trim();
    if (!name) return;

    const existingFactory = DEFAULT_DSP_PRESETS.find(item => item.name.toLowerCase() === name.toLowerCase());
    const existingUser = userDspPresets.find(item => item.name.toLowerCase() === name.toLowerCase());
    if (existingFactory) {
      window.alert(t('dspPresetReadOnlyName'));
      return;
    }
    const id = existingUser?.id || `user-${Date.now()}`;
    const nextPreset: DspPreset = {
      id,
      name,
      readonly: false,
      settings: collectDspSettings()
    };
    const nextPresets = existingUser
      ? userDspPresets.map(item => item.id === existingUser.id ? nextPreset : item)
      : [...userDspPresets, nextPreset];

    setUserDspPresets(nextPresets);
    localStorage.setItem(USER_DSP_PRESETS_STORAGE_KEY, JSON.stringify(nextPresets));
    setSelectedDspPresetId(id);
    localStorage.setItem(SELECTED_DSP_PRESET_STORAGE_KEY, id);
    setShowDspPresetNameModal(false);
    setDspPresetNameInput('');
  };

  const handleExportDspPreset = async () => {
    const selectedPreset = dspPresets.find(item => item.id === selectedDspPresetId);
    const baseName = selectedPreset?.name || 'Custom DSP Preset';
    const presetName = selectedPreset?.readonly ? `${baseName} Custom` : baseName;
    const exportPreset: DspPreset = {
      id: `factory-${presetName.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '') || Date.now()}`,
      name: presetName,
      readonly: true,
      settings: collectDspSettings()
    };
    const json = JSON.stringify(exportPreset, null, 2);

    try {
      await navigator.clipboard.writeText(json);
      window.alert(t('dspPresetCopied'));
    } catch (_) {
      console.log(json);
      window.alert(t('dspPresetCopyFailed'));
    }
  };

  const handleDeleteDspPreset = () => {
    const selectedPreset = dspPresets.find(item => item.id === selectedDspPresetId);
    if (!selectedPreset || selectedPreset.readonly) return;
    setShowDspPresetDeleteModal(true);
  };

  const handleConfirmDeleteDspPreset = () => {
    const selectedPreset = dspPresets.find(item => item.id === selectedDspPresetId);
    if (!selectedPreset || selectedPreset.readonly) {
      setShowDspPresetDeleteModal(false);
      return;
    }

    const nextPresets = userDspPresets.filter(item => item.id !== selectedPreset.id);
    const fallbackPresetId = DEFAULT_DSP_PRESETS[0]?.id || nextPresets[0]?.id || '';
    setUserDspPresets(nextPresets);
    localStorage.setItem(USER_DSP_PRESETS_STORAGE_KEY, JSON.stringify(nextPresets));
    setSelectedDspPresetId(fallbackPresetId);
    localStorage.setItem(SELECTED_DSP_PRESET_STORAGE_KEY, fallbackPresetId);
    setShowDspPresetDeleteModal(false);
  };

  // Jamendo States
  const [jamendoTracks, setJamendoTracks] = useState<any[]>([])
  const [jamendoLoading, setJamendoLoading] = useState(false)
  const [jamendoActiveTab, setJamendoActiveTab] = useState<'newest' | 'popular' | 'played' | 'genre' | 'search'>('newest')
  const [selectedGenre, setSelectedGenre] = useState('Rock')
  const [jamendoSearchQuery, setJamendoSearchQuery] = useState('')
  const [selectedRadioGenre, setSelectedRadioGenre] = useState('All')

  const convertJamendoTrack = (jt: any): Track => ({
    id: `jam-${jt.id}-${Date.now()}-${Math.random().toString(36).substr(2, 5)}`,
    title: jt.name,
    artist: jt.artist_name,
    duration: formatTime(jt.duration),
    url: jt.audio,
    cover: jt.image
  });

  const radioGenres = useMemo(() => {
    const genres = new Set<string>();
    genres.add('All');
    (radiosData as RadioData[]).forEach(r => {
      if (r.genre) {
        r.genre.split(',').forEach(g => genres.add(g.trim()));
      }
    });
    return Array.from(genres).sort((a, b) => {
      if (a === 'All') return -1;
      if (b === 'All') return 1;
      return a.localeCompare(b);
    });
  }, []);

  useEffect(() => {
    localStorage.setItem('visualMode', visualMode);
  }, [visualMode]);

  const handleRenameConfirm = () => {
    if (!renameTargetId) return
    const trimmed = renameInput.trim()
    if (!trimmed) return
    setPlaylists(prev => prev.map(p => p.id === renameTargetId ? { ...p, name: trimmed } : p))
    setShowRenameModal(false)
    setRenameTargetId(null)
    setRenameInput('')
    setTabContextMenu(null)
  }

  const getActivePlaylistScrollTop = useCallback(() => {
    return scrollContainerRef.current?.scrollTop ?? playlistScrollTopsRef.current[activePlaylistId] ?? 0
  }, [activePlaylistId])

  const commitActivePlaylistState = useCallback(() => {
    const scrollTop = getActivePlaylistScrollTop()
    playlistScrollTopsRef.current[activePlaylistId] = scrollTop
    setPlaylists(prev => prev.map(p => p.id === activePlaylistId ? { ...p, tracks, scrollTop } : p))
  }, [activePlaylistId, getActivePlaylistScrollTop, tracks])

  const handlePlaylistScroll = useCallback(() => {
    if (!scrollContainerRef.current) return
    playlistScrollTopsRef.current[activePlaylistId] = scrollContainerRef.current.scrollTop
  }, [activePlaylistId])

  const handleDeleteTab = (playlistId: string) => {
    setTabContextMenu(null)
    const pl = playlists.find(x => x.id === playlistId)
    if (pl && pl.tracks.length > 0) {
      setShowTabDeleteWarning(playlistId)
    } else {
      confirmDeleteTab(playlistId)
    }
  }

  const confirmDeleteTab = (playlistId: string) => {
    const activeScrollTop = getActivePlaylistScrollTop()
    let updated = playlists.filter(p => p.id !== playlistId)
    if (updated.length === 0) {
      updated = [{ id: `pl-${Date.now()}`, name: 'Playlist 1', tracks: [], scrollTop: 0 }]
    }
    if (activePlaylistId !== playlistId) {
      updated = updated.map(p => p.id === activePlaylistId ? { ...p, tracks, scrollTop: activeScrollTop } : p)
    }
    setPlaylists(updated)
    if (activePlaylistId === playlistId) {
      setActivePlaylistId(updated[0].id)
      playlistScrollTopsRef.current[updated[0].id] = updated[0].scrollTop
      setTracks(updated[0].tracks)
    }
    setShowTabDeleteWarning(null)
  }

  const handleSwitchPlaylist = useCallback((id: string) => {
    if (id === activePlaylistId) return
    // Guardamos las pistas actuales en la pestaña antes de cambiar
    const activeScrollTop = getActivePlaylistScrollTop()
    playlistScrollTopsRef.current[activePlaylistId] = activeScrollTop
    setPlaylists(prev => prev.map(p => p.id === activePlaylistId ? { ...p, tracks, scrollTop: activeScrollTop } : p))

    const nextP = playlists.find(p => p.id === id)
    if (nextP) {
      setActivePlaylistId(id)
      playlistScrollTopsRef.current[id] = nextP.scrollTop
      setTracks(nextP.tracks)
    }
  }, [activePlaylistId, getActivePlaylistScrollTop, playlists, tracks])

  const handleAddPlaylist = () => {
    const activeScrollTop = getActivePlaylistScrollTop()
    const id = `pl-${Date.now()}`
    setPlaylists(prev => {
      const updated = prev.map(p => p.id === activePlaylistId ? { ...p, tracks, scrollTop: activeScrollTop } : p)
      const nums = prev.map(p => {
        const m = p.name.match(/^Playlist (\d+)$/)
        return m ? parseInt(m[1], 10) : 0
      })
      const nextNum = nums.length > 0 ? Math.max(...nums) + 1 : 1
      return [...updated, { id, name: `Playlist ${nextNum}`, tracks: [], scrollTop: 0 }]
    })
    playlistScrollTopsRef.current[activePlaylistId] = activeScrollTop
    playlistScrollTopsRef.current[id] = 0
    setActivePlaylistId(id)
    setTracks([])
  }

  // All edits from the detached playlist are applied to the same React state
  // as the main playlist. The detached window never writes playlistsData itself.
  useEffect(() => {
    const cleanupCommand = window.ipcRenderer.on('external-playlist-command', (command: any) => {
      if (!command || typeof command.type !== 'string') return
      switch (command.type) {
        case 'select-playlist':
          if (typeof command.playlistId === 'string') handleSwitchPlaylist(command.playlistId)
          break
        case 'add-playlist':
          handleAddPlaylist()
          break
        case 'rename-playlist': {
          const newName = typeof command.name === 'string' ? command.name.trim() : ''
          if (command.playlistId && newName) {
            setPlaylists(prev => prev.map(p => p.id === command.playlistId ? { ...p, name: newName } : p))
          }
          break
        }
        case 'delete-playlist':
          if (typeof command.playlistId === 'string') confirmDeleteTab(command.playlistId)
          break
        case 'remove-track':
          if (typeof command.playlistId === 'string' && typeof command.trackId === 'string') {
            setPlaylists(prev => prev.map(p => p.id === command.playlistId
              ? { ...p, tracks: p.tracks.filter(t => t.id !== command.trackId) }
              : p))
            if (command.playlistId === activePlaylistId) {
              setTracks(prev => prev.filter(t => t.id !== command.trackId))
            }
          }
          break
        case 'reorder-tracks':
          if (typeof command.playlistId === 'string' && Array.isArray(command.tracks)) {
            setPlaylists(prev => prev.map(p => p.id === command.playlistId ? { ...p, tracks: command.tracks } : p))
            if (command.playlistId === activePlaylistId) setTracks(command.tracks)
          }
          break
        case 'play-track':
          if (command.track && typeof command.track.url === 'string') {
            setPlaybackPlaylistId(command.playlistId || activePlaylistId)
            setCurrentTrack(command.track)
            playTrack(command.track.url)
          }
          break
        case 'set-shuffle':
          setIsShuffle(Boolean(command.value))
          break
        case 'set-repeat-mode':
          if (['none', 'all', 'one'].includes(command.value)) setRepeatMode(command.value)
          break
      }
    })
    return cleanupCommand
  }, [activePlaylistId, handleSwitchPlaylist, handleAddPlaylist, confirmDeleteTab, playTrack])

  const handleDragUpdate = (_: any, info: any) => {
    if (!scrollContainerRef.current) return
    const container = scrollContainerRef.current
    const rect = container.getBoundingClientRect()
    const scrollSpeed = 4
    const threshold = 50
    if (info.point.y < rect.top + threshold) {
      container.scrollBy({ top: -scrollSpeed })
    } else if (info.point.y > rect.bottom - threshold) {
      container.scrollBy({ top: scrollSpeed })
    }
  }

  useEffect(() => {
    if (showInfoModal && infoTrack && infoTrack.url.startsWith('media:')) {
      const filePath = infoTrack.url.replace('media:', '')
      window.electronAPI.getFileInfo(filePath).then(info => {
        setModalInfo(info)
      })
    } else {
      setModalInfo(null)
    }
  }, [showInfoModal, infoTrack])

  useEffect(() => {
    if (isMaximized) return
    let width = 580
    let height = 600
    if (showPlaylist) {
      if (playlistPos === 'left' || playlistPos === 'right') {
        width = 950
        height = 600
      } else {
        width = 580
        height = 800
      }
    }
    // window.electronAPI.resizeWindow(width, height)
  }, [showPlaylist, isMaximized, playlistPos])

  // Persistence
  useEffect(() => {
    const cleanup = window.ipcRenderer.on('window-maximized', (value: boolean) => {
      setIsMaximized(value)
    })

    const cleanupMini = window.ipcRenderer.on('toggle-mini-mode', (value: boolean) => {
      setIsMini(value)
    })

    const cleanupClockTest = window.ipcRenderer.on('clock-test-play', () => {
      player.duckSourceGain();
    });

    return () => {
      cleanup();
      cleanupMini();
      cleanupClockTest();
    };
  }, [])

  useEffect(() => {
    if (isMini) {
      const height = miniState === 1 ? 90 : 140;
      window.ipcRenderer.send('window-resize', 320, height);
    }
  }, [isMini, miniState]);

  useEffect(() => {
    window.ipcRenderer.send('update-tray-status', isPlaying, currentTrack.title !== 'No track' ? currentTrack.title : null);
  }, [isPlaying, currentTrack])

  useEffect(() => {
    localStorage.setItem('playlist', JSON.stringify(tracks))
    // Sincronización automática de tracks con la pestaña activa en el array de playlists
    setPlaylists(prev => {
      const idx = prev.findIndex(p => p.id === activePlaylistId)
      if (idx >= 0 && JSON.stringify(prev[idx].tracks) !== JSON.stringify(tracks)) {
        const newPls = [...prev]
        newPls[idx] = { ...newPls[idx], tracks }
        return newPls
      }
      return prev
    })
  }, [tracks, activePlaylistId])

  useEffect(() => {
    localStorage.setItem('playlistsData', JSON.stringify(playlists))
    localStorage.setItem('activePlaylistId', activePlaylistId)
  }, [playlists, activePlaylistId])

  useEffect(() => {
    const previous = currentTrackHistoryRef.current
    if (previous.id !== currentTrack.id && previous.id !== '0' && currentTrack.id !== '0') {
      setPreviousTrack(previous)
    }
    currentTrackHistoryRef.current = currentTrack
  }, [currentTrack])

  useEffect(() => {
    const publishPlaylistState = () => {
      window.ipcRenderer.send('external-playlist-state', {
        playlists,
        activePlaylistId,
        playbackPlaylistId,
        currentTrack,
        previousTrack,
        isShuffle,
        repeatMode,
        isPlaying,
        playerProgress: progressRef.current,
      })
    }
    publishPlaylistState()
    const cleanupRequest = window.ipcRenderer.on('external-playlist-request-state', publishPlaylistState)
    return cleanupRequest
  }, [playlists, activePlaylistId, playbackPlaylistId, currentTrack, previousTrack, isShuffle, repeatMode, isPlaying])

  useEffect(() => {
    window.ipcRenderer.send('external-playlist-progress', progress)
  }, [progress])

  useEffect(() => {
    localStorage.setItem('playbackPlaylistId', playbackPlaylistId)
  }, [playbackPlaylistId])

  useEffect(() => {
    playlists.forEach(playlist => {
      if (playlistScrollTopsRef.current[playlist.id] === undefined) {
        playlistScrollTopsRef.current[playlist.id] = playlist.scrollTop
      }
    })

    const playlistIds = new Set(playlists.map(playlist => playlist.id))
    Object.keys(playlistScrollTopsRef.current).forEach(id => {
      if (!playlistIds.has(id)) {
        delete playlistScrollTopsRef.current[id]
      }
    })
  }, [playlists])

  useEffect(() => {
    if (!showPlaylist) {
      commitActivePlaylistState()
    }
  }, [commitActivePlaylistState, showPlaylist])

  useEffect(() => {
    if (!showPlaylist) return
    const playlist = playlists.find(p => p.id === activePlaylistId)
    const scrollTop = playlistScrollTopsRef.current[activePlaylistId] ?? playlist?.scrollTop ?? 0
    const frame = requestAnimationFrame(() => {
      if (scrollContainerRef.current) {
        scrollContainerRef.current.scrollTop = scrollTop
      }
    })

    return () => cancelAnimationFrame(frame)
  }, [activePlaylistId, playlists, showPlaylist])

  useEffect(() => {
    localStorage.setItem('currentTrack', JSON.stringify(currentTrack))
  }, [currentTrack])

  useEffect(() => {
    localStorage.setItem('useMiniApp', useMiniApp.toString())
  }, [useMiniApp])

  useEffect(() => {
    localStorage.setItem('language', language);
  }, [language]);

  useEffect(() => {
    localStorage.setItem(SELECTED_DSP_PRESET_STORAGE_KEY, selectedDspPresetId);
  }, [selectedDspPresetId]);

  useEffect(() => {
    localStorage.setItem('opacity', opacity.toString());
  }, [opacity]);

  useEffect(() => {
    localStorage.setItem('isShuffle', isShuffle.toString())
    localStorage.setItem('repeatMode', repeatMode)
  }, [isShuffle, repeatMode])

  useEffect(() => {
    localStorage.setItem('showVisualizer', showVisualizer.toString())
    localStorage.setItem('visType', visType)
  }, [showVisualizer, visType])

  useEffect(() => {
    localStorage.setItem('showWebUrlIcon', showWebUrlIcon.toString())
  }, [showWebUrlIcon])

  useEffect(() => {
    localStorage.setItem('showWebRadiosIcon', showWebRadiosIcon.toString())
  }, [showWebRadiosIcon])

  useEffect(() => {
    localStorage.setItem('showJamendoIcon', showJamendoIcon.toString())
  }, [showJamendoIcon])

  useEffect(() => {
    localStorage.setItem('showAudiusIcon', showAudiusIcon.toString())
  }, [showAudiusIcon])

  useEffect(() => {
    localStorage.setItem('showClockIcon', showClockIcon.toString())
  }, [showClockIcon])

  useEffect(() => {
    localStorage.setItem('showTrackArtist', showTrackArtist.toString())
  }, [showTrackArtist])

  useEffect(() => {
    localStorage.setItem('snapEnabled', snapEnabled.toString())
    window.ipcRenderer.send('set-snap-enabled', snapEnabled)
  }, [snapEnabled])

  useEffect(() => {
    const cleanupExtPlayTrack = window.ipcRenderer.on('external-play-track', (track: any, playlistId: string) => {
      if (playlistId) {
        setPlaybackPlaylistId(playlistId);
      }
      setCurrentTrack(track);
      playTrack(track.url);
    });

    const cleanupPlay = window.ipcRenderer.on('play-audius-track', (track: any) => {
      setPlaybackPlaylistId(activePlaylistId);
      setCurrentTrack(track);
      playTrack(track.url);
    });

    const cleanupAdd = window.ipcRenderer.on('add-audius-track', (track: any) => {
      setTracks(prev => {
        const exists = prev.some(t => t.id === track.id);
        if (exists) return prev;

        const currentIdx = prev.findIndex(t => t.id === currentTrack.id);
        if (currentIdx === -1) return [...prev, track];
        const next = [...prev];
        next.splice(currentIdx + 1, 0, track);
        return next;
      });
    });

    return () => {
      cleanupExtPlayTrack();
      cleanupPlay();
      cleanupAdd();
    };
  }, [activePlaylistId, currentTrack.id, playTrack])

  useEffect(() => {
    localStorage.setItem('playlistFontSize', playlistFontSize.toString())
  }, [playlistFontSize])

  useEffect(() => {
    const activeTab = playlistTabsRef.current?.querySelector('.active-tab');
    if (activeTab) {
      activeTab.scrollIntoView({ behavior: 'smooth', block: 'nearest', inline: 'center' });
    }
  }, [activePlaylistId])

  useEffect(() => {
    localStorage.setItem('progressStyle', progressStyle)
  }, [progressStyle])

  useEffect(() => {
    localStorage.setItem('textureEffect', textureEffect)
    player.setTextureEffect(textureEffect)
  }, [textureEffect])

  useEffect(() => {
    localStorage.setItem('textureMix', textureMix.toString())
    player.setTextureMix(textureMix)
  }, [textureMix])

  useEffect(() => {
    localStorage.setItem('vinylNoiseVol', vinylNoiseVol.toString())
    player.setVinylNoiseVolume(vinylNoiseVol)
  }, [vinylNoiseVol])

  useEffect(() => {
    localStorage.setItem('vinylCrackleVol', vinylCrackleVol.toString())
    player.setVinylCrackleVolume(vinylCrackleVol)
  }, [vinylCrackleVol])

  useEffect(() => {
    localStorage.setItem('vinylClicksVol', vinylClicksVol.toString())
    player.setVinylClicksVolume(vinylClicksVol)
  }, [vinylClicksVol])

  useEffect(() => {
    localStorage.setItem('vinylWowRate', vinylWowRate.toString())
    player.setVinylWowRate(vinylWowRate)
  }, [vinylWowRate])

  useEffect(() => {
    localStorage.setItem('vinylWowDepth', vinylWowDepth.toString())
    player.setVinylWowDepth(vinylWowDepth)
  }, [vinylWowDepth])

  useEffect(() => {
    localStorage.setItem('vinylFlutterRate', vinylFlutterRate.toString())
    player.setVinylFlutterRate(vinylFlutterRate)
  }, [vinylFlutterRate])

  useEffect(() => {
    localStorage.setItem('vinylFlutterDepth', vinylFlutterDepth.toString())
    player.setVinylFlutterDepth(vinylFlutterDepth)
  }, [vinylFlutterDepth])

  useEffect(() => {
    localStorage.setItem('vinylModulationEnabled', vinylModulationEnabled.toString())
    player.setVinylModulationEnabled(vinylModulationEnabled)
  }, [vinylModulationEnabled])

  useEffect(() => {
    localStorage.setItem('vinylCrackleType', vinylCrackleType)
    player.setVinylCrackleType(vinylCrackleType)
  }, [vinylCrackleType])

  useEffect(() => {
    localStorage.setItem('vinylSpeed', vinylSpeed)
    player.setVinylSpeed(vinylSpeed)

    if (isFirstSpeedChange.current) {
      isFirstSpeedChange.current = false
      return
    }

    if (vinylSpeed === '33') {
      setVinylWowRate(0.75)
      setVinylWowDepth(1)
    } else {
      setVinylWowRate(0.75)
      setVinylWowDepth(1)
    }
  }, [vinylSpeed])

  useEffect(() => {
    localStorage.setItem('vinylCartridge', vinylCartridge)
    const idMap: Record<string, string> = {
      'retro': 'retro-70s',
      'green': 'green-95',
      'silver': 'silver-100',
      'ruby': 'ruby-red',
      'sky': 'sky-blue',
      'obsidian': 'obsidian-black'
    };
    player.setCartridgeProfile((idMap[vinylCartridge] || 'green-95') as any);
  }, [vinylCartridge])

  useEffect(() => {
    localStorage.setItem('vinylPreamp', vinylPreamp)
    player.setPreampProfile(vinylPreamp as any)
  }, [vinylPreamp])

  useEffect(() => {
    localStorage.setItem('cassetteType', cassetteType)
    player.setCassetteProfile(cassetteType as any)
  }, [cassetteType])

  useEffect(() => {
    localStorage.setItem('cassetteHead', cassetteHead)
    player.setCassetteHeadProfile(cassetteHead as any)
  }, [cassetteHead])

  useEffect(() => {
    localStorage.setItem('cassetteDesign', cassetteDesign)
  }, [cassetteDesign])

  useEffect(() => {
    localStorage.setItem('vinylDesign', vinylDesign)
  }, [vinylDesign])

  useEffect(() => {
    const adjustedGains = resampleEqGains(eqGains, previousEqModeRef.current, eqMode)
    if (adjustedGains.length !== eqGains.length) {
      setEqGains(adjustedGains)
    }
    player.setEQMode(eqMode, adjustedGains)
    previousEqModeRef.current = eqMode
  }, [eqMode])

  useEffect(() => {
    localStorage.setItem('eqGains', JSON.stringify(eqGains))
    eqGains.forEach((g, i) => player.setEQBand(i, g))
  }, [eqGains])

  useEffect(() => {
    localStorage.setItem('eqEnabled', eqEnabled.toString())
    player.toggleEQ(eqEnabled)
  }, [eqEnabled])

  useEffect(() => {
    localStorage.setItem('agcEnabled', agcEnabled.toString())
    player.toggleAGC(agcEnabled)
  }, [agcEnabled])

  useEffect(() => {
    localStorage.setItem('naturalDynamicsEnabled', naturalDynamicsEnabled.toString())
    player.setNaturalDynamicsEnabled(naturalDynamicsEnabled)
  }, [naturalDynamicsEnabled])

  useEffect(() => {
    localStorage.setItem('naturalDynamicsGlobalMultiplier', naturalDynamicsMultiplier.toString())
    localStorage.setItem('naturalDynamicsThreshold', naturalDynamicsThreshold.toString())
    localStorage.setItem('naturalDynamicsAttack', naturalDynamicsAttack.toString())
    localStorage.setItem('naturalDynamicsRelease', naturalDynamicsRelease.toString())
    player.setNaturalDynamicsGlobal({
      multiplier: naturalDynamicsMultiplier,
      thresholdDb: naturalDynamicsThreshold,
      attackMs: naturalDynamicsAttack,
      releaseMs: naturalDynamicsRelease
    })
  }, [naturalDynamicsMultiplier, naturalDynamicsThreshold, naturalDynamicsAttack, naturalDynamicsRelease])

  useEffect(() => {
    localStorage.setItem('naturalDynamicsCrossovers', JSON.stringify(naturalDynamicsCrossovers))
    player.setNaturalDynamicsCrossovers(naturalDynamicsCrossovers)
  }, [naturalDynamicsCrossovers])

  useEffect(() => {
    localStorage.setItem('naturalDynamicsIntensities', JSON.stringify(naturalDynamicsIntensities))
    naturalDynamicsIntensities.forEach((value, index) => player.setNaturalDynamicsBandIntensity(index, value))
  }, [naturalDynamicsIntensities])

  useEffect(() => {
    localStorage.setItem('naturalDynamicsPlacement', naturalDynamicsPlacement)
    player.setNaturalDynamicsPlacement(naturalDynamicsPlacement)
  }, [naturalDynamicsPlacement])

  useEffect(() => {
    localStorage.setItem('advancedBassPlacement', advancedBassPlacement)
    player.setAdvancedBassPlacement(advancedBassPlacement)
  }, [advancedBassPlacement])

  useEffect(() => {
    localStorage.setItem('highsExciterEnabled', highsExciterEnabled.toString())
    player.setHighsExciterEnabled(highsExciterEnabled)
  }, [highsExciterEnabled])

  useEffect(() => {
    localStorage.setItem('highsExciterStrength', highsExciterStrength.toString())
    player.setHighsExciterStrength(highsExciterStrength)
  }, [highsExciterStrength])

  useEffect(() => {
    localStorage.setItem('highsExciterNoEffectBelow', highsExciterNoEffectBelow.toString())
    localStorage.setItem('highsExciterFullEffectAbove', highsExciterFullEffectAbove.toString())
    player.setHighsExciterFrequencies(highsExciterNoEffectBelow, highsExciterFullEffectAbove)
  }, [highsExciterNoEffectBelow, highsExciterFullEffectAbove])

  useEffect(() => {
    localStorage.setItem('highsExciterLpf', highsExciterLpf.toString())
    player.setHighsExciterLpf(highsExciterLpf)
  }, [highsExciterLpf])

  useEffect(() => {
    localStorage.setItem('highsExciterSwapChannels', highsExciterSwapChannels.toString())
    player.setHighsExciterSwapChannels(highsExciterSwapChannels)
  }, [highsExciterSwapChannels])

  useEffect(() => {
    localStorage.setItem('highsExciterInvertPhase', highsExciterInvertPhase.toString())
    player.setHighsExciterInvertPhase(highsExciterInvertPhase)
  }, [highsExciterInvertPhase])

  useEffect(() => {
    localStorage.setItem('balance', balance.toString())
    player.setBalance(balance)
  }, [balance])

  useEffect(() => {
    localStorage.setItem('bassBoost', bassBoost.toString())
    player.setBassBoost(advancedBassEnabled ? bassBoost : 0)
  }, [bassBoost, advancedBassEnabled])

  useEffect(() => {
    localStorage.setItem('hpfCleaner', hpfCleaner.toString())
    player.setHpfCleaner(advancedBassEnabled ? hpfCleaner : 0)
  }, [hpfCleaner, advancedBassEnabled])

  useEffect(() => {
    localStorage.setItem('bassEq60', bassEq60.toString())
    player.setBassEq60(advancedBassEnabled ? bassEq60 : 0)
  }, [bassEq60, advancedBassEnabled])

  useEffect(() => {
    localStorage.setItem('bassEq100', bassEq100.toString())
    player.setBassEq100(advancedBassEnabled ? bassEq100 : 0)
  }, [bassEq100, advancedBassEnabled])

  useEffect(() => {
    localStorage.setItem('bassEq300', bassEq300.toString())
    player.setBassEq300(advancedBassEnabled ? bassEq300 : 0)
  }, [bassEq300, advancedBassEnabled])

  useEffect(() => {
    localStorage.setItem('trueBass1Hz', trueBass1Hz.toString())
    localStorage.setItem('trueBass1Strength', trueBass1Strength.toString())
    player.setTrueBassBand1(trueBass1Hz, advancedBassEnabled ? trueBass1Strength : 0)
  }, [trueBass1Hz, trueBass1Strength, advancedBassEnabled])

  useEffect(() => {
    localStorage.setItem('trueBass2Hz', trueBass2Hz.toString())
    localStorage.setItem('trueBass2Strength', trueBass2Strength.toString())
    player.setTrueBassBand2(trueBass2Hz, advancedBassEnabled ? trueBass2Strength : 0)
  }, [trueBass2Hz, trueBass2Strength, advancedBassEnabled])

  useEffect(() => {
    localStorage.setItem('stereoEnhancement', stereoEnhancement.toString())
    player.setStereoEnhancement(advancedStereoEnabled ? stereoEnhancement : 0)
  }, [stereoEnhancement, advancedStereoEnabled])

  useEffect(() => {
    localStorage.setItem('advancedBassEnabled', advancedBassEnabled.toString())
  }, [advancedBassEnabled])

  useEffect(() => {
    localStorage.setItem('pitch432Enabled', pitch432Enabled.toString())
    player.setPitch432Enabled(pitch432Enabled)
  }, [pitch432Enabled])

  useEffect(() => {
    localStorage.setItem('advancedStereoEnabled', advancedStereoEnabled.toString())
  }, [advancedStereoEnabled])

  useEffect(() => {
    localStorage.setItem('stereoImage', stereoImage.toString())
    player.setStereoImage(advancedStereoEnabled ? stereoImage : 0)
  }, [stereoImage, advancedStereoEnabled])

  useEffect(() => {
    localStorage.setItem('stereoPhase', stereoPhase.toString())
    player.setStereoPhase(advancedStereoEnabled ? stereoPhase : 0)
  }, [stereoPhase, advancedStereoEnabled])

  useEffect(() => {
    localStorage.setItem('stereoDelay', stereoDelay.toString())
    player.setStereoDelay(advancedStereoEnabled ? stereoDelay : 0)
  }, [stereoDelay, advancedStereoEnabled])

  useEffect(() => {
    localStorage.setItem('stereoAmbience', stereoAmbience.toString())
    player.setStereoAmbience(advancedStereoEnabled ? stereoAmbience : 0)
  }, [stereoAmbience, advancedStereoEnabled])

  useEffect(() => {
    localStorage.setItem('fakeStereo', fakeStereo.toString())
    player.setFakeStereo(advancedStereoEnabled ? fakeStereo : false)
  }, [fakeStereo, advancedStereoEnabled])

  useEffect(() => {
    localStorage.setItem('centerBassFreq', centerBassFreq.toString())
    player.setCenterBassFreq(advancedStereoEnabled ? centerBassFreq : 0)
  }, [centerBassFreq, advancedStereoEnabled])

  useEffect(() => {
    localStorage.setItem('masterSourceGain', masterSourceGain.toString())
    player.updateSourceGain(masterSourceGain)
  }, [masterSourceGain])

  useEffect(() => {
    localStorage.setItem('oaNatureMusicDepth', oaNatureMusicDepth.toString())
    player.setOaNatureMusicDepth(oaNatureEnabled ? oaNatureMusicDepth : 0)
  }, [oaNatureMusicDepth, oaNatureEnabled])

  useEffect(() => {
    localStorage.setItem('isPlaying', isPlaying.toString());
  }, [isPlaying])

  useEffect(() => {
    localStorage.setItem('playerProgress', progress.toString());
  }, [progress])

  useEffect(() => {
    localStorage.setItem('masterLimiterEnabled', masterLimiterEnabled.toString())
    player.setLimiterEnabled(masterLimiterEnabled)
  }, [masterLimiterEnabled])

  useEffect(() => {
    localStorage.setItem('digitalToReelEnabled', digitalToReelEnabled.toString());
    player.setDigitalToReelEnabled(digitalToReelEnabled);
  }, [digitalToReelEnabled]);

  useEffect(() => {
    const settings = {
      masterVolume: oaNatureMasterVolume,
      rainVolume: oaNatureRainVolume,
      windVolume: oaNatureWindVolume,
      rainTone: oaNatureRainTone,
      windIntensity: oaNatureWindIntensity,
      windowClosed: oaNatureWindowClosed,
      stereoWidth: oaNatureStereoWidth,
      aeroPhaseDepth: oaNatureAeroPhaseDepth,
      aeroPhaseRate: oaNatureAeroPhaseRate,
      aeroPhaseWaveform: oaNatureAeroPhaseWaveform as any,
      rainLoopMode: oaNatureRainLoopMode as any,
      dropDensities: oaNatureDropDensities,
      thunderVolume: oaNatureThunderVolume,
      thunderDensity: oaNatureThunderDensity
    };

    localStorage.setItem('oaNatureEnabled', oaNatureEnabled.toString());
    localStorage.setItem('oaNatureMasterVolume', oaNatureMasterVolume.toString());
    localStorage.setItem('oaNatureRainVolume', oaNatureRainVolume.toString());
    localStorage.setItem('oaNatureWindVolume', oaNatureWindVolume.toString());
    localStorage.setItem('oaNatureRainTone', oaNatureRainTone.toString());
    localStorage.setItem('oaNatureWindIntensity', oaNatureWindIntensity.toString());
    localStorage.setItem('oaNatureWindowClosed', oaNatureWindowClosed.toString());
    localStorage.setItem('oaNatureStereoWidth', oaNatureStereoWidth.toString());
    localStorage.setItem('oaNatureAeroPhaseDepth', oaNatureAeroPhaseDepth.toString());
    localStorage.setItem('oaNatureAeroPhaseRate', oaNatureAeroPhaseRate.toString());
    localStorage.setItem('oaNatureAeroPhaseWaveform', oaNatureAeroPhaseWaveform);
    localStorage.setItem('oaNatureRainLoopMode', oaNatureRainLoopMode);
    localStorage.setItem('oaNatureDropDensities', JSON.stringify(oaNatureDropDensities));
    localStorage.setItem('oaNatureThunderVolume', oaNatureThunderVolume.toString());
    localStorage.setItem('oaNatureThunderDensity', oaNatureThunderDensity.toString());

    if (oaNatureEnabled) {
      startAmbientSound(settings, 4);
    } else {
      setAmbientSettings(settings);
      stopAmbientSound(2);
    }

  }, [oaNatureEnabled, oaNatureMasterVolume, oaNatureRainVolume, oaNatureWindVolume, oaNatureRainTone, oaNatureWindIntensity, oaNatureWindowClosed, oaNatureStereoWidth, oaNatureAeroPhaseDepth, oaNatureAeroPhaseRate, oaNatureAeroPhaseWaveform, oaNatureRainLoopMode, oaNatureDropDensities, oaNatureThunderVolume, oaNatureThunderDensity]);

  useEffect(() => {
    return () => {
      stopAmbientSound();
    };
  }, []);

  useEffect(() => {
    player.setDtrDrive(dtrDrive);
  }, [dtrDrive]);

  useEffect(() => {
    player.setDtrTapeHiss(dtrTapeHiss);
  }, [dtrTapeHiss]);

  useEffect(() => {
    player.setDtrWowFreq(dtrWowFreq);
  }, [dtrWowFreq]);

  useEffect(() => {
    player.setDtrWowDepth(dtrWowDepth);
  }, [dtrWowDepth]);

  useEffect(() => {
    player.setDtrFlutterFreq(dtrFlutterFreq);
  }, [dtrFlutterFreq]);

  useEffect(() => {
    player.setDtrFlutterDepth(dtrFlutterDepth);
  }, [dtrFlutterDepth]);

  useEffect(() => {
    player.setDtrTapeSpeed(dtrTapeSpeed as any);
  }, [dtrTapeSpeed]);

  useEffect(() => {
    player.setDtrTapeWidth(dtrTapeWidth as any);
  }, [dtrTapeWidth]);

  useEffect(() => {
    player.setDtrAeroPhaseDepth(dtrAeroPhaseDepth);
  }, [dtrAeroPhaseDepth]);

  useEffect(() => {
    player.setDtrAeroPhaseRate(dtrAeroPhaseRate);
  }, [dtrAeroPhaseRate]);

  useEffect(() => {
    player.setDtrAeroPhaseWaveform(dtrAeroPhaseWaveform as any);
  }, [dtrAeroPhaseWaveform]);

  useEffect(() => {
    localStorage.setItem('masterLimiterThreshold', masterLimiterThreshold.toString())
    player.updateLimiterThreshold(masterLimiterThreshold, masterMaximizer)
  }, [masterLimiterThreshold, masterMaximizer])

  useEffect(() => {
    localStorage.setItem('masterLimiterRatio', masterLimiterRatio.toString())
    localStorage.setItem('masterLimiterAttack', masterLimiterAttack.toString())
    player.updateLimiterParams(masterLimiterRatio, masterLimiterAttack)
  }, [masterLimiterRatio, masterLimiterAttack])

  useEffect(() => {
    localStorage.setItem('masterMaximizer', masterMaximizer.toString())
    // Already updated along with threshold
  }, [masterMaximizer])

  useEffect(() => {
    localStorage.setItem('playlistPos', playlistPos)
    const isVert = (playlistPos === 'top' || playlistPos === 'bottom')
    const mode = isVert
      ? (showPlaylist ? 'vert-list' : 'vert-no-list')
      : (showPlaylist ? 'horiz-list' : 'horiz-no-list')

    if (window.electronAPI && window.electronAPI.updateWindowMode) {
      window.electronAPI.updateWindowMode(mode)
    }
  }, [playlistPos, showPlaylist])

  useEffect(() => {
    const fetchDevices = async () => {
      const devices = await player.getOutputDevices()
      setOutputDevices(devices)
    }
    if (showSettings) {
      fetchDevices()
      // Also listen for changes in devices
      navigator.mediaDevices.addEventListener('devicechange', fetchDevices)
      return () => navigator.mediaDevices.removeEventListener('devicechange', fetchDevices)
    }
  }, [showSettings])

  useEffect(() => {
    localStorage.setItem('selectedDeviceId', selectedDeviceId)
    player.setOutputDevice(selectedDeviceId)
  }, [selectedDeviceId])

  useEffect(() => {
    localStorage.setItem('confirmClose', confirmClose.toString())
  }, [confirmClose])

  useEffect(() => {
    localStorage.setItem('showVinylArm', showVinylArm.toString())
  }, [showVinylArm])

  useEffect(() => {
    localStorage.setItem('showVuMeters', showVuMeters.toString())
  }, [showVuMeters])

  useEffect(() => {
    localStorage.setItem('vuMeterStyle', vuMeterStyle)
  }, [vuMeterStyle])

  useEffect(() => {
    localStorage.setItem('vuMeterShape', vuMeterShape)
  }, [vuMeterShape])

  useEffect(() => {
    localStorage.setItem('sampleRate', sampleRate)
    localStorage.setItem('bitDepth', bitDepth)
    localStorage.setItem('latencyMode', latencyMode)
    localStorage.setItem('bufferSize', bufferSize)
    player.setEngineParameters(sampleRate, bitDepth, latencyMode, parseInt(bufferSize, 10))
  }, [sampleRate, bitDepth, latencyMode, bufferSize])

  // Playlist Sanitization on Startup
  useEffect(() => {
    let removedCount = 0;
    let currentTrackRemoved = false;

    // Check if currentTrack itself is problematic
    const checkTrack = (t: Track) => {
      const isJamendo = t.url.includes('jamendo.com');
      const isMangled = t.url.includes('\\https:') || t.url.includes('/https:');
      const hasTemporaryToken = t.url.includes('trackid=') && t.url.includes('&from=');
      const isTitleSuspicious = t.title.includes('trackid=') || t.title.includes('&from=');

      return isJamendo && (isMangled || hasTemporaryToken || isTitleSuspicious);
    };

    if (checkTrack(currentTrack)) {
      currentTrackRemoved = true;
    }

    const sanitizedPlaylists = playlists.map(pl => {
      const initialCount = pl.tracks.length;
      const filtered = pl.tracks.filter(t => {
        if (checkTrack(t)) {
          if (t.id === currentTrack.id) currentTrackRemoved = true;
          return false;
        }
        return true;
      });
      removedCount += (initialCount - filtered.length);
      return { ...pl, tracks: filtered };
    });

    if (removedCount > 0 || currentTrackRemoved) {
      setPlaylists(sanitizedPlaylists);
      const active = sanitizedPlaylists.find(p => p.id === activePlaylistId);
      if (active) {
        setTracks(active.tracks);
        if (currentTrackRemoved) {
          if (active.tracks.length > 0) {
            setCurrentTrack(active.tracks[0]);
          } else {
            setCurrentTrack({ id: '0', title: 'No track', artist: '', duration: '--:--', url: '' });
          }
        }
      }
      setShowCleanupNotify(true);
      setTimeout(() => setShowCleanupNotify(false), 8000);
    }
  }, []);

  // Realistic Rotation Logic (Slow down)
  useEffect(() => {
    if (isPlaying) {
      vinylControls.start({
        rotate: [rotationRef.current, rotationRef.current + 360],
        transition: { repeat: Infinity, duration: 3, ease: "linear" }
      })
      cassetteControls.start({
        rotate: [rotationRef.current, rotationRef.current + 360],
        transition: { repeat: Infinity, duration: 2, ease: "linear" }
      })
    } else {
      vinylControls.stop()
      cassetteControls.stop()
      vinylControls.start({
        rotate: rotationRef.current + 45,
        transition: { duration: 1.5, ease: "easeOut" }
      })
      cassetteControls.start({
        rotate: rotationRef.current + 30,
        transition: { duration: 1.2, ease: "easeOut" }
      })
    }
  }, [isPlaying, visualMode, isMini, currentTrack.id])

  useEffect(() => {
    let interval: any
    if (isPlaying) {
      interval = setInterval(() => {
        rotationRef.current = (rotationRef.current + 6) % 360000
      }, 50)
    }
    return () => clearInterval(interval)
  }, [isPlaying])

  // EQ Animation Loop
  useEffect(() => {

    if ((showDsp || showEqualizer) && isPlaying) {
      const updateLevels = () => {
        const levels = player.getEQLevels()
        levels.forEach((level, i) => {
          if (eqLevelsRef.current[i]) {
            const scaledLevel = Math.pow(level, 1.2) * 100
            eqLevelsRef.current[i].style.height = `${scaledLevel}%`
            eqLevelsRef.current[i].style.opacity = (isLight ? 0.18 + level * 0.32 : 0.2 + level * 0.5).toString()
          }
        })
        eqAnimRef.current = requestAnimationFrame(updateLevels)
      }
      eqAnimRef.current = requestAnimationFrame(updateLevels)
    } else {
      if (eqAnimRef.current) cancelAnimationFrame(eqAnimRef.current)
      eqLevelsRef.current.forEach(el => {
        if (el) el.style.height = '0%'
      })
    }
    return () => {
      if (eqAnimRef.current) cancelAnimationFrame(eqAnimRef.current)
    }
  }, [showDsp, showEqualizer, isPlaying, isLight])

  // Update track duration in playlist once loaded
  useEffect(() => {
    if (duration > 0 && currentTrack.duration === '--:--') {
      setTracks(prev => prev.map(t =>
        t.id === currentTrack.id ? { ...t, duration: formatTime(duration) } : t
      ))
      setCurrentTrack(prev => ({ ...prev, duration: formatTime(duration) }))
    }
  }, [duration, currentTrack.id])

  // Jamendo Fetching
  useEffect(() => {
    if (!showJamendoModal) return;

    const fetchJamendo = async () => {
      setJamendoLoading(true);
      let order = 'releasedate_desc';
      let tags = '';

      if (jamendoActiveTab === 'popular') order = 'popularity_total_desc';
      if (jamendoActiveTab === 'played') order = 'listentotal_desc';
      if (jamendoActiveTab === 'genre') {
        order = 'popularity_total_desc';
        tags = selectedGenre.toLowerCase();
      }

      let searchParam = '';
      if (jamendoActiveTab === 'search' && jamendoSearchQuery) {
        searchParam = `&namesearch=${encodeURIComponent(jamendoSearchQuery)}`;
      }

      const JAM_ID = '4ccf3cf5';
      const url = `https://api.jamendo.com/v3.0/tracks/?client_id=${JAM_ID}&format=json&limit=30&order=${order}${tags ? `&tags=${tags}` : ''}${searchParam}`;

      try {
        const res = await fetch(url);
        const data = await res.json();
        setJamendoTracks(data.results || []);
      } catch (e) {
        console.error("Jamendo fetch error:", e);
      } finally {
        setJamendoLoading(false);
      }
    };

    fetchJamendo();
  }, [showJamendoModal, jamendoActiveTab, selectedGenre, jamendoSearchQuery]);

  const handlePlayJamendo = (jt: any) => {
    const track = convertJamendoTrack(jt);
    if (currentTrack.id === track.id) {
      togglePlay(track.url);
    } else {
      setPlaybackPlaylistId(activePlaylistId);
      setCurrentTrack(track);
      playTrack(track.url);
    }
  };

  const handleAddJamendo = (jt: any) => {
    const newTrack = convertJamendoTrack(jt);
    setTracks(prev => {
      const currentIdx = prev.findIndex(t => t.id === currentTrack.id);
      if (currentIdx === -1) return [...prev, newTrack];
      const next = [...prev];
      next.splice(currentIdx + 1, 0, newTrack);
      return next;
    });
  };

  const filteredTracks = useMemo(() => {
    return tracks.filter(t =>
      t.title.toLowerCase().includes(searchQuery.toLowerCase()) ||
      t.artist.toLowerCase().includes(searchQuery.toLowerCase())
    )
  }, [tracks, searchQuery])

  const activePlaylist = useMemo(() => {
    return playlists.find(p => p.id === activePlaylistId)
  }, [activePlaylistId, playlists])

  const handleTrackSelect = async (track: Track) => {
    if (!track || !track.url) return
    setPlaybackPlaylistId(activePlaylistId)
    setCurrentTrack(track)
    playTrack(track.url)
    if (track.url.startsWith('media:')) {
      const filePath = track.url.replace('media:', '')
      const info = await window.electronAPI.getFileInfo(filePath, false)
      if (info) {
        const updatedTrack = {
          ...track,
          title: info.title || track.title,
          artist: info.artist && info.artist !== 'Unknown Artist' ? info.artist : track.artist,
          duration: info.duration ? formatTime(info.duration) : track.duration
        }
        if (updatedTrack.title !== track.title || updatedTrack.artist !== track.artist || updatedTrack.duration !== track.duration) {
          setCurrentTrack(updatedTrack)
          setTracks(prev => prev.map(t => t.id === track.id ? updatedTrack : t))
        }
      }
    }
  }

  const handleNext = (respectRepeatOne = false) => {
    const playlistId = playbackPlaylistIdRef.current
    const playlistTracks = playlistId === activePlaylistId
      ? tracksRef.current
      : playlistsRef.current.find(p => p.id === playlistId)?.tracks || []
    const activeTrack = currentTrackRef.current
    const mode = repeatModeRef.current
    if (playlistTracks.length === 0) return
    if (respectRepeatOne && mode === 'one') {
      if (activeTrack?.url) playTrack(activeTrack.url)
      return
    }
    let nextIdx
    if (isShuffleRef.current) {
      nextIdx = Math.floor(Math.random() * playlistTracks.length)
      if (nextIdx === playlistTracks.findIndex(t => t.id === activeTrack.id) && playlistTracks.length > 1) {
        nextIdx = (nextIdx + 1) % playlistTracks.length
      }
    } else {
      const currentIdx = playlistTracks.findIndex(t => t.id === activeTrack.id)
      nextIdx = currentIdx + 1
      if (nextIdx >= playlistTracks.length) {
        if (mode === 'all') {
          nextIdx = 0
        } else {
          if (respectRepeatOne) stop()
          return
        }
      }
    }
    handleTrackSelect(playlistTracks[nextIdx])
  }

  const handlePrev = () => {
    const playlistId = playbackPlaylistIdRef.current
    const playlistTracks = playlistId === activePlaylistId
      ? tracksRef.current
      : playlistsRef.current.find(p => p.id === playlistId)?.tracks || []
    const activeTrack = currentTrackRef.current
    if (playlistTracks.length === 0) return
    const currentIdx = playlistTracks.findIndex(t => t.id === activeTrack.id)
    let prevIdx = currentIdx - 1
    if (prevIdx < 0) {
      prevIdx = repeatModeRef.current === 'all' ? playlistTracks.length - 1 : 0
    }
    handleTrackSelect(playlistTracks[prevIdx])
  }

  useEffect(() => {
    player.onEnd = () => handleNext(true)
  }, [tracks, currentTrack, isShuffle, repeatMode])

  useEffect(() => {
    const cleanup = window.ipcRenderer.on('tray-control', (command, value) => {
      switch (command) {
        case 'toggle-play':
          togglePlay();
          break;
        case 'stop':
          stop();
          break;
        case 'next':
          handleNext();
          break;
        case 'prev':
          handlePrev();
          break;
        case 'volume':
          updateVolume(value);
          break;
      }
    })
    return cleanup;
  }, [togglePlay, stop, handleNext, handlePrev, updateVolume])

  const handleCloseApp = () => {
    if (confirmClose) {
      setShowExitConfirm(true)
    } else {
      window.ipcRenderer.send('window-close')
    }
  }

  const processMetadataQueue = async () => {
    if (isProcessingMetadataRef.current || metadataQueueRef.current.length === 0) return;
    isProcessingMetadataRef.current = true;

    while (metadataQueueRef.current.length > 0) {
      const batch = metadataQueueRef.current.splice(0, 3);
      await Promise.all(
        batch.map(async (item) => {
          try {
            const isFlac = /\.flac$/i.test(item.path);
            const [cover, info] = await Promise.all([
              window.electronAPI.getCover(item.path, !isFlac),
              window.electronAPI.getFileInfo(item.path, false),
            ]);

            setTracks((prevTracks) => {
              const updated = prevTracks.map((t) => {
                if (t.id === item.id) {
                  return {
                    ...t,
                    title: info?.title || item.path.split(/[\\\/]/).pop()?.replace(/\.[^/.]+$/, "") || 'Unknown',
                    artist: info?.artist && info.artist !== 'Unknown Artist' ? info.artist : '',
                    duration: info?.duration ? formatTime(info.duration) : '--:--',
                    cover,
                  };
                }
                return t;
              });

              // Also update currently playing track reference if it's the one we just resolved
              setCurrentTrack((curr) => {
                if (curr && curr.id === item.id) {
                  return {
                    ...curr,
                    title: info?.title || item.path.split(/[\\\/]/).pop()?.replace(/\.[^/.]+$/, "") || 'Unknown',
                    artist: info?.artist && info.artist !== 'Unknown Artist' ? info.artist : '',
                    duration: info?.duration ? formatTime(info.duration) : '--:--',
                    cover,
                  };
                }
                return curr;
              });

              return updated;
            });
          } catch (err) {
            console.error('Error loading metadata for track:', item.path, err);
          }
        })
      );

      // tiny breather to ensure UI reactivity
      await new Promise((resolve) => setTimeout(resolve, 50));
    }

    isProcessingMetadataRef.current = false;
  };

  const addTracksFromPaths = async (paths: string[]) => {
    const initialTracks: Track[] = paths.map(p => {
      let sanitizedPath = p;
      if (p.includes('\\https:') || p.includes('/https:')) {
        const match = p.match(/https?[:\/]+.+/);
        if (match) sanitizedPath = match[0].replace(/\\/g, '/');
      }

      const uniqueId = `${Date.now()}-${Math.random().toString(36).substr(2, 9)}`
      const title = sanitizedPath.split(/[\\\/]/).pop()?.replace(/\.[^/.]+$/, "") || 'Unknown';
      return {
        id: uniqueId,
        title,
        artist: '',
        duration: '--:--',
        url: sanitizedPath.startsWith('http') ? sanitizedPath : `media:${sanitizedPath}`,
        cover: null
      };
    });

    setTracks(prev => {
      const updated = [...prev, ...initialTracks];
      const current = currentTrackRef.current;
      if (prev.length === 0 && initialTracks.length > 0 && (!current?.url || current.id === '0')) {
        setCurrentTrack(initialTracks[0]);
        setPlaybackPlaylistId(activePlaylistId);
      }
      return updated;
    });

    initialTracks.forEach(t => {
      const actualPath = t.url.replace('media:', '');
      metadataQueueRef.current.push({ id: t.id, path: actualPath });
    });

    processMetadataQueue();
  };

  useEffect(() => {
    const cleanupFolders = window.ipcRenderer.on('folders-loaded', async (folders: string[]) => {
      try {
        const paths = await window.electronAPI.scanFoldersRecursive(folders);
        if (paths && paths.length > 0) {
          addTracksFromPaths(paths);
        }
      } catch (err) {
        console.error('Failed to scan folders:', err);
      }
    });

    return () => {
      cleanupFolders();
    };
  }, [tracks.length, currentTrack]);

  const handleAddFiles = async () => {
    const paths = await window.electronAPI.openFiles()
    if (paths.length > 0) addTracksFromPaths(paths)
  }

  const handleAddFolder = async () => {
    window.ipcRenderer.send('open-folder-selector');
  }

  const handleRemoveTrack = (trackId?: string) => {
    const idsToRemove = selectedTrackIds.length > 1 ? selectedTrackIds : [trackId || currentTrack.id];
    const newTracks = tracks.filter(t => !idsToRemove.includes(t.id));
    setTracks(newTracks);
    if (idsToRemove.includes(currentTrack.id) && newTracks.length > 0) {
      setCurrentTrack(newTracks[0]);
    } else if (newTracks.length === 0) {
      setCurrentTrack({ id: '0', title: 'No track', artist: '', duration: '--:--', url: '' });
    }
    setSelectedTrackIds([]);
    setSelectedTrackId(null);
    setContextMenu(null);
  }

  const handleAddUrl = () => {
    if (!newUrl) return
    const track: Track = {
      id: `url-${Date.now()}-${Math.random().toString(36).substr(2, 9)}`,
      title: newUrl.split('/').pop() || 'Web Stream',
      artist: 'URL Source',
      duration: 'Live',
      url: newUrl
    }
    setTracks(prev => [...prev, track])
    const current = currentTrackRef.current;
    if (tracks.length === 0 && (!current?.url || current.id === '0')) {
      setCurrentTrack(track)
      setPlaybackPlaylistId(activePlaylistId)
    }
    setNewUrl('')
    setShowUrlModal(false)
  }

  const handleVolumeWheel = (e: React.WheelEvent) => {
    e.preventDefault()
    const step = 0.01
    const delta = e.deltaY < 0 ? step : -step
    const newVolume = Math.max(0, Math.min(1, volume + delta))
    updateVolume(newVolume)

    setShowVolumeTooltip(true)
    if (volTooltipTimeoutRef.current) clearTimeout(volTooltipTimeoutRef.current)
    volTooltipTimeoutRef.current = setTimeout(() => setShowVolumeTooltip(false), 1000)
  }

  const handleContextMenu = (e: React.MouseEvent, track: Track) => {
    e.preventDefault()
    setContextMenu({ x: e.clientX, y: e.clientY, track })
  }

  const handleDrop = (e: React.DragEvent) => {
    e.preventDefault()
    const files = Array.from(e.dataTransfer.files)
    const paths = files.map(f => (f as any).path).filter(p => /\.(mp3|wav|ogg|flac|mp4|mkv|mov)$/i.test(p))
    if (paths.length > 0) addTracksFromPaths(paths)
  }

  const handleSavePlaylist = async () => {
    if (tracks.length === 0) return
    const playlist = playlists.find(p => p.id === activePlaylistId)
    const defaultName = playlist?.name || 'Playlist'
    await window.electronAPI.savePlaylist(JSON.stringify(tracks), defaultName)
  }

  const handleLoadPlaylist = async () => {
    const result = await window.electronAPI.loadPlaylist()
    if (result && result.paths && result.paths.length > 0) {
      if (tracks.length > 0) {
        setPendingPlaylistPaths(result.paths)
        setPendingPlaylistName(result.name)
        setShowImportWarning(true)
      } else {
        addTracksFromPaths(result.paths)
        renameActivePlaylist(result.name)
      }
    }
  }

  // Keyboard shortcuts
  hotkeyHandlersRef.current = {
    'toggle-dsp': () => { setShowDsp(true); window.ipcRenderer.send('open-dsp'); },
    'toggle-equalizer': () => {
      window.ipcRenderer.send('open-equalizer');
    },
    'toggle-settings': () => setShowSettings(v => !v),
    'toggle-list': () => setShowPlaylist(v => !v),
    'volume-up': () => updateVolume(Math.min(1, volumeRef.current + 0.05)),
    'volume-down': () => updateVolume(Math.max(0, volumeRef.current - 0.05)),
    'play-pause': () => togglePlay(),
    'stop': () => stop(),
    'next': () => handleNext(),
    'prev': () => handlePrev(),
    'file-info': () => {
      const id = selectedTrackId || currentTrackRef.current.id;
      const trk = tracks.find(t => t.id === id);
      if (trk) { setInfoTrack(trk); setShowInfoModal(true); }
    },
    'seek-forward': () => { if (durationRef.current > 0 && isFinite(durationRef.current)) seek(Math.min(1, progressRef.current + 5 / durationRef.current)); },
    'seek-back': () => { if (durationRef.current > 0 && isFinite(durationRef.current)) seek(Math.max(0, progressRef.current - 5 / durationRef.current)); },
    'add-file': () => handleAddFiles(),
    'add-folder': () => handleAddFolder(),
    'remove-selected': () => handleRemoveTrack(selectedTrackId || currentTrackRef.current.id),
    'save-playlist': () => handleSavePlaylist(),
    'load-playlist': () => handleLoadPlaylist(),
    'rename-playlist': () => setShowRenameModal(true),
    'add-url': () => handleAddUrl(),
    'web-radios': () => setShowRadiosModal(v => !v),
    'jamendo': () => setShowJamendoModal(v => !v),
    'toggle-shuffle': () => setIsShuffle(v => !v),
    'cycle-repeat': () => setRepeatMode(m => m === 'none' ? 'all' : m === 'all' ? 'one' : 'none'),
    'toggle-mini': () => window.ipcRenderer.send(isMini ? 'restore-main-window' : 'window-minimize'),
    'next-playlist-tab': () => {
      const idx = playlists.findIndex(p => p.id === activePlaylistId);
      if (idx < playlists.length - 1) handleSwitchPlaylist(playlists[idx + 1].id);
    },
    'prev-playlist-tab': () => {
      const idx = playlists.findIndex(p => p.id === activePlaylistId);
      if (idx > 0) handleSwitchPlaylist(playlists[idx - 1].id);
    },
    'select-up': () => {
      const currentRefId = selectedTrackId || currentTrackRef.current.id;
      let idx = filteredTracks.findIndex(t => t.id === currentRefId);
      if (idx > 0) {
        const nextIdx = idx - 1;
        const anchorIdx = lastClickedIdxRef.current >= 0 ? lastClickedIdxRef.current : idx;
        const from = Math.min(anchorIdx, nextIdx);
        const to = Math.max(anchorIdx, nextIdx);
        const ids = filteredTracks.slice(from, to + 1).map(t => t.id);
        setSelectedTrackIds(ids);
        setSelectedTrackId(filteredTracks[nextIdx].id);
        if (lastClickedIdxRef.current === -1) lastClickedIdxRef.current = idx;
      }
    },
    'select-down': () => {
      const currentRefId = selectedTrackId || currentTrackRef.current.id;
      let idx = filteredTracks.findIndex(t => t.id === currentRefId);
      if (idx >= 0 && idx < filteredTracks.length - 1) {
        const nextIdx = idx + 1;
        const anchorIdx = lastClickedIdxRef.current >= 0 ? lastClickedIdxRef.current : idx;
        const from = Math.min(anchorIdx, nextIdx);
        const to = Math.max(anchorIdx, nextIdx);
        const ids = filteredTracks.slice(from, to + 1).map(t => t.id);
        setSelectedTrackIds(ids);
        setSelectedTrackId(filteredTracks[nextIdx].id);
        if (lastClickedIdxRef.current === -1) lastClickedIdxRef.current = idx;
      }
    },
    'quit': () => {
      if (confirmClose) setShowExitConfirm(true);
      else window.ipcRenderer.send('window-close');
    },
  };

  useEffect(() => {
    const cleanup = setupHotkeys((action) => {
      const handler = hotkeyHandlersRef.current?.[action];
      if (handler) handler();
    });
    return cleanup;
  }, []);

  // Sync state between windows
  useEffect(() => {
    const handleStorage = (e: StorageEvent) => {
      const isAdvancedBassActive = localStorage.getItem('advancedBassEnabled') !== 'false';
      const isPitch432Active = localStorage.getItem('pitch432Enabled') === 'true';
      const isAdvancedStereoActive = localStorage.getItem('advancedStereoEnabled') !== 'false';
      if (e.key === 'eqGains' && e.newValue) {
        const newGains = JSON.parse(e.newValue);
        setEqGains(newGains);
        newGains.forEach((g: number, i: number) => player.setEQBand(i, g));
      }
      if (e.key === 'eqMode' && e.newValue) {
        const newMode = parseInt(e.newValue, 10) as EqMode;
        setEqMode(newMode);
        player.setEQMode(newMode, eqGains);
      }
      if (e.key === 'eqEnabled' && e.newValue) {
        const enabled = e.newValue === 'true';
        setEqEnabled(enabled);
        player.toggleEQ(enabled);
      }
      if (e.key === 'naturalDynamicsEnabled' && e.newValue !== null) {
        const enabled = e.newValue === 'true';
        setNaturalDynamicsEnabled(enabled);
        player.setNaturalDynamicsEnabled(enabled);
      }
      if (e.key === 'naturalDynamicsGlobalMultiplier' && e.newValue) {
        const value = parseFloat(e.newValue);
        setNaturalDynamicsMultiplier(value);
        player.setNaturalDynamicsGlobal({ multiplier: value });
      }
      if (e.key === 'naturalDynamicsThreshold' && e.newValue) {
        const value = parseFloat(e.newValue);
        setNaturalDynamicsThreshold(value);
        player.setNaturalDynamicsGlobal({ thresholdDb: value });
      }
      if (e.key === 'naturalDynamicsAttack' && e.newValue) {
        const value = parseFloat(e.newValue);
        setNaturalDynamicsAttack(value);
        player.setNaturalDynamicsGlobal({ attackMs: value });
      }
      if (e.key === 'naturalDynamicsRelease' && e.newValue) {
        const value = parseFloat(e.newValue);
        setNaturalDynamicsRelease(value);
        player.setNaturalDynamicsGlobal({ releaseMs: value });
      }
      if (e.key === 'naturalDynamicsCrossovers' && e.newValue) {
        const values = JSON.parse(e.newValue).slice(0, 5);
        setNaturalDynamicsCrossovers(values);
        player.setNaturalDynamicsCrossovers(values);
      }
      if (e.key === 'naturalDynamicsIntensities' && e.newValue) {
        const values = JSON.parse(e.newValue).slice(0, 6);
        setNaturalDynamicsIntensities(values);
        values.forEach((value: number, index: number) => player.setNaturalDynamicsBandIntensity(index, value));
      }
      if (e.key === 'naturalDynamicsPlacement' && e.newValue) {
        const value = e.newValue === 'post-stereo' ? 'post-stereo' : 'pre-tone';
        setNaturalDynamicsPlacement(value);
        player.setNaturalDynamicsPlacement(value);
      }
      if (e.key === 'highsExciterEnabled' && e.newValue !== null) {
        const enabled = e.newValue === 'true';
        setHighsExciterEnabled(enabled);
        player.setHighsExciterEnabled(enabled);
      }
      if (e.key === 'highsExciterStrength' && e.newValue !== null) {
        const val = parseFloat(e.newValue);
        setHighsExciterStrength(val);
        player.setHighsExciterStrength(val);
      }
      if (e.key === 'highsExciterNoEffectBelow' && e.newValue !== null) {
        const val = parseFloat(e.newValue);
        setHighsExciterNoEffectBelow(val);
        const currentAboveSaved = localStorage.getItem('highsExciterFullEffectAbove');
        const currentAbove = currentAboveSaved ? parseFloat(currentAboveSaved) : 6000;
        player.setHighsExciterFrequencies(val, currentAbove);
      }
      if (e.key === 'highsExciterFullEffectAbove' && e.newValue !== null) {
        const val = parseFloat(e.newValue);
        setHighsExciterFullEffectAbove(val);
        const currentBelowSaved = localStorage.getItem('highsExciterNoEffectBelow');
        const currentBelow = currentBelowSaved ? parseFloat(currentBelowSaved) : 2000;
        player.setHighsExciterFrequencies(currentBelow, val);
      }
      if (e.key === 'highsExciterLpf' && e.newValue !== null) {
        const val = parseFloat(e.newValue);
        setHighsExciterLpf(val);
        player.setHighsExciterLpf(val);
      }
      if (e.key === 'highsExciterSwapChannels' && e.newValue !== null) {
        const enabled = e.newValue === 'true';
        setHighsExciterSwapChannels(enabled);
        player.setHighsExciterSwapChannels(enabled);
      }
      if (e.key === 'highsExciterInvertPhase' && e.newValue !== null) {
        const enabled = e.newValue === 'true';
        setHighsExciterInvertPhase(enabled);
        player.setHighsExciterInvertPhase(enabled);
      }
      if (e.key === 'pitch432Enabled' && e.newValue !== null) {
        setPitch432Enabled(e.newValue === 'true');
        player.setPitch432Enabled(e.newValue === 'true');
      }

      if (e.key === 'advancedBassEnabled' && e.newValue !== null) {
        const enabled = e.newValue !== 'false';
        const nextBassBoost = parseFloat(localStorage.getItem('bassBoost') || '0');
        const nextHpfCleaner = parseFloat(localStorage.getItem('hpfCleaner') || '0');
        const nextBassEq60 = parseFloat(localStorage.getItem('bassEq60') || '0');
        const nextBassEq100 = parseFloat(localStorage.getItem('bassEq100') || '0');
        const nextBassEq300 = parseFloat(localStorage.getItem('bassEq300') || '0');
        const nextTrueBass1Hz = parseFloat(localStorage.getItem('trueBass1Hz') || '55');
        const nextTrueBass1Strength = parseFloat(localStorage.getItem('trueBass1Strength') || '0');
        const nextTrueBass2Hz = parseFloat(localStorage.getItem('trueBass2Hz') || '95');
        const nextTrueBass2Strength = parseFloat(localStorage.getItem('trueBass2Strength') || '0');
        setAdvancedBassEnabled(enabled);
        player.setBassBoost(enabled ? nextBassBoost : 0);
        player.setHpfCleaner(enabled ? nextHpfCleaner : 0);
        player.setBassEq60(enabled ? nextBassEq60 : 0);
        player.setBassEq100(enabled ? nextBassEq100 : 0);
        player.setBassEq300(enabled ? nextBassEq300 : 0);
        player.setTrueBassBand1(nextTrueBass1Hz, enabled ? nextTrueBass1Strength : 0);
        player.setTrueBassBand2(nextTrueBass2Hz, enabled ? nextTrueBass2Strength : 0);
      }
      if (e.key === 'advancedBassPlacement' && e.newValue) {
        const value = e.newValue === 'pre-texture' ? 'pre-texture' : 'post-texture';
        setAdvancedBassPlacement(value);
        player.setAdvancedBassPlacement(value);
      }
      if (e.key === 'bassBoost' && e.newValue !== null) {
        const value = parseFloat(e.newValue);
        setBassBoost(value);
        player.setBassBoost(isAdvancedBassActive ? value : 0);
      }
      if (e.key === 'hpfCleaner' && e.newValue !== null) {
        const value = parseFloat(e.newValue);
        setHpfCleaner(value);
        player.setHpfCleaner(isAdvancedBassActive ? value : 0);
      }
      if (e.key === 'bassEq60' && e.newValue !== null) {
        const value = parseFloat(e.newValue);
        setBassEq60(value);
        player.setBassEq60(isAdvancedBassActive ? value : 0);
      }
      if (e.key === 'bassEq100' && e.newValue !== null) {
        const value = parseFloat(e.newValue);
        setBassEq100(value);
        player.setBassEq100(isAdvancedBassActive ? value : 0);
      }
      if (e.key === 'bassEq300' && e.newValue !== null) {
        const value = parseFloat(e.newValue);
        setBassEq300(value);
        player.setBassEq300(isAdvancedBassActive ? value : 0);
      }
      if (e.key === 'trueBass1Hz' && e.newValue !== null) {
        const value = parseFloat(e.newValue);
        const strength = parseFloat(localStorage.getItem('trueBass1Strength') || '0');
        setTrueBass1Hz(value);
        player.setTrueBassBand1(value, isAdvancedBassActive ? strength : 0);
      }
      if (e.key === 'trueBass1Strength' && e.newValue !== null) {
        const value = parseFloat(e.newValue);
        const frequency = parseFloat(localStorage.getItem('trueBass1Hz') || '55');
        setTrueBass1Strength(value);
        player.setTrueBassBand1(frequency, isAdvancedBassActive ? value : 0);
      }
      if (e.key === 'trueBass2Hz' && e.newValue !== null) {
        const value = parseFloat(e.newValue);
        const strength = parseFloat(localStorage.getItem('trueBass2Strength') || '0');
        setTrueBass2Hz(value);
        player.setTrueBassBand2(value, isAdvancedBassActive ? strength : 0);
      }
      if (e.key === 'trueBass2Strength' && e.newValue !== null) {
        const value = parseFloat(e.newValue);
        const frequency = parseFloat(localStorage.getItem('trueBass2Hz') || '95');
        setTrueBass2Strength(value);
        player.setTrueBassBand2(frequency, isAdvancedBassActive ? value : 0);
      }
      if (e.key === 'stereoEnhancement' && e.newValue !== null) {
        const value = parseFloat(e.newValue);
        setStereoEnhancement(value);
        player.setStereoEnhancement(isAdvancedStereoActive ? value : 0);
      }
      if (e.key === 'advancedStereoEnabled' && e.newValue !== null) {
        const enabled = e.newValue !== 'false';
        const nextStereoEnhancement = parseFloat(localStorage.getItem('stereoEnhancement') || '0');
        const nextStereoImage = parseFloat(localStorage.getItem('stereoImage') || '0');
        const nextStereoPhase = parseFloat(localStorage.getItem('stereoPhase') || '0');
        const nextStereoDelay = parseFloat(localStorage.getItem('stereoDelay') || '0');
        const nextStereoAmbience = parseFloat(localStorage.getItem('stereoAmbience') || '0');
        const nextFakeStereo = localStorage.getItem('fakeStereo') === 'true';
        const nextCenterBassFreq = parseFloat(localStorage.getItem('centerBassFreq') || '0');
        setAdvancedStereoEnabled(enabled);
        player.setStereoEnhancement(enabled ? nextStereoEnhancement : 0);
        player.setStereoImage(enabled ? nextStereoImage : 0);
        player.setStereoPhase(enabled ? nextStereoPhase : 0);
        player.setStereoDelay(enabled ? nextStereoDelay : 0);
        player.setStereoAmbience(enabled ? nextStereoAmbience : 0);
        player.setFakeStereo(enabled ? nextFakeStereo : false);
        player.setCenterBassFreq(enabled ? nextCenterBassFreq : 0);
      }
      if (e.key === 'stereoImage' && e.newValue !== null) {
        const value = parseFloat(e.newValue);
        setStereoImage(value);
        player.setStereoImage(isAdvancedStereoActive ? value : 0);
      }
      if (e.key === 'stereoPhase' && e.newValue !== null) {
        const value = parseFloat(e.newValue);
        setStereoPhase(value);
        player.setStereoPhase(isAdvancedStereoActive ? value : 0);
      }
      if (e.key === 'stereoDelay' && e.newValue !== null) {
        const value = parseFloat(e.newValue);
        setStereoDelay(value);
        player.setStereoDelay(isAdvancedStereoActive ? value : 0);
      }
      if (e.key === 'stereoAmbience' && e.newValue !== null) {
        const value = parseFloat(e.newValue);
        setStereoAmbience(value);
        player.setStereoAmbience(isAdvancedStereoActive ? value : 0);
      }
      if (e.key === 'fakeStereo' && e.newValue !== null) {
        const enabled = e.newValue === 'true';
        setFakeStereo(enabled);
        player.setFakeStereo(isAdvancedStereoActive ? enabled : false);
      }
      if (e.key === 'centerBassFreq' && e.newValue !== null) {
        const value = parseFloat(e.newValue);
        setCenterBassFreq(value);
        player.setCenterBassFreq(isAdvancedStereoActive ? value : 0);
      }
      if (e.key === 'masterLimiterEnabled' && e.newValue !== null) {
        setMasterLimiterEnabled(e.newValue !== 'false');
      }
      if (e.key === 'digitalToReelEnabled' && e.newValue !== null) {
        setDigitalToReelEnabled(e.newValue !== 'false');
      }
      if (e.key === 'masterSourceGain' && e.newValue !== null) {
        const val = parseFloat(e.newValue);
        setMasterSourceGain(val);
        player.updateSourceGain(val);
      }
      if (e.key === 'oaNatureEnabled' && e.newValue !== null) {
        setOaNatureEnabled(e.newValue === 'true');
        const depth = parseFloat(localStorage.getItem('oaNatureMusicDepth') || '0');
        player.setOaNatureMusicDepth(e.newValue === 'true' ? depth : 0);
      }
      if (e.key === 'oaNatureMusicDepth' && e.newValue !== null) {
        const val = parseFloat(e.newValue);
        setOaNatureMusicDepth(val);
        player.setOaNatureMusicDepth(val);
      }
      if (e.key === 'oaNatureMasterVolume' && e.newValue !== null) setOaNatureMasterVolume(parseFloat(e.newValue));
      if (e.key === 'oaNatureRainVolume' && e.newValue !== null) setOaNatureRainVolume(parseFloat(e.newValue));
      if (e.key === 'oaNatureWindVolume' && e.newValue !== null) setOaNatureWindVolume(parseFloat(e.newValue));
      if (e.key === 'oaNatureRainTone' && e.newValue !== null) setOaNatureRainTone(parseFloat(e.newValue));
      if (e.key === 'oaNatureWindIntensity' && e.newValue !== null) setOaNatureWindIntensity(parseFloat(e.newValue));
      if (e.key === 'oaNatureWindowClosed' && e.newValue !== null) setOaNatureWindowClosed(e.newValue === 'true');
      if (e.key === 'oaNatureStereoWidth' && e.newValue !== null) setOaNatureStereoWidth(parseFloat(e.newValue));
      if (e.key === 'oaNatureAeroPhaseDepth' && e.newValue !== null) setOaNatureAeroPhaseDepth(parseFloat(e.newValue));
      if (e.key === 'oaNatureAeroPhaseRate' && e.newValue !== null) setOaNatureAeroPhaseRate(parseFloat(e.newValue));
      if (e.key === 'oaNatureAeroPhaseWaveform' && e.newValue) setOaNatureAeroPhaseWaveform(e.newValue);
      if (e.key === 'oaNatureRainLoopMode' && e.newValue) setOaNatureRainLoopMode(e.newValue === 'loop2' ? 'loop2' : 'loop1');
      if (e.key === 'oaNatureDropDensities' && e.newValue) {
        try { setOaNatureDropDensities(JSON.parse(e.newValue)); } catch (_) { }
      }
      if (e.key === 'oaNatureThunderVolume' && e.newValue !== null) setOaNatureThunderVolume(parseFloat(e.newValue));
      if (e.key === 'oaNatureThunderDensity' && e.newValue !== null) setOaNatureThunderDensity(parseFloat(e.newValue));
      if (e.key === 'dtrDrive' && e.newValue !== null) setDtrDrive(parseFloat(e.newValue));
      if (e.key === 'dtrTapeHiss' && e.newValue !== null) setDtrTapeHiss(parseFloat(e.newValue));
      if (e.key === 'dtrWowFreq' && e.newValue !== null) setDtrWowFreq(parseFloat(e.newValue));
      if (e.key === 'dtrWowDepth' && e.newValue !== null) setDtrWowDepth(parseFloat(e.newValue));
      if (e.key === 'dtrFlutterFreq' && e.newValue !== null) setDtrFlutterFreq(parseFloat(e.newValue));
      if (e.key === 'dtrFlutterDepth' && e.newValue !== null) setDtrFlutterDepth(parseFloat(e.newValue));
      if (e.key === 'dtrTapeSpeed' && e.newValue !== null) setDtrTapeSpeed(e.newValue);
      if (e.key === 'dtrTapeWidth' && e.newValue !== null) setDtrTapeWidth(e.newValue);
      if (e.key === 'dtrAeroPhaseDepth' && e.newValue !== null) setDtrAeroPhaseDepth(parseFloat(e.newValue));
      if (e.key === 'dtrAeroPhaseRate' && e.newValue !== null) setDtrAeroPhaseRate(parseFloat(e.newValue));
      if (e.key === 'dtrAeroPhaseWaveform' && e.newValue !== null) setDtrAeroPhaseWaveform(e.newValue);
      if (e.key === 'masterLimiterThreshold' && e.newValue !== null) {
        setMasterLimiterThreshold(parseFloat(e.newValue));
      }
      if (e.key === 'masterLimiterRatio' && e.newValue !== null) {
        setMasterLimiterRatio(parseFloat(e.newValue));
      }
      if (e.key === 'masterLimiterAttack' && e.newValue !== null) {
        setMasterLimiterAttack(parseFloat(e.newValue));
      }
      if (e.key === 'masterMaximizer' && e.newValue !== null) {
        setMasterMaximizer(e.newValue === 'true');
      }
      if (e.key === 'agcEnabled' && e.newValue !== null) {
        const enabled = e.newValue === 'true';
        setAgcEnabled(enabled);
        player.toggleAGC(enabled);
      }
      if (e.key === 'reverbEnabled' && e.newValue !== null) {
        const enabled = e.newValue === 'true';
        setReverbEnabled(enabled);
        player.toggleReverb(enabled);
      }
      if (e.key === 'reverbMix' && e.newValue !== null) {
        player.setReverbMix(parseFloat(e.newValue));
      }
      if (e.key === 'reverbSize' && e.newValue !== null) {
        player.setReverbSize(parseFloat(e.newValue));
      }
      if (e.key === 'reverbDecay' && e.newValue !== null) {
        player.setReverbDecay(parseFloat(e.newValue));
      }
      if (e.key === 'reverbDamping' && e.newValue !== null) {
        player.setReverbDamping(parseFloat(e.newValue));
      }
      if (e.key === 'reverbWide' && e.newValue !== null) {
        player.setReverbWide(parseFloat(e.newValue));
      }
      if (e.key === 'agcPreEq' && e.newValue !== null) {
        player.setAgcPreEq(e.newValue !== 'false');
      }
      // ====== DSP Windows state sync ======
      if (e.key === 'dspTab' && e.newValue) {
        setDspTab(e.newValue as any);
      }
      if (e.key === 'textureEffect' && e.newValue) {
        setTextureEffect(e.newValue as any);
      }
      if (e.key === 'textureMix' && e.newValue !== null) {
        setTextureMix(parseFloat(e.newValue));
      }
      if (e.key === 'vinylNoiseVol' && e.newValue !== null) {
        setVinylNoiseVol(parseFloat(e.newValue));
      }
      if (e.key === 'vinylClicksVol' && e.newValue !== null) {
        setVinylClicksVol(parseFloat(e.newValue));
      }
      if (e.key === 'vinylCrackleVol' && e.newValue !== null) {
        setVinylCrackleVol(parseFloat(e.newValue));
      }
      if (e.key === 'vinylModulationEnabled' && e.newValue !== null) {
        setVinylModulationEnabled(e.newValue === 'true');
      }
      if (e.key === 'vinylWowRate' && e.newValue !== null) {
        setVinylWowRate(parseFloat(e.newValue));
      }
      if (e.key === 'vinylWowDepth' && e.newValue !== null) {
        setVinylWowDepth(parseFloat(e.newValue));
      }
      if (e.key === 'vinylFlutterRate' && e.newValue !== null) {
        setVinylFlutterRate(parseFloat(e.newValue));
      }
      if (e.key === 'vinylFlutterDepth' && e.newValue !== null) {
        setVinylFlutterDepth(parseFloat(e.newValue));
      }
      if (e.key === 'vinylCartridge' && e.newValue) {
        setVinylCartridge(e.newValue);
      }
      if (e.key === 'vinylCrackleType' && e.newValue) {
        setVinylCrackleType(e.newValue);
      }
      if (e.key === 'vinylPreamp' && e.newValue) {
        setVinylPreamp(e.newValue);
      }
      if (e.key === 'cassetteType' && e.newValue) {
        setCassetteType(e.newValue);
      }
      if (e.key === 'cassetteHead' && e.newValue) {
        setCassetteHead(e.newValue);
      }
      if (e.key === 'balance' && e.newValue !== null) {
        setBalance(parseFloat(e.newValue));
      }
      if (e.key === 'showHighsExciter' && e.newValue !== null) {
        setShowHighsExciter(e.newValue === 'true');
      }
      if (e.key === 'showReverb' && e.newValue !== null) {
        setShowReverb(e.newValue === 'true');
      }
      if (e.key === 'showAgc' && e.newValue !== null) {
        setShowAgc(e.newValue === 'true');
      }
      if (e.key === 'showEqualizer' && e.newValue !== null) {
        setShowEqualizer(e.newValue === 'true');
      }
      if (e.key === 'showExternalPlaylist' && e.newValue !== null) {
        setShowExternalPlaylist(e.newValue === 'true');
      }
      if (e.key === 'showDigitalToReel' && e.newValue !== null) {
        setShowDigitalToReel(e.newValue === 'true');
      }
      if (e.key === 'showLimiterWindow' && e.newValue !== null) {
        setShowLimiterWindow(e.newValue === 'true');
      }
      if (e.key === 'showAdvancedBassWindow' && e.newValue !== null) {
        setShowAdvancedBassWindow(e.newValue === 'true');
      }
      if (e.key === 'showAdvancedStereoWindow' && e.newValue !== null) {
        setShowAdvancedStereoWindow(e.newValue === 'true');
      }
      if (e.key === 'showNaturalDynamics' && e.newValue !== null) {
        setShowNaturalDynamics(e.newValue === 'true');
      }
      if (e.key === 'selectedDspPresetId' && e.newValue !== null) {
        setSelectedDspPresetId(e.newValue);
      }
      if (e.key === 'isShuffle' && e.newValue !== null) {
        setIsShuffle(e.newValue === 'true');
      }
      if (e.key === 'repeatMode' && e.newValue) {
        setRepeatMode(e.newValue as 'none' | 'all' | 'one');
      }
      if (e.key === 'userDspPresets' && e.newValue) {
        try {
          const next = JSON.parse(e.newValue);
          if (Array.isArray(next)) setUserDspPresets(next);
        } catch (_) { }
      }
      if (['agcThreshold', 'agcKnee', 'agcRatio', 'agcAttack', 'agcRelease'].includes(e.key || '')) {
        const threshold = parseFloat(localStorage.getItem('agcThreshold') || '-12.0');
        const knee = parseFloat(localStorage.getItem('agcKnee') || '40.0');
        const ratio = parseFloat(localStorage.getItem('agcRatio') || '4.0');
        const attack = parseFloat(localStorage.getItem('agcAttack') || '0.42');
        const release = parseFloat(localStorage.getItem('agcRelease') || '1.05');
        player.updateAgcParams(threshold, knee, ratio, attack, release);
      }
      if (e.key === 'playlistsData' && e.newValue) {
        try {
          const parsed = JSON.parse(e.newValue);
          if (Array.isArray(parsed) && JSON.stringify(parsed) !== JSON.stringify(playlistsRef.current)) {
            setPlaylists(parsed);
          }
        } catch (_) { }
      }
      if (e.key === 'activePlaylistId' && e.newValue) {
        setActivePlaylistId(e.newValue);
      }
    };
    window.addEventListener('storage', handleStorage);

    const cleanupEqClose = window.ipcRenderer.on('equalizer-closed', () => {
      setShowEqualizer(false);
    });
    const cleanupNaturalDynamicsClose = window.ipcRenderer.on('natural-dynamics-closed', () => {
      setShowNaturalDynamics(false);
    });
    const cleanupHighsExciterClose = window.ipcRenderer.on('highs-exciter-closed', () => {
      setShowHighsExciter(false);
    });
    const cleanupAdvancedBassClose = window.ipcRenderer.on('advanced-bass-closed', () => {
      setShowAdvancedBassWindow(false);
    });
    const cleanupAdvancedStereoClose = window.ipcRenderer.on('advanced-stereo-closed', () => {
      setShowAdvancedStereoWindow(false);
    });
    const cleanupLimiterClose = window.ipcRenderer.on('limiter-closed', () => {
      setShowLimiterWindow(false);
    });
    const cleanupAgcClose = window.ipcRenderer.on('agc-closed', () => {
      setShowAgc(false);
    });
    const cleanupReverbClose = window.ipcRenderer.on('reverb-closed', () => {
      setShowReverb(false);
    });
    const cleanupDigitalToReelClose = window.ipcRenderer.on('digital-to-reel-closed', () => {
      setShowDigitalToReel(false);
    });
    const cleanupDspClose = window.ipcRenderer.on('dsp-closed', () => {
      setShowDsp(false);
    });
    const cleanupExtPlaylistClose = window.ipcRenderer.on('external-playlist-closed', () => {
      setShowExternalPlaylist(false);
      // Restore the previous state of normal playlist
      const prev = localStorage.getItem('externalPlaylistPrevState');
      if (prev !== null) {
        setShowPlaylist(prev === 'true');
        localStorage.removeItem('externalPlaylistPrevState');
      }
      localStorage.setItem('showExternalPlaylist', 'false');
    });
    const cleanupExtSave = window.ipcRenderer.on('external-trigger-save-playlist', () => {
      handleSavePlaylist();
    });
    const cleanupExtLoad = window.ipcRenderer.on('external-trigger-load-playlist', () => {
      handleLoadPlaylist();
    });
    const cleanupExtAddFiles = window.ipcRenderer.on('external-trigger-add-files', () => {
      handleAddFiles();
    });
    const cleanupExtAddFolder = window.ipcRenderer.on('external-trigger-add-folder', () => {
      handleAddFolder();
    });
    const cleanupExtAddUrl = window.ipcRenderer.on('external-trigger-add-url', () => {
      window.ipcRenderer.send('focus-main-window');
      setShowUrlModal(true);
    });
    const cleanupExtAddRadios = window.ipcRenderer.on('external-trigger-add-radios', () => {
      window.ipcRenderer.send('focus-main-window');
      setShowRadiosModal(true);
    });
    const cleanupExtAddJamendo = window.ipcRenderer.on('external-trigger-add-jamendo', () => {
      window.ipcRenderer.send('focus-main-window');
      setShowJamendoModal(true);
    });
    const cleanupExtRenamePlaylist = window.ipcRenderer.on('external-rename-playlist', (event, playlistId, newName) => {
      setPlaylists(prev => {
        const next = prev.map(p => p.id === playlistId ? { ...p, name: newName } : p);
        localStorage.setItem('playlistsData', JSON.stringify(next));
        return next;
      });
    });
    const cleanupExtDeletePlaylist = window.ipcRenderer.on('external-delete-playlist', (event, playlistId) => {
      confirmDeleteTab(playlistId);
    });
    const cleanupExtRenameTrack = window.ipcRenderer.on('external-rename-track', (event, trackId, newName) => {
      setPlaylists(prev => {
        const next = prev.map(p =>
          p.id === activePlaylistId
            ? { ...p, tracks: p.tracks.map(t => t.id === trackId ? { ...t, title: newName } : t) }
            : p
        );
        localStorage.setItem('playlistsData', JSON.stringify(next));
        return next;
      });
      setTracks(prev => prev.map(t => t.id === trackId ? { ...t, title: newName } : t));
    });
    const cleanupExtRenameTrackArtist = window.ipcRenderer.on('external-rename-track-artist', (event, trackId, newArtist) => {
      setPlaylists(prev => {
        const next = prev.map(p =>
          p.id === activePlaylistId
            ? { ...p, tracks: p.tracks.map(t => t.id === trackId ? { ...t, artist: newArtist } : t) }
            : p
        );
        localStorage.setItem('playlistsData', JSON.stringify(next));
        return next;
      });
      setTracks(prev => prev.map(t => t.id === trackId ? { ...t, artist: newArtist } : t));
    });
    const cleanupExtAddPlaylist = window.ipcRenderer.on('external-add-playlist', () => {
      const saved = localStorage.getItem('playlistsData');
      if (saved) {
        try {
          const parsed = JSON.parse(saved);
          if (Array.isArray(parsed)) {
            setPlaylists(parsed);
            // Sync activePlaylistId so App.tsx doesn't overwrite with stale value
            const id = localStorage.getItem('activePlaylistId') || parsed[parsed.length - 1].id;
            setActivePlaylistId(id);
            // Clear tracks so effect 1466 doesn't copy old tracks into the new playlist
            setTracks([]);
          }
        } catch { }
      }
    });
    const cleanupExtDeleteTrack = window.ipcRenderer.on('external-delete-track', (event, trackId) => {
      handleRemoveTrack(trackId);
    });

    return () => {
      window.removeEventListener('storage', handleStorage);
      cleanupEqClose();
      cleanupNaturalDynamicsClose();
      cleanupHighsExciterClose();
      cleanupAdvancedBassClose();
      cleanupAdvancedStereoClose();
      cleanupLimiterClose();
      cleanupAgcClose();
      cleanupReverbClose();
      cleanupDigitalToReelClose();
      cleanupDspClose();
      cleanupExtPlaylistClose();
      cleanupExtSave();
      cleanupExtLoad();
      cleanupExtAddFiles();
      cleanupExtAddFolder();
      cleanupExtAddUrl();
      cleanupExtAddRadios();
      cleanupExtAddJamendo();
      cleanupExtRenamePlaylist();
      cleanupExtDeletePlaylist();
      cleanupExtRenameTrack();
      cleanupExtRenameTrackArtist();
      cleanupExtAddPlaylist();
      cleanupExtDeleteTrack();
    };
  }, [eqGains]);

  const renameActivePlaylist = (newName: string) => {
    setPlaylists(prev => prev.map(p =>
      p.id === activePlaylistId ? { ...p, name: newName } : p
    ))
  }

  const handleConfirmImport = (clearCurrent: boolean) => {
    if (clearCurrent) {
      setTracks([])
      setCurrentTrack({ id: '0', title: 'No track', artist: '', duration: '--:--', url: '' })
      setTimeout(() => {
        addTracksFromPaths(pendingPlaylistPaths)
        if (pendingPlaylistName) {
          renameActivePlaylist(pendingPlaylistName)
        }
      }, 0)
    } else {
      addTracksFromPaths(pendingPlaylistPaths)
    }
    setShowImportWarning(false)
    setPendingPlaylistPaths([])
    setPendingPlaylistName(null)
  }

  const handleMouseEnter = (e: React.MouseEvent, track: Track) => {
    const x = e.clientX
    const y = e.clientY
    if (hoverTimerRef.current) clearTimeout(hoverTimerRef.current)
    hoverTimerRef.current = setTimeout(async () => {
      if (track.url.startsWith('media:')) {
        const filePath = track.url.replace('media:', '')
        const info = await window.electronAPI.getFileInfo(filePath, false)
        if (info) {
          const tooltipWidth = 280
          const tooltipHeight = 280
          const padding = 15

          let posX = x + padding
          let posY = y + padding

          if (posX + tooltipWidth > window.innerWidth) {
            posX = x - tooltipWidth - padding
          }
          if (posY + tooltipHeight > window.innerHeight) {
            posY = y - tooltipHeight - padding
          }

          // Final safety bounds
          posX = Math.max(10, Math.min(posX, window.innerWidth - tooltipWidth - 10))
          posY = Math.max(10, Math.min(posY, window.innerHeight - tooltipHeight - 10))

          setTooltip({ x: posX, y: posY, track, info })
        }
      }
    }, 1500)
  }

  const handleMouseLeave = () => {
    if (hoverTimerRef.current) clearTimeout(hoverTimerRef.current)
    setTooltip(null)
  }

  const handleMouseMove = (e: React.MouseEvent, track: Track) => {
    if (tooltip) setTooltip(null)
    if (hoverTimerRef.current) clearTimeout(hoverTimerRef.current)
    handleMouseEnter(e, track)
  }

  // Master Peak LED Monitoring (En la ventana principal/reproductor)
  const isPlayingRef = useRef(isPlaying);
  isPlayingRef.current = isPlaying;
  useEffect(() => {
    let animationFrameId: number;
    let peakDecay = -100;
    let sourcePeakDecay = -100;
    let lastSentState: 'off' | 'green' | 'orange' | 'red' = (localStorage.getItem('peakLedState') as any) || 'off';

    const updateLED = () => {
      if (!isPlayingRef.current) {
        peakDecay = -100;
        sourcePeakDecay = -100;
        localStorage.setItem('sourceGainPeak', String(sourcePeakDecay));
        if (typeof setSourceGainPeak === 'function') {
          setSourceGainPeak(sourcePeakDecay);
        }
        if (lastSentState !== 'off') {
          lastSentState = 'off';
          localStorage.setItem('peakLedState', 'off');
          window.ipcRenderer.send('audio-peak-state', 'off');
        }
        animationFrameId = requestAnimationFrame(updateLED);
        return;
      }
      const currentPeak = player.getPreLimiterPeakLevel();
      const currentSourcePeak = player.getSourcePeakLevel ? player.getSourcePeakLevel() : -100;

      if (currentPeak > peakDecay) {
        peakDecay = currentPeak; // Instant Attack
      } else {
        // Analog-style Release
        peakDecay = peakDecay * 0.85 + (-100 * 0.15);
      }

      if (currentSourcePeak > sourcePeakDecay) {
        sourcePeakDecay = currentSourcePeak;
      } else {
        sourcePeakDecay = sourcePeakDecay * 0.85 + (-100 * 0.15);
      }

      let newState: 'off' | 'green' | 'orange' | 'red' = 'off';
      if (peakDecay >= -0.1) {
        newState = 'red';
      } else if (peakDecay >= -6) {
        newState = 'orange';
      } else if (peakDecay >= -60) {
        newState = 'green';
      }

      // 1. Mantenemos el pico numérico si lo usás para otra cosa (si te tira error acá, podés comentarlo)
      if (typeof setSourceGainPeak === 'function') {
        setSourceGainPeak(sourcePeakDecay);
      }

      // Guardamos el valor numérico para que DspWindows pueda mostrar el mini VU meter
      localStorage.setItem('sourceGainPeak', String(sourcePeakDecay));

      // 2. Guardamos en localStorage para que otras ventanas (LimiterWindow) lo lean
      if (newState !== lastSentState) {
        localStorage.setItem('peakLedState', newState);
        window.ipcRenderer.send('audio-peak-state', newState);
        lastSentState = newState;
      }

      animationFrameId = requestAnimationFrame(updateLED);
    };

    updateLED();
    return () => cancelAnimationFrame(animationFrameId);
  }, []); // Corriendo libre sin depender de pestañas

  // Natural Dynamics activity bridge for the standalone window
  useEffect(() => {
    let animationFrameId: number;

    const updateNaturalDynamicsActivity = () => {
      const levels = player.getNaturalDynamicsActivityLevels();
      localStorage.setItem('naturalDynamicsActivity', JSON.stringify(levels));
      animationFrameId = requestAnimationFrame(updateNaturalDynamicsActivity);
    };

    if (showNaturalDynamics || (showDsp && dspTab === 'master')) {
      updateNaturalDynamicsActivity();
    }

    return () => cancelAnimationFrame(animationFrameId);
  }, [showNaturalDynamics, showDsp, dspTab]);

  // VU Meter Monitoring (post-volume, stereo)
  useEffect(() => {
    let animationFrameId: number;
    let decayL = -100;
    let decayR = -100;

    const updateVu = () => {
      const raw = player.getPostVolumePeakLevels();

      if (raw.left > decayL) decayL = raw.left;
      else decayL = decayL * 0.85 + (-100 * 0.15);

      if (raw.right > decayR) decayR = raw.right;
      else decayR = decayR * 0.85 + (-100 * 0.15);

      setVuLevels({ left: decayL, right: decayR });
      animationFrameId = requestAnimationFrame(updateVu);
    };

    const isHorizontal = playlistPos === 'left' || playlistPos === 'right' || isMini;
    if (isHorizontal) {
      updateVu();
    }

    return () => cancelAnimationFrame(animationFrameId);
  }, [playlistPos, isMini]);

  useEffect(() => {
    if (!showAdvancedStereoWindow) return;

    let animationFrameId: number;
    let frame = 0;

    const updateAdvancedStereoMeter = () => {
      frame += 1;

      if (frame % 2 === 0) {
        const data = player.getStereoVisualizationData();
        if (data) {
          window.ipcRenderer.send('advanced-stereo-meter-frame', data);
        }
      }

      animationFrameId = requestAnimationFrame(updateAdvancedStereoMeter);
    };

    updateAdvancedStereoMeter();

    return () => {
      cancelAnimationFrame(animationFrameId);
    };
  }, [showAdvancedStereoWindow]);

  // Avance del brazo de los vinilos. Una radio online no tiene final: siempre al inicio.
  const vinylArmProgress = !/live/i.test(currentTrack.duration || '') && Number.isFinite(duration) && duration > 0 && Number.isFinite(progress)
    ? Math.min(1, Math.max(0, progress))
    : 0;
  // Pista y cápsula en curso para la etiqueta y el brazo del vinilo del visor 3D (ref: el envío de
  // audio no debe reiniciarse en cada cambio de pista)
  const visualizerTrackRef = useRef({ title: '', artist: '', cartridge: '', vinylActive: false, progress: 0 });
  visualizerTrackRef.current = {
    title: currentTrack.title,
    artist: currentTrack.artist,
    cartridge: vinylCartridge,
    vinylActive: textureEffect === 'vinyl',
    progress: vinylArmProgress,
  };

  // Portada para el cuadro del visor 3D. Va aparte del audio porque puede pesar
  // bastante: solo se envía al cambiar o cuando el visor la pide al abrirse.
  const [visualizerCoverRequest, setVisualizerCoverRequest] = useState(0);
  useEffect(() => {
    const onRequest = (e: StorageEvent) => {
      if (e.key === 'visualizerCoverRequest') setVisualizerCoverRequest((count) => count + 1);
    };
    window.addEventListener('storage', onRequest);
    return () => window.removeEventListener('storage', onRequest);
  }, []);
  const visualizerCover = currentTrack.cover || currentTrack.image || null;
  useEffect(() => {
    window.ipcRenderer?.send('visualizer-audio-data', { cover: visualizerCover });
  }, [visualizerCover, visualizerCoverRequest]);

  // 3D Visualizer real-time audio spectrum streaming
  useEffect(() => {
    let intervalId: number;
    let bc: BroadcastChannel | null = null;
    try {
      bc = new BroadcastChannel('oa-player-3d-visualizer');
    } catch { }

    let frame = 0;
    let eqLevels: number[] | undefined;
    const sendVisualizerAudio = () => {
      frame++;
      const analyser = player.getAnalyser();
      if (analyser && isPlaying) {
        const data = new Uint8Array(analyser.frequencyBinCount);
        analyser.getByteFrequencyData(data);
        const sampleRate = (Howler as any).ctx?.sampleRate || 44100;
        // Solo si el visor muestra las luces del ecualizador
        if (frame % 2 === 0) eqLevels = localStorage.getItem('visualizerDeckEqLeds') === 'true' ? player.getEqBandLevels() : undefined;

        if (bc) {
          bc.postMessage({ spectrum: data, sampleRate, eqLevels, isPlaying: true, track: visualizerTrackRef.current });
        }
        if (frame % 2 === 0) {
          window.ipcRenderer?.send('visualizer-audio-data', {
            spectrum: Array.from(data),
            sampleRate,
            eqLevels,
            isPlaying: true,
            track: visualizerTrackRef.current
          });
        }
      } else if (!isPlaying && frame % 15 === 0) {
        if (bc) {
          bc.postMessage({ spectrum: new Uint8Array(512), sampleRate: 44100, isPlaying: false, track: visualizerTrackRef.current });
        }
        window.ipcRenderer?.send('visualizer-audio-data', {
          spectrum: new Array(512).fill(0),
          sampleRate: 44100,
          isPlaying: false,
          track: visualizerTrackRef.current
        });
      }

      // Usamos un intervalo fijo en lugar de requestAnimationFrame porque la
      // ventana principal puede quedar en segundo plano cuando el visualizador
      // entra en pantalla completa. Los RAF de una ventana en segundo plano
      // pueden ralentizarse y detener el movimiento de las barras.
    };

    sendVisualizerAudio();
    intervalId = window.setInterval(sendVisualizerAudio, 16);

    return () => {
      window.clearInterval(intervalId);
      bc?.close();
    };
  }, [isPlaying]);

  // Clock auto-announcement (works even when clock window is closed)
  useEffect(() => {
    let lastAnnounced = -1;

    const tick = () => {
      const enabled = localStorage.getItem('clockAutoEnabled') === 'true';
      if (!enabled) { lastAnnounced = -1; return; }
      const interval = Number(localStorage.getItem('clockAutoInterval') || '60');
      if (isNaN(interval) || interval < 1) return;

      const now = new Date();
      const totalMin = now.getHours() * 60 + now.getMinutes();

      if (totalMin % interval === 0 && lastAnnounced !== totalMin) {
        lastAnnounced = totalMin;
        player.duckSourceGain();
        const voiceLang = localStorage.getItem('clockVoiceLang') || 'en';

        const playNext = (index: number) => {
          const urls = getClockPlaylist(now, voiceLang);
          if (index >= urls.length) return;
          const audio = new Audio(urls[index]);
          audio.onended = () => playNext(index + 1);
          audio.play().catch(() => { });
        };

        setTimeout(() => playNext(0), 600);
      }
    };

    const id = setInterval(tick, 1000);
    return () => clearInterval(id);
  }, []);

  type SelectCycleOption<T extends string> = {
    value: T;
    label: React.ReactNode;
  };

  const cycleSelectValue = <T extends string,>(
    options: SelectCycleOption<T>[],
    value: T,
    onChange: (value: T) => void,
    direction: -1 | 1
  ) => {
    if (options.length === 0) return;

    const currentIndex = options.findIndex(option => option.value === value);
    const safeIndex = currentIndex >= 0 ? currentIndex : 0;
    const nextIndex = (safeIndex + direction + options.length) % options.length;
    onChange(options[nextIndex].value);
  };

  const renderCyclingSelect = <T extends string,>(
    options: SelectCycleOption<T>[],
    value: T,
    onChange: (value: T) => void,
    label: string
  ) => (
    <div className="select-cycle-control">
      <select value={value} onChange={(e) => onChange(e.target.value as T)} className="settings-select">
        {options.map(option => (
          <option key={option.value} value={option.value}>{option.label}</option>
        ))}
      </select>
      <div className="select-cycle-buttons">
        <button
          type="button"
          className="select-cycle-btn"
          onClick={() => cycleSelectValue(options, value, onChange, -1)}
          title={`${label}: anterior`}
          aria-label={`${label}: anterior`}
        >
          <ChevronLeft size={13} />
        </button>
        <button
          type="button"
          className="select-cycle-btn"
          onClick={() => cycleSelectValue(options, value, onChange, 1)}
          title={`${label}: siguiente`}
          aria-label={`${label}: siguiente`}
        >
          <ChevronRight size={13} />
        </button>
      </div>
    </div>
  );


  if (isMini) {
    return (
      <div className={`mini-player glass ${miniState === 1 ? 'state-compact' : ''}`}>
        <div className="mini-header">
          <div className="mini-track-info">
            <div className="mini-title">{currentTrack.title}</div>
            <div className="mini-artist">{currentTrack.artist || 'Unknown Artist'}</div>
          </div>
          <div className="window-controls">
            <button onClick={cycleMiniState} className="control-btn" title="Cycle Layout">
              <Layers size={12} />
            </button>
            <button onClick={() => window.ipcRenderer.send('restore-main-window')} className="control-btn" title="Restore">
              <Square size={12} />
            </button>
            <button onClick={handleCloseApp} className="control-btn" title="Exit">
              <X size={12} />
            </button>
          </div>
        </div>

        <div className={`mini-volume-container ${miniState !== 0 ? 'mini-volume-no-controls' : ''}`}>
          <div className="mini-volume">
            <Volume2 size={12} color="var(--text-dim)" />
            <div style={{ position: 'relative', flex: 1, display: 'flex', alignItems: 'center' }}>
              <input
                type="range"
                min="0"
                max="1"
                step="0.01"
                value={volume}
                onChange={(e) => {
                  updateVolume(parseFloat(e.target.value))
                  setShowVolumeTooltip(true)
                  if (volTooltipTimeoutRef.current) clearTimeout(volTooltipTimeoutRef.current)
                  volTooltipTimeoutRef.current = setTimeout(() => setShowVolumeTooltip(false), 1000)
                }}
                className="volume-slider"
                style={{ margin: 0, flex: 1 }}
                onWheel={handleVolumeWheel}
                onPointerDown={() => setShowVolumeTooltip(true)}
                onPointerUp={() => setShowVolumeTooltip(false)}
              />
              {showVolumeTooltip && (
                <div className="volume-tooltip mini" style={{ left: `${volume * 100}%` }}>
                  {Math.round(volume * 100)}%
                </div>
              )}
            </div>
          </div>
        </div>

        {miniState === 0 && (
          <div className="mini-controls">
            <button onClick={handlePrev} className="mini-btn" title={t('prevTrackHint')}>
              <SkipBack size={16} fill="currentColor" />
            </button>
            <button onClick={stop} className="mini-btn" title={t('stopHint')}>
              <Square size={16} fill="currentColor" />
            </button>
            <button onClick={() => togglePlay()} className="mini-btn play" title={t('playPauseHint')}>
              {isPlaying ? (
                <Pause size={20} fill={isLightAccent ? "black" : "white"} color={isLightAccent ? "black" : "white"} />
              ) : (
                <Play size={20} fill={isLightAccent ? "black" : "white"} color={isLightAccent ? "black" : "white"} style={{ marginLeft: '2px' }} />
              )}
            </button>
            <button onClick={() => handleNext()} className="mini-btn" title={t('nextTrackHint')}>
              <SkipForward size={16} fill="currentColor" />
            </button>
          </div>
        )}

        {miniState === 2 && (
          <div className="mini-vu-meters-container">
            <VuMeter
              level={vuLevels.left}
              channel="left"
              height={10}
              width={260}
              styleName={vuMeterStyle}
              shapeName={vuMeterShape}
              isHorizontal={true}
              onClick={() => setVuMeterStyle(style => style === 'classic' ? 'cyber' : style === 'cyber' ? 'aurora' : 'classic')}
              onContextMenu={() => setVuMeterShape(shape => shape === 'block' ? 'circle' : shape === 'circle' ? 'big-circle' : 'block')}
            />
            <VuMeter
              level={vuLevels.right}
              channel="right"
              height={10}
              width={260}
              styleName={vuMeterStyle}
              shapeName={vuMeterShape}
              isHorizontal={true}
              onClick={() => setVuMeterStyle(style => style === 'classic' ? 'cyber' : style === 'cyber' ? 'aurora' : 'classic')}
              onContextMenu={() => setVuMeterShape(shape => shape === 'block' ? 'circle' : shape === 'circle' ? 'big-circle' : 'block')}
            />
          </div>
        )}

        <div className="mini-progress-container">
          <div className="mini-progress-fill" style={{ width: `${progress * 100}%` }} />
        </div>
      </div>
    )
  }


  return (
    <div
      className="player-container glass"
      style={{ '--bg-alpha': opacity >= 1 ? 1 : 0.9 } as any}
      onDragOver={(e) => e.preventDefault()}
      onDrop={handleDrop}
      onClick={() => { setContextMenu(null); setTabContextMenu(null); }}
    >
      <div
        className="title-bar"
        style={{ WebkitAppRegion: isMaximized ? 'no-drag' : 'drag' } as any}
      >

        <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
            <img src={logo} alt="L" style={{ width: '14px', height: '14px', objectFit: 'contain' }} />
            <span style={{ fontSize: '10px', fontWeight: 600, color: 'var(--text-dim)', letterSpacing: '0.02em' }}>OA Player</span>
          </div>
          <button
            onClick={() => setShowAbout(true)}
            className="about-trigger-btn"
            style={{ display: 'flex', alignItems: 'center', gap: '4px' }}
          >
            <Info size={10} />
            {t('about')}
          </button>
        </div>
        <div className="window-controls">
          <button onClick={() => window.ipcRenderer.send(useMiniApp ? 'window-minimize' : 'window-hide')} className="control-btn"><Minus size={12} /></button>
          {!isWindows && (
            <button onClick={() => window.ipcRenderer.send('window-maximize')} className="control-btn">
              {isMaximized ? (
                <div style={{ width: '10px', height: '10px', border: '1.5px solid currentColor', position: 'relative' }}>
                  <div style={{ position: 'absolute', top: '-2px', right: '-2px', width: '100%', height: '100%', border: '1.5px solid currentColor', borderBottom: 'none', borderLeft: 'none' }} />
                </div>
              ) : (
                <Square size={10} />
              )}
            </button>
          )}
          <button onClick={handleCloseApp} className="control-btn">
            <X size={12} />
          </button>
        </div>
      </div>
      <div className="main-content" style={{
        flexDirection: playlistPos === 'right' ? 'row' :
          playlistPos === 'left' ? 'row-reverse' :
            playlistPos === 'bottom' ? 'column' : 'column-reverse'
      }}>
        <div className="player-side" style={{
          flex: (playlistPos === 'top' || playlistPos === 'bottom') ? '0 0 auto' : '0 0 490px',
          width: (playlistPos === 'top' || playlistPos === 'bottom') ? undefined : '490px',
          maxWidth: (playlistPos === 'top' || playlistPos === 'bottom') ? undefined : '490px',
          justifyContent: (playlistPos === 'top' || playlistPos === 'bottom') ? 'flex-start' : 'center',
          paddingBottom: (playlistPos === 'bottom') ? '0' : '10px',
          minWidth: 0,
          overflow: 'hidden'
        }}>
          {/* {showVisualizer && <Visualizer isPlaying={isPlaying} mode={visType} accentColor={accentColor} isCentered={isVisCentered} onToggleCenter={() => setIsVisCentered(!isVisCentered)} />} */}
          <div className="album-section" style={{ flex: (playlistPos === 'top' || playlistPos === 'bottom') ? 'none' : '1' }}>
            {(playlistPos === 'left' || playlistPos === 'right') && (
              <div style={{ display: 'flex', alignItems: 'center', gap: '28px' }}>
                {showVuMeters ? (
                  <span onMouseDown={(e) => { if (e.button === 1) { e.preventDefault(); setShowVuMeters(prev => !prev) } }}>
                    <VuMeter
                      level={vuLevels.left}
                      channel="left"
                      height={240}
                      styleName={vuMeterStyle}
                      shapeName={vuMeterShape}
                      onClick={() => setVuMeterStyle(style => style === 'classic' ? 'cyber' : style === 'cyber' ? 'aurora' : 'classic')}
                      onContextMenu={() => setVuMeterShape(shape => shape === 'block' ? 'circle' : shape === 'circle' ? 'big-circle' : 'block')}
                    />
                  </span>
                ) : (
                  <div style={{ position: 'relative', width: 17, height: 240, cursor: `url("data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' width='32' height='32' viewBox='0 0 32 32'%3E%3Ccircle cx='16' cy='16' r='12' fill='none' stroke='%23fff' stroke-width='2' opacity='0.7'/%3E%3Ctext x='16' y='20' text-anchor='middle' fill='%23fff' font-size='13' font-family='sans-serif' font-weight='bold' opacity='0.7'%3EVU%3C/text%3E%3C/svg%3E") 16 16, pointer` }} onMouseDown={(e) => { if (e.button === 1) { e.preventDefault(); setShowVuMeters(prev => !prev) } }}>
                    <div style={{ width: '100%', height: '100%' }} title={t('vuMeterMiddleClickHint')} />
                  </div>
                )}
                <motion.div
                  key={currentTrack.id}
                  initial={{ scale: 0.95, opacity: 0 }}
                  animate={{ scale: 1, opacity: 1 }}
                  className={`album-art-container ${visualMode}`}
                  title={t('albumArtClickHint')}
                  onClick={() => {
                    const modes: ('normal' | 'vinyl' | 'cassette')[] = ['normal', 'vinyl', 'cassette']
                    const next = modes[(modes.indexOf(visualMode) + 1) % modes.length]
                    setVisualMode(next)
                  }}
                >
                  {visualMode === 'normal' && (
                    <div className="album-art normal">
                      <div style={{
                        position: 'absolute',
                        inset: 0,
                        backgroundImage: `url('${currentTrack.cover || `https://images.unsplash.com/photo-1614613535308-eb5fbd3d2c17?q=80&w=1000&id=${currentTrack.id}`}')`,
                        backgroundSize: 'cover',
                        backgroundPosition: 'center',
                        opacity: currentTrack.cover ? 1 : 0.3,
                        mixBlendMode: currentTrack.cover ? 'normal' : 'overlay'
                      }} />
                      {!currentTrack.cover && (
                        <motion.div animate={isPlaying ? { rotate: 360 } : {}} transition={{ repeat: Infinity, duration: 20, ease: "linear" }} style={{ zIndex: 10, width: '50px', height: '50px', borderRadius: '50%', border: '2px solid rgba(255,255,255,0.1)', display: 'flex', alignItems: 'center', justifyContent: 'center', background: 'rgba(0,0,0,0.2)', backdropFilter: 'blur(5px)' }}>
                          <div style={{ width: '8px', height: '8px', background: '#f97316', borderRadius: '50%' }} />
                        </motion.div>
                      )}
                    </div>
                  )}

                  {visualMode === 'vinyl' && (
                    <VinylDisk
                      vinylControls={vinylControls}
                      design={vinylDesign}
                      onCycleDesign={cycleVinylDesign}
                      arm={(
                        <VinylArmTop
                          visible={showVinylArm}
                          onToggle={() => setShowVinylArm(v => !v)}
                          label={t('showVinylArm')}
                          cartridge={vinylCartridge}
                          vinylActive={textureEffect === 'vinyl'}
                          isPlaying={isPlaying}
                          progress={vinylArmProgress}
                        />
                      )}
                    />
                  )}

                  {visualMode === 'cassette' && (
                    <CassetteTape
                      isPlaying={isPlaying}
                      cassetteControls={cassetteControls}
                      design={cassetteDesign}
                      onCycleDesign={cycleCassetteDesign}
                      progress={progress}
                    />
                  )}
                </motion.div>
                {showVuMeters ? (
                  <span onMouseDown={(e) => { if (e.button === 1) { e.preventDefault(); setShowVuMeters(prev => !prev) } }}>
                    <VuMeter
                      level={vuLevels.right}
                      channel="right"
                      height={240}
                      styleName={vuMeterStyle}
                      shapeName={vuMeterShape}
                      onClick={() => setVuMeterStyle(style => style === 'classic' ? 'cyber' : style === 'cyber' ? 'aurora' : 'classic')}
                      onContextMenu={() => setVuMeterShape(shape => shape === 'block' ? 'circle' : shape === 'circle' ? 'big-circle' : 'block')}
                    />
                  </span>
                ) : (
                  <div style={{ position: 'relative', width: 17, height: 240, cursor: `url("data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' width='32' height='32' viewBox='0 0 32 32'%3E%3Ccircle cx='16' cy='16' r='12' fill='none' stroke='%23fff' stroke-width='2' opacity='0.7'/%3E%3Ctext x='16' y='20' text-anchor='middle' fill='%23fff' font-size='13' font-family='sans-serif' font-weight='bold' opacity='0.7'%3EVU%3C/text%3E%3C/svg%3E") 16 16, pointer` }} onMouseDown={(e) => { if (e.button === 1) { e.preventDefault(); setShowVuMeters(prev => !prev) } }}>
                    <div style={{ width: '100%', height: '100%' }} title={t('vuMeterMiddleClickHint')} />
                  </div>
                )}
              </div>
            )}

            <div className="track-info">
              <motion.h1 key={currentTrack.title} initial={{ y: 10, opacity: 0 }} animate={{ y: 0, opacity: 1 }} className="track-title">{currentTrack.title.length > 47 ? currentTrack.title.slice(0, 47) + '..' : currentTrack.title}</motion.h1>
              {currentTrack.artist && (
                <motion.p key={currentTrack.artist} initial={{ y: 5, opacity: 0 }} animate={{ y: 0, opacity: 1 }} transition={{ delay: 0.1 }} className="track-artist">{currentTrack.artist.length > 60 ? currentTrack.artist.slice(0, 60) + '..' : currentTrack.artist}</motion.p>
              )}
            </div>

            {progressStyle === 'waveform' ? (
              <WaveformProgress
                trackKey={`${currentTrack.id}-${currentTrack.url}-${duration}`}
                progress={progress}
                duration={duration}
                currentTime={progress * duration}
                displayDuration={currentTrack.duration}
                accentColor={activeSkin.accentColor}
                restColor={isLight ? 'rgba(0,0,0,0.1)' : 'rgba(255,255,255,0.1)'}
                onSeek={seek}
              />
            ) : progressStyle === 'bar' ? (
              <div className="progress-container">
                <div
                  className="progress-bar-bg"
                  onClick={(e) => {
                    const rect = e.currentTarget.getBoundingClientRect();
                    seek(Math.max(0, Math.min(1, (e.clientX - rect.left) / rect.width)));
                  }}
                  onContextMenu={(e) => {
                    e.preventDefault();
                    seek(0);
                  }}
                >
                  <motion.div className="progress-bar-fill" animate={{ width: `${progress * 100}%` }} />
                </div>
                <div className="time-info">
                  <span>{formatTime(progress * duration)}</span>
                  <span>{duration > 0 ? formatTime(duration) : currentTrack.duration}</span>
                </div>
              </div>
            ) : (
              <div className="progress-container">
                <div style={{ position: 'relative', width: '100%', display: 'flex', alignItems: 'center' }}>
                  <input
                    type="range"
                    className="progress-slider"
                    min="0"
                    max="1"
                    step="0.001"
                    value={progress}
                    onChange={(e) => {
                      seek(parseFloat(e.target.value))
                    }}
                    onPointerDown={() => setShowProgressTooltip(true)}
                    onPointerUp={() => setShowProgressTooltip(false)}
                    onMouseEnter={() => setShowProgressTooltip(true)}
                    onMouseLeave={() => setShowProgressTooltip(false)}
                  />
                  {showProgressTooltip && (
                    <div className="progress-tooltip" style={{ left: `${progress * 100}%` }}>
                      {formatTime(progress * duration)}
                    </div>
                  )}
                </div>
                <div className="time-info">
                  <span>{formatTime(progress * duration)}</span>
                  <span>{duration > 0 ? formatTime(duration) : currentTrack.duration}</span>
                </div>
              </div>
            )}
          </div>

          <div className="controls-bar">
            <div style={{ display: 'flex', gap: '4px' }}>
              <button
                onClick={() => {
                  // Left click: toggle normal playlist, but if external is open, just hide it
                  if (showExternalPlaylist) {
                    setShowExternalPlaylist(false);
                    // Restore the previous state of normal playlist
                    const prev = localStorage.getItem('externalPlaylistPrevState');
                    if (prev !== null) {
                      setShowPlaylist(prev === 'true');
                      localStorage.removeItem('externalPlaylistPrevState');
                    }
                    localStorage.setItem('showExternalPlaylist', 'false');
                    window.ipcRenderer.send('close-external-playlist');
                  } else {
                    setShowPlaylist(!showPlaylist);
                  }
                }}
                onContextMenu={(e) => {
                  e.preventDefault();
                  // Right click: open external playlist, hide normal playlist
                  localStorage.setItem('externalPlaylistPrevState', String(showPlaylist));
                  setShowPlaylist(false);
                  setShowExternalPlaylist(true);
                  localStorage.setItem('showExternalPlaylist', 'true');
                  window.ipcRenderer.send('open-external-playlist');
                }}
                className="secondary-btn"
                title={t('playlistToggleHint')}
                style={{ background: (showPlaylist || showExternalPlaylist) ? 'rgba(255,255,255,0.05)' : 'transparent' }}
              ><List size={16} /></button>
              <button onClick={() => { setShowDsp(true); window.ipcRenderer.send('open-dsp'); }} className="secondary-btn" title={t('dspHint')}><Sliders size={16} /></button>
              <button onClick={() => { setShowVisualizerWindow(true); window.ipcRenderer.send('open-visualizer'); }} className="secondary-btn" title={t('visualizer3D') || '3D Visualizer'} style={{ background: showVisualizerWindow ? 'rgba(255,255,255,0.08)' : 'transparent' }}><Box size={16} /></button>
              <button onClick={() => setShowSettings(true)} className="secondary-btn" title={t('settingsHint')}><SettingsIcon size={16} /></button>
            </div>

            <div className="playback-controls">
              <button className="secondary-btn" onClick={handlePrev} title={t('prevTrackHint')}><SkipBack size={20} fill="currentColor" /></button>

              <button className="secondary-btn" onClick={stop} title={t('stopHint')}>
                <Square size={16} fill="currentColor" />
              </button>

              <button className="play-btn" onClick={() => togglePlay(currentTrack.url)} title={t('playPauseHint')}>
                {isPlaying ? (
                  <Pause size={20} fill={isLightAccent ? "black" : "white"} color={isLightAccent ? "black" : "white"} />
                ) : (
                  <Play size={20} fill={isLightAccent ? "black" : "white"} color={isLightAccent ? "black" : "white"} style={{ marginLeft: '2px' }} />
                )}
              </button>

              <button className="secondary-btn" onClick={() => handleNext()} title={t('nextTrackHint')}><SkipForward size={20} fill="currentColor" /></button>
            </div>

            <div className="volume-control" onWheel={handleVolumeWheel}>
              <Volume2 size={14} style={{ color: 'var(--text-dim)' }} />
              <div style={{ position: 'relative', flex: 1, display: 'flex', alignItems: 'center' }}>
                <input
                  type="range"
                  className="volume-slider"
                  min="0"
                  max="1"
                  step="0.01"
                  value={volume}
                  title={t('volumeHint')}
                  onChange={(e) => {
                    updateVolume(parseFloat(e.target.value))
                    setShowVolumeTooltip(true)
                    if (volTooltipTimeoutRef.current) clearTimeout(volTooltipTimeoutRef.current)
                    volTooltipTimeoutRef.current = setTimeout(() => setShowVolumeTooltip(false), 1000)
                  }}
                  onPointerDown={() => setShowVolumeTooltip(true)}
                  onPointerUp={() => setShowVolumeTooltip(false)}
                />
                {showVolumeTooltip && (
                  <div className="volume-tooltip" style={{ left: `${volume * 100}%` }}>
                    {Math.round(volume * 100)}%
                  </div>
                )}
              </div>
            </div>
          </div>
        </div>



        <AnimatePresence>
          {showPlaylist && !showExternalPlaylist && (
            <motion.div
              initial={{ opacity: 0, scale: 0.95 }}
              animate={{ opacity: 1, scale: 1 }}
              exit={{ opacity: 0, scale: 0.95 }}
              className="playlist-side"
              style={{
                width: (playlistPos === 'top' || playlistPos === 'bottom') ? '100%' : 'auto',
                flex: (playlistPos === 'top' || playlistPos === 'bottom') ? '1 1 auto' : '1 1 auto',
                maxWidth: (playlistPos === 'top' || playlistPos === 'bottom') ? '100%' : 'none',
                minWidth: (playlistPos === 'top' || playlistPos === 'bottom') ? undefined : 220
              }}
            >
              <div className="playlist-header" style={{ padding: '8px 8px', gap: '6px' }}>
                <span className="playlist-title" style={{ userSelect: 'none', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis', flexShrink: 1, minWidth: 0 }}>{t('tracks')} ({tracks.length})</span>
                <div style={{ display: 'flex', gap: '2px', flexShrink: 0, alignItems: 'center' }}>
                  <button onClick={handleAddFiles} title={t('addFiles')} className="secondary-btn"><Plus size={14} /></button>
                  <button onClick={handleAddFolder} title={t('addFolder')} className="secondary-btn"><FolderOpen size={14} /></button>
                  {showWebUrlIcon && <button onClick={() => setShowUrlModal(true)} title={t('addUrl')} className="secondary-btn"><Globe size={14} /></button>}
                  {showWebRadiosIcon && <button onClick={() => setShowRadiosModal(true)} title={t('webRadios')} className="secondary-btn" style={{ color: '#10b981' }}><Radio size={14} /></button>}
                  {showJamendoIcon && <button onClick={() => setShowJamendoModal(true)} title="Jamendo" className="secondary-btn" style={{ color: 'var(--accent)', fontWeight: 'bold', fontSize: '9px' }}>JAM</button>}
                  {showAudiusIcon && <button onClick={() => window.ipcRenderer.send('open-audius')} title={t('audiusTitle') || 'Audius'} className="secondary-btn" style={{ color: '#c084fc', fontWeight: 'bold', fontSize: '9px' }}>AUD</button>}
                  {showClockIcon && <button onClick={() => window.ipcRenderer.send('open-clock')} title={t('clock')} className="secondary-btn"><Clock size={14} /></button>}
                  <button
                    onClick={() => handleRemoveTrack(selectedTrackId || currentTrack.id)}
                    title={t('removeSelected')}
                    className="secondary-btn"
                  >
                    <Trash2 size={14} />
                  </button>
                </div>
              </div>
              <div style={{ display: 'flex', background: 'rgba(255,255,255,0.01)', borderBottom: '1px solid rgba(255,255,255,0.03)', alignItems: 'center', padding: '0 4px', overflow: 'hidden' }}>
                <button
                  onClick={() => { if (playlistTabsRef.current) playlistTabsRef.current.scrollLeft -= 50; }}
                  style={{ padding: '4px', background: 'transparent', border: 'none', color: 'var(--text-main)', opacity: 0.5, cursor: 'pointer', display: 'flex', alignItems: 'center', justifyContent: 'center' }}
                  title="Scroll Left"
                >
                  <ChevronLeft size={14} />
                </button>
                <div
                  ref={playlistTabsRef}
                  onWheel={(e) => {
                    if (playlistTabsRef.current) {
                      playlistTabsRef.current.scrollLeft += e.deltaY;
                    }
                  }}
                  style={{ display: 'flex', gap: '4px', overflowX: 'auto', flex: 1, padding: '6px 0', scrollbarWidth: 'none', WebkitOverflowScrolling: 'touch' }}
                >
                  {playlists.map(p => (
                    <div
                      key={p.id}
                      onClick={() => handleSwitchPlaylist(p.id)}
                      onContextMenu={(e) => { e.preventDefault(); setTabContextMenu({ x: e.clientX, y: e.clientY, playlistId: p.id }); }}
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
                  <button onClick={handleAddPlaylist} style={{ padding: '4px 6px', background: 'transparent', border: 'none', color: 'var(--text-main)', opacity: 0.5, cursor: 'pointer', display: 'flex', alignItems: 'center', justifyContent: 'center' }}><Plus size={12} /></button>
                </div>
                <button
                  onClick={() => { if (playlistTabsRef.current) playlistTabsRef.current.scrollLeft += 50; }}
                  style={{ padding: '4px', background: 'transparent', border: 'none', color: 'var(--text-main)', opacity: 0.5, cursor: 'pointer', display: 'flex', alignItems: 'center', justifyContent: 'center' }}
                  title="Scroll Right"
                >
                  <ChevronRight size={14} />
                </button>
              </div>
              {activePlaylist && (
                <Reorder.Group
                  axis="y"
                  values={tracks}
                  onReorder={setTracks}
                  onScroll={handlePlaylistScroll}
                  className="playlist-items"
                  ref={scrollContainerRef}
                >
                  {filteredTracks.map((track) => (
                    <Reorder.Item
                      key={track.id}
                      value={track}
                      className={`track-item ${currentTrack.id === track.id ? 'playing' : ''} ${selectedTrackIds.includes(track.id) ? 'selected' : ''}`}
                      onClick={(e) => {
                        const idx = filteredTracks.indexOf(track);
                        if (e.shiftKey && lastClickedIdxRef.current >= 0) {
                          const from = Math.min(lastClickedIdxRef.current, idx);
                          const to = Math.max(lastClickedIdxRef.current, idx);
                          const ids = filteredTracks.slice(from, to + 1).map(t => t.id);
                          setSelectedTrackIds(ids);
                          setSelectedTrackId(track.id);
                        } else {
                          setSelectedTrackIds([track.id]);
                          setSelectedTrackId(track.id);
                          lastClickedIdxRef.current = idx;
                        }
                      }}
                      onDoubleClick={() => handleTrackSelect(track)}
                      onContextMenu={(e) => handleContextMenu(e, track)}
                      onMouseEnter={(e) => handleMouseEnter(e, track)}
                      onMouseLeave={handleMouseLeave}
                      onMouseMove={(e) => handleMouseMove(e, track)}
                      onDrag={handleDragUpdate}
                      style={{ cursor: 'pointer', fontSize: `${playlistFontSize}px` }}
                      whileDrag={{
                        cursor: 'grabbing',
                        scale: 1.02,
                        boxShadow: '0 5px 15px rgba(0,0,0,0.3)',
                        zIndex: 100
                      }}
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
                        flexShrink: 0,
                        transition: 'all 0.3s'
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
              <div className="playlist-footer" style={{ padding: '8px 12px', background: 'rgba(255,255,255,0.02)', borderTop: '1px solid rgba(255,255,255,0.05)', display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                <div style={{ display: 'flex', gap: '8px' }}>
                  <button onClick={handleLoadPlaylist} className="secondary-btn" title={t('loadPlaylist')}><Upload size={14} /></button>
                  <button onClick={handleSavePlaylist} className="secondary-btn" title={t('savePlaylist')}><Save size={14} /></button>
                </div>
                <div style={{ display: 'flex', alignItems: 'center', gap: '6px', background: 'rgba(0,0,0,0.2)', padding: '4px 10px', borderRadius: '12px', flex: 1, maxWidth: '160px', margin: '0 10px' }}>
                  <Search size={10} style={{ opacity: 0.4 }} />
                  <input type="text" placeholder={t('search')} value={searchQuery} onChange={(e) => setSearchQuery(e.target.value)} style={{ background: 'transparent', border: 'none', color: 'var(--text-main)', fontSize: '10px', outline: 'none', width: '100%' }} />
                </div>
                <div style={{ display: 'flex', gap: '12px' }}>
                  <button
                    onClick={() => setIsShuffle(!isShuffle)}
                    className={`secondary-btn ${isShuffle ? 'active' : ''}`}
                    style={{ color: isShuffle ? 'var(--accent)' : 'var(--text-main)', opacity: isShuffle ? 1 : 0.4 }}
                    title={t('shuffle')}
                  >
                    <Shuffle size={14} />
                  </button>
                  <button
                    onClick={() => {
                      const modes: ('none' | 'all' | 'one')[] = ['none', 'all', 'one'];
                      setRepeatMode(modes[(modes.indexOf(repeatMode) + 1) % modes.length]);
                    }}
                    className={`secondary-btn ${repeatMode !== 'none' ? 'active' : ''}`}
                    style={{ color: repeatMode !== 'none' ? 'var(--accent)' : 'var(--text-main)', opacity: repeatMode !== 'none' ? 1 : 0.4 }}
                    title={repeatMode === 'none' ? t('none') : repeatMode === 'all' ? t('all') : t('one')}
                  >
                    {repeatMode === 'one' ? <Repeat1 size={14} /> : <Repeat size={14} />}
                  </button>
                </div>
              </div>
            </motion.div>
          )}
        </AnimatePresence>
      </div>

      {/* Tab Context Menu */}
      {tabContextMenu && (
        <motion.div
          initial={{ opacity: 0, scale: 0.95 }}
          animate={{ opacity: 1, scale: 1 }}
          exit={{ opacity: 0, scale: 0.95 }}
          style={{ position: 'fixed', top: tabContextMenu.y, left: tabContextMenu.x, zIndex: 1000 }}
          className="context-menu glass"
        >
          <button onClick={() => {
            const p = playlists.find(pl => pl.id === tabContextMenu.playlistId);
            if (p) {
              setRenameTargetId(p.id);
              setRenameInput(p.name);
              setShowRenameModal(true);
            }
          }} className="menu-item">
            <Edit size={12} /> <span>{t('rename')}</span>
          </button>
          <button onClick={() => handleDeleteTab(tabContextMenu.playlistId)} className="menu-item delete">
            <Trash2 size={12} /> <span>{t('deletePlaylist')}</span>
          </button>
        </motion.div>
      )}

      {/* Context Menu */}
      <AnimatePresence>
        {contextMenu && (
          <motion.div
            initial={{ opacity: 0, scale: 0.95 }}
            animate={{ opacity: 1, scale: 1 }}
            exit={{ opacity: 0, scale: 0.95 }}
            style={{ position: 'fixed', top: contextMenu.y, left: contextMenu.x, zIndex: 1000 }}
            className="context-menu glass"
          >
            <button onClick={() => { setInfoTrack(contextMenu.track); setShowInfoModal(true); setContextMenu(null) }} className="menu-item">
              <Info size={12} /> <span>{t('info')}</span>
            </button>
            <button onClick={() => handleRemoveTrack(contextMenu.track.id)} className="menu-item delete">
              <Trash2 size={12} /> <span>{t('removeFromPlaylist')}</span>
            </button>
          </motion.div>
        )}
      </AnimatePresence>

      {/* DSP Preset Name Modal */}
      <AnimatePresence>
        {showDspPresetNameModal && (
          <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} className="modal-overlay" style={{ zIndex: 10000 }}>
            <motion.div initial={{ scale: 0.9, y: 10 }} animate={{ scale: 1, y: 0 }} className="settings-modal glass" style={{ width: '300px', textAlign: 'center' }}>
              <div className="settings-header">
                <h2 style={{ fontSize: '13px', fontWeight: 800, letterSpacing: '0.05em' }}>{t('saveDspPreset').toUpperCase()}</h2>
                <button onClick={() => setShowDspPresetNameModal(false)} className="control-btn"><X size={16} /></button>
              </div>
              <div className="setting-row" style={{ flexDirection: 'column', gap: '8px', alignItems: 'stretch' }}>
                <input
                  type="text"
                  autoFocus
                  placeholder={t('dspPresetNamePrompt')}
                  value={dspPresetNameInput}
                  onChange={e => setDspPresetNameInput(e.target.value.slice(0, 40))}
                  maxLength={40}
                  onKeyDown={e => {
                    if (e.key === 'Enter') handleConfirmSaveDspPreset();
                    if (e.key === 'Escape') setShowDspPresetNameModal(false);
                  }}
                  style={{ background: 'rgba(255,255,255,0.05)', border: '1px solid rgba(255,255,255,0.1)', color: 'var(--text-main)', padding: '8px', borderRadius: '4px', outline: 'none', fontSize: '12px' }}
                />
                <button
                  onClick={handleConfirmSaveDspPreset}
                  className="primary-btn"
                  style={{ background: 'var(--accent)', border: 'none', color: 'var(--text-on-accent)', padding: '8px', borderRadius: '4px', fontWeight: 'bold', cursor: 'pointer' }}
                >
                  {t('saveDspPreset').toUpperCase()}
                </button>
              </div>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>

      {/* DSP Preset Delete Modal */}
      <AnimatePresence>
        {showDspPresetDeleteModal && (
          <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} className="modal-overlay" style={{ zIndex: 10000 }}>
            <motion.div initial={{ scale: 0.9, y: 10 }} animate={{ scale: 1, y: 0 }} className="settings-modal glass" style={{ width: '320px', textAlign: 'center', padding: '24px' }}>
              <AlertTriangle size={32} style={{ color: '#ef4444', margin: '0 auto 12px' }} />
              <h2 style={{ fontSize: '14px', fontWeight: 800, marginBottom: '8px' }}>{t('delete').toUpperCase()}</h2>
              <p style={{ fontSize: '11px', opacity: 0.7, marginBottom: '20px', lineHeight: '1.5' }}>
                {t('dspPresetDeleteConfirm')}
              </p>
              <div style={{ display: 'flex', gap: '8px' }}>
                <button
                  onClick={() => setShowDspPresetDeleteModal(false)}
                  className="primary-btn"
                  style={{ flex: 1, background: 'rgba(255,255,255,0.05)', color: 'var(--text-main)', border: 'none', padding: '10px', borderRadius: '6px', fontWeight: 'bold', fontSize: '11px', cursor: 'pointer' }}
                >
                  {t('cancel').toUpperCase()}
                </button>
                <button
                  onClick={handleConfirmDeleteDspPreset}
                  className="primary-btn"
                  style={{ flex: 1, background: '#ef4444', color: 'var(--text-main)', border: 'none', padding: '10px', borderRadius: '6px', fontWeight: 'bold', fontSize: '11px', cursor: 'pointer' }}
                >
                  {t('delete').toUpperCase()}
                </button>
              </div>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>

      {/* Rename Tab Modal */}
      <AnimatePresence>
        {showRenameModal && (
          <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} className="modal-overlay">
            <motion.div initial={{ scale: 0.9, y: 10 }} animate={{ scale: 1, y: 0 }} className="settings-modal glass" style={{ width: '300px', textAlign: 'center' }}>
              <div className="settings-header">
                <h2 style={{ fontSize: '13px', fontWeight: 800, letterSpacing: '0.05em' }}>{t('renamePlaylist')}</h2>
                <button onClick={() => setShowRenameModal(false)} className="control-btn"><X size={16} /></button>
              </div>
              <div className="setting-row" style={{ flexDirection: 'column', gap: '8px', alignItems: 'stretch' }}>
                <input
                  type="text"
                  value={renameInput}
                  onChange={e => setRenameInput(e.target.value.slice(0, 12))}
                  maxLength={12}
                  style={{ background: 'rgba(255,255,255,0.05)', border: '1px solid rgba(255,255,255,0.1)', color: 'var(--text-main)', padding: '8px', borderRadius: '4px', outline: 'none', fontSize: '12px' }}
                />
                <button onClick={handleRenameConfirm} className="primary-btn" style={{ background: 'var(--accent)', border: 'none', color: 'var(--text-on-accent)', padding: '8px', borderRadius: '4px', fontWeight: 'bold', cursor: 'pointer' }}>{t('rename')}</button>
              </div>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>

      {/* Tab Delete Warning Modal */}
      <AnimatePresence>
        {showTabDeleteWarning && (
          <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} className="modal-overlay" style={{ zIndex: 10000 }}>
            <motion.div initial={{ scale: 0.9, y: 10 }} animate={{ scale: 1, y: 0 }} className="settings-modal glass" style={{ width: '320px', textAlign: 'center' }}>
              <AlertTriangle size={32} style={{ color: '#ef4444', margin: '0 auto 12px' }} />
              <h2 style={{ fontSize: '14px', fontWeight: 800, marginBottom: '8px' }}>{t('deletePlaylist').toUpperCase()}</h2>
              <p style={{ fontSize: '11px', opacity: 0.7, marginBottom: '20px', lineHeight: '1.5' }}>
                {t('deleteWarning')}
              </p>
              <div style={{ display: 'flex', flexDirection: 'column', gap: '8px' }}>
                <button onClick={() => confirmDeleteTab(showTabDeleteWarning)} className="primary-btn" style={{ background: '#ef4444', color: 'var(--text-main)', border: 'none', padding: '10px', borderRadius: '6px', fontWeight: 'bold', fontSize: '11px', cursor: 'pointer' }}>{t('delete').toUpperCase()}</button>
                <button onClick={() => setShowTabDeleteWarning(null)} className="primary-btn" style={{ background: 'transparent', color: 'var(--text-main)', border: '1px solid var(--border)', padding: '10px', borderRadius: '6px', fontWeight: 'bold', fontSize: '11px', cursor: 'pointer', opacity: 0.7 }}>{t('cancel').toUpperCase()}</button>
              </div>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>

      {/* Exit Confirmation Modal */}
      <AnimatePresence>
        {showExitConfirm && (
          <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} className="modal-overlay" style={{ zIndex: 100000 }}>
            <motion.div initial={{ scale: 0.9, y: 10 }} animate={{ scale: 1, y: 0 }} className="settings-modal glass" style={{ width: '320px', textAlign: 'center', padding: '24px' }}>
              <div style={{
                width: '56px', height: '56px', borderRadius: '16px', background: 'var(--accent-glow)',
                display: 'flex', alignItems: 'center', justifyContent: 'center', margin: '0 auto 16px',
                border: '1px solid var(--accent)'
              }}>
                <LogOut size={24} color="var(--accent)" />
              </div>
              <h2 style={{ fontSize: '15px', fontWeight: 800, marginBottom: '8px', color: 'var(--text-main)' }}>{t('exitTitle').toUpperCase()}</h2>
              <p style={{ fontSize: '12px', opacity: 0.7, marginBottom: '24px', lineHeight: '1.6', color: 'var(--text-dim)' }}>
                {t('exitMessage')}
              </p>
              <div style={{ display: 'flex', gap: '10px' }}>
                <button
                  onClick={() => setShowExitConfirm(false)}
                  className="secondary-btn"
                  style={{ flex: 1, justifyContent: 'center', padding: '10px', borderRadius: '8px', fontSize: '11px', fontWeight: 700 }}
                >
                  {t('cancel').toUpperCase()}
                </button>
                <button
                  onClick={() => window.ipcRenderer.send('window-close')}
                  className="primary-btn"
                  style={{ flex: 1, justifyContent: 'center', padding: '10px', borderRadius: '8px', fontSize: '11px', fontWeight: 700, background: '#ef4444', color: 'var(--text-main)', border: 'none' }}
                >
                  {t('confirmExit').toUpperCase()}
                </button>
              </div>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>

      {/* URL Modal */}
      <AnimatePresence>
        {showUrlModal && (
          <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} className="modal-overlay">
            <motion.div initial={{ scale: 0.9, y: 10 }} animate={{ scale: 1, y: 0 }} className="settings-modal glass">
              <div className="settings-header">
                <h2 style={{ fontSize: '13px', fontWeight: 800, letterSpacing: '0.05em' }}>{t('addUrlTitle').toUpperCase()}</h2>
                <button onClick={() => setShowUrlModal(false)} className="control-btn"><X size={16} /></button>
              </div>
              <div className="setting-row" style={{ flexDirection: 'column', gap: '8px', alignItems: 'stretch' }}>
                <input
                  type="text"
                  placeholder="https://example.com/audio.mp3"
                  value={newUrl}
                  onChange={(e) => setNewUrl(e.target.value)}
                  style={{ background: 'rgba(255,255,255,0.05)', border: '1px solid rgba(255,255,255,0.1)', color: 'var(--text-main)', padding: '8px', borderRadius: '4px', outline: 'none', fontSize: '12px' }}
                />
                <button onClick={handleAddUrl} className="primary-btn" style={{ background: 'var(--accent)', border: 'none', color: 'var(--text-on-accent)', padding: '8px', borderRadius: '4px', fontWeight: 'bold', cursor: 'pointer' }}>{t('addToPlaylist').toUpperCase()}</button>
                <p style={{ fontSize: '10px', color: 'var(--text-dim)', marginTop: '8px', textAlign: 'center' }}>
                  {t('needRadio')} <a href="#" onClick={(e) => { e.preventDefault(); window.ipcRenderer.send('open-url', 'https://streamurl.link/'); }} style={{ color: 'var(--accent)', textDecoration: 'none', fontWeight: 'bold' }}>streamurl.link</a>
                </p>
              </div>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>

      {/* Settings Modal */}
      <AnimatePresence>
        {showSettings && (
          <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} className="modal-overlay">
            <motion.div initial={{ scale: 0.9, y: 10 }} animate={{ scale: 1, y: 0 }} className="settings-modal glass" style={{ userSelect: 'none', WebkitUserSelect: 'none' }}>
              <div className="settings-header">
                <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                  <SettingsIcon size={16} style={{ color: 'var(--accent)' }} />
                  <h2 style={{ fontSize: '13px', fontWeight: 800, letterSpacing: '0.05em' }}>{t('settings').toUpperCase()}</h2>
                </div>
                <button onClick={() => { setShowSettings(false); setSettingsTab('general'); }} className="control-btn"><X size={16} /></button>
              </div>

              <div style={{ display: 'flex', gap: '6px', marginBottom: '14px' }}>
                {(['general', 'appearance', 'audio', 'playlist'] as const).map(tab => (
                  <button
                    key={tab}
                    onClick={() => setSettingsTab(tab)}
                    className="secondary-btn"
                    style={{
                      flex: 1,
                      justifyContent: 'center',
                      background: settingsTab === tab ? 'var(--accent)' : 'var(--bg-card)',
                      color: settingsTab === tab ? ('var(--text-on-accent)') : 'var(--text-main)',
                      borderRadius: '6px',
                      fontSize: '10px',
                      fontWeight: 800
                    }}
                  >
                    {tab === 'general' ? t('generalTab').toUpperCase() :
                      tab === 'appearance' ? t('appearanceTab').toUpperCase() :
                        tab === 'audio' ? t('audioTab').toUpperCase() :
                          t('playlistTab').toUpperCase()}
                  </button>
                ))}
              </div>

              <div className="settings-grid" style={{ gridTemplateColumns: '1fr' }}>
                <div className="settings-column" style={{ display: settingsTab === 'general' ? 'block' : 'none' }}>
                  <div style={{ fontSize: '9px', fontWeight: 800, opacity: 0.3, letterSpacing: '0.1em', marginBottom: '10px', textTransform: 'uppercase' }}>{t('language')}</div>
                  <div className="setting-row">
                    {renderCyclingSelect([
                      { value: 'en', label: 'English' },
                      { value: 'es', label: 'Español' },
                      { value: 'pt', label: 'Português' },
                      { value: 'fr', label: 'Français' },
                      { value: 'it', label: 'Italiano' },
                      { value: 'de', label: 'Deutsch' },
                      { value: 'ru', label: 'Русский' }
                    ], language, setLanguage, t('language'))}
                  </div>

                  <div className="setting-row">
                    <span className="setting-label">{t('minimizeMode')}</span>
                    <div style={{ display: 'flex', gap: '6px' }}>
                      <button
                        onClick={() => setUseMiniApp(true)}
                        style={{
                          background: useMiniApp ? 'var(--accent)' : 'var(--bg-card)',
                          color: useMiniApp ? ('var(--text-on-accent)') : 'var(--text-main)',
                          border: '1px solid var(--border)',
                          flex: 1,
                          padding: '6px',
                          borderRadius: '4px',
                          fontSize: '9px',
                          fontWeight: 700,
                          cursor: 'pointer'
                        }}
                      >
                        {t('miniApp').toUpperCase()}
                      </button>
                      <button
                        onClick={() => setUseMiniApp(false)}
                        style={{
                          background: !useMiniApp ? 'var(--accent)' : 'var(--bg-card)',
                          color: !useMiniApp ? ('var(--text-on-accent)') : 'var(--text-main)',
                          border: '1px solid var(--border)',
                          flex: 1,
                          padding: '6px',
                          borderRadius: '4px',
                          fontSize: '9px',
                          fontWeight: 700,
                          cursor: 'pointer'
                        }}
                      >
                        {t('hideToTray').toUpperCase()}
                      </button>
                    </div>
                  </div>
                  {/* Window Snapping Toggle */}
                  <div style={{ fontSize: '9px', fontWeight: 800, opacity: 0.3, letterSpacing: '0.1em', marginBottom: '10px', marginTop: '4px', textTransform: 'uppercase' }}>{t('windowBehavior')}</div>
                  <div className="setting-row" style={{ marginBottom: '8px' }}>
                    <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
                      <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
                        <div style={{
                          width: '32px', height: '32px', borderRadius: '8px',
                          background: snapEnabled ? 'var(--accent-glow)' : 'var(--bg-card)',
                          border: `1px solid ${snapEnabled ? 'var(--accent)' : 'var(--border)'}`,
                          display: 'flex', alignItems: 'center', justifyContent: 'center',
                          transition: 'all 0.2s', flexShrink: 0
                        }}>
                          <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke={snapEnabled ? 'var(--accent)' : 'var(--text-dim)'} strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                            <path d="M3 9V5a2 2 0 0 1 2-2h4" />
                            <path d="M15 3h4a2 2 0 0 1 2 2v4" />
                            <path d="M21 15v4a2 2 0 0 1-2 2h-4" />
                            <path d="M9 21H5a2 2 0 0 1-2-2v-4" />
                            <circle cx="12" cy="12" r="3" />
                          </svg>
                        </div>
                        <div>
                          <div style={{ fontSize: '11px', fontWeight: 700, color: 'var(--text-main)' }}>{t('snapToEdge')}</div>
                          <div style={{ fontSize: '9px', color: 'var(--text-dim)', marginTop: '1px' }}>{t('snapToEdgeHint')}</div>
                        </div>
                      </div>
                      <div
                        onClick={() => setSnapEnabled(v => !v)}
                        style={{
                          width: '40px', height: '22px', borderRadius: '11px',
                          background: snapEnabled ? 'var(--accent)' : 'var(--bg-card)',
                          border: `1px solid ${snapEnabled ? 'var(--accent)' : 'var(--border)'}`,
                          position: 'relative', cursor: 'pointer',
                          transition: 'all 0.25s cubic-bezier(0.4,0,0.2,1)',
                          boxShadow: snapEnabled ? '0 0 10px var(--accent-glow)' : 'none',
                          flexShrink: 0
                        }}
                      >
                        <div style={{
                          position: 'absolute', top: '3px',
                          left: snapEnabled ? '20px' : '3px',
                          width: '14px', height: '14px', borderRadius: '50%',
                          background: snapEnabled ? (isLightAccent ? '#000' : '#fff') : 'var(--text-dim)',
                          transition: 'all 0.25s cubic-bezier(0.4,0,0.2,1)',
                          boxShadow: '0 1px 4px rgba(0,0,0,0.4)'
                        }} />
                      </div>
                    </div>
                  </div>
                  <div className="setting-row" style={{ marginBottom: '8px' }}>
                    <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
                      <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
                        <div style={{
                          width: '32px', height: '32px', borderRadius: '8px',
                          background: confirmClose ? 'var(--accent-glow)' : 'var(--bg-card)',
                          border: `1px solid ${confirmClose ? 'var(--accent)' : 'var(--border)'}`,
                          display: 'flex', alignItems: 'center', justifyContent: 'center',
                          transition: 'all 0.2s', flexShrink: 0
                        }}>
                          <LogOut size={15} color={confirmClose ? 'var(--accent)' : 'var(--text-dim)'} />
                        </div>
                        <div>
                          <div style={{ fontSize: '11px', fontWeight: 700, color: 'var(--text-main)' }}>{t('enableExitConfirm')}</div>
                        </div>
                      </div>
                      <div
                        onClick={() => setConfirmClose(v => !v)}
                        style={{
                          width: '40px', height: '22px', borderRadius: '11px',
                          background: confirmClose ? 'var(--accent)' : 'var(--bg-card)',
                          border: `1px solid ${confirmClose ? 'var(--accent)' : 'var(--border)'}`,
                          position: 'relative', cursor: 'pointer',
                          transition: 'all 0.25s cubic-bezier(0.4,0,0.2,1)',
                          boxShadow: confirmClose ? '0 0 10px var(--accent-glow)' : 'none',
                          flexShrink: 0
                        }}
                      >
                        <div style={{
                          position: 'absolute', top: '3px',
                          left: confirmClose ? '20px' : '3px',
                          width: '14px', height: '14px', borderRadius: '50%',
                          background: confirmClose ? (isLightAccent ? '#000' : '#fff') : 'var(--text-dim)',
                          transition: 'all 0.25s cubic-bezier(0.4,0,0.2,1)',
                          boxShadow: '0 1px 4px rgba(0,0,0,0.4)'
                        }} />
                      </div>
                    </div>
                  </div>
                  {/* Brazo sobre el vinilo */}
                  <div className="setting-row" style={{ marginBottom: '8px' }}>
                    <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
                      <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
                        <div style={{
                          width: '32px', height: '32px', borderRadius: '8px',
                          background: showVinylArm ? 'var(--accent-glow)' : 'var(--bg-card)',
                          border: `1px solid ${showVinylArm ? 'var(--accent)' : 'var(--border)'}`,
                          display: 'flex', alignItems: 'center', justifyContent: 'center',
                          transition: 'all 0.2s', flexShrink: 0
                        }}>
                          <Disc3 size={15} color={showVinylArm ? 'var(--accent)' : 'var(--text-dim)'} />
                        </div>
                        <div>
                          <div style={{ fontSize: '11px', fontWeight: 700, color: 'var(--text-main)' }}>{t('showVinylArm')}</div>
                        </div>
                      </div>
                      <div
                        onClick={() => setShowVinylArm(v => !v)}
                        style={{
                          width: '40px', height: '22px', borderRadius: '11px',
                          background: showVinylArm ? 'var(--accent)' : 'var(--bg-card)',
                          border: `1px solid ${showVinylArm ? 'var(--accent)' : 'var(--border)'}`,
                          position: 'relative', cursor: 'pointer',
                          transition: 'all 0.25s cubic-bezier(0.4,0,0.2,1)',
                          boxShadow: showVinylArm ? '0 0 10px var(--accent-glow)' : 'none',
                          flexShrink: 0
                        }}
                      >
                        <div style={{
                          position: 'absolute', top: '3px',
                          left: showVinylArm ? '20px' : '3px',
                          width: '14px', height: '14px', borderRadius: '50%',
                          background: showVinylArm ? (isLightAccent ? '#000' : '#fff') : 'var(--text-dim)',
                          transition: 'all 0.25s cubic-bezier(0.4,0,0.2,1)',
                          boxShadow: '0 1px 4px rgba(0,0,0,0.4)'
                        }} />
                      </div>
                    </div>
                  </div>
                  {/* VU Meters Toggle */}
                  <div className="setting-row" style={{ marginBottom: '8px' }}>
                    <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
                      <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
                        <div style={{
                          width: '32px', height: '32px', borderRadius: '8px',
                          background: showVuMeters ? 'var(--accent-glow)' : 'var(--bg-card)',
                          border: `1px solid ${showVuMeters ? 'var(--accent)' : 'var(--border)'}`,
                          display: 'flex', alignItems: 'center', justifyContent: 'center',
                          transition: 'all 0.2s', flexShrink: 0
                        }}>
                          <Activity size={15} color={showVuMeters ? 'var(--accent)' : 'var(--text-dim)'} />
                        </div>
                        <div>
                          <div style={{ fontSize: '11px', fontWeight: 700, color: 'var(--text-main)' }}>{t('showVuMeters')}</div>
                        </div>
                      </div>
                      <div
                        onClick={() => setShowVuMeters(v => !v)}
                        style={{
                          width: '40px', height: '22px', borderRadius: '11px',
                          background: showVuMeters ? 'var(--accent)' : 'var(--bg-card)',
                          border: `1px solid ${showVuMeters ? 'var(--accent)' : 'var(--border)'}`,
                          position: 'relative', cursor: 'pointer',
                          transition: 'all 0.25s cubic-bezier(0.4,0,0.2,1)',
                          boxShadow: showVuMeters ? '0 0 10px var(--accent-glow)' : 'none',
                          flexShrink: 0
                        }}
                      >
                        <div style={{
                          position: 'absolute', top: '3px',
                          left: showVuMeters ? '20px' : '3px',
                          width: '14px', height: '14px', borderRadius: '50%',
                          background: showVuMeters ? (isLightAccent ? '#000' : '#fff') : 'var(--text-dim)',
                          transition: 'all 0.25s cubic-bezier(0.4,0,0.2,1)',
                          boxShadow: '0 1px 4px rgba(0,0,0,0.4)'
                        }} />
                      </div>
                    </div>
                  </div>
                  {/* VU Meters Shape Dropdown */}
                  <div className="setting-row" style={{ marginBottom: '8px' }}>
                    <div style={{ display: 'flex', flexDirection: 'column', gap: '6px' }}>
                      <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
                        <div style={{
                          width: '32px', height: '32px', borderRadius: '8px',
                          background: vuMeterShape !== 'block' ? 'var(--accent-glow)' : 'var(--bg-card)',
                          border: `1px solid ${vuMeterShape !== 'block' ? 'var(--accent)' : 'var(--border)'}`,
                          display: 'flex', alignItems: 'center', justifyContent: 'center',
                          transition: 'all 0.2s', flexShrink: 0
                        }}>
                          <Circle size={15} color={vuMeterShape !== 'block' ? 'var(--accent)' : 'var(--text-dim)'} />
                        </div>
                        <div>
                          <div style={{ fontSize: '11px', fontWeight: 700, color: 'var(--text-main)' }}>{t('vuMeterShapeLabel')}</div>
                        </div>
                      </div>
                      {renderCyclingSelect<'block' | 'circle' | 'big-circle'>([
                        { value: 'block', label: t('shapeBlock') },
                        { value: 'circle', label: t('shapeCircle') },
                        { value: 'big-circle', label: t('shapeBigCircle') }
                      ], vuMeterShape, setVuMeterShape, t('vuMeterShapeLabel'))}
                    </div>
                  </div>
                  {/* Standalone Hotkeys & Clock Buttons */}
                  <div className="setting-row" style={{ marginTop: '14px', marginBottom: '8px', display: 'flex', flexDirection: 'row', gap: '8px' }}>
                    <button
                      onClick={() => window.ipcRenderer.send('open-hotkeys')}
                      className="primary-btn"
                      style={{
                        flex: 1,
                        padding: '10px',
                        background: 'var(--accent)',
                        color: 'var(--text-on-accent)',
                        fontWeight: 800,
                        fontSize: '11px',
                        borderRadius: '6px',
                        display: 'flex',
                        justifyContent: 'center',
                        alignItems: 'center',
                        gap: '8px',
                        boxShadow: '0 4px 12px var(--accent-glow)'
                      }}
                    >
                      <Keyboard size={14} />
                      {t('hotkeysTab').toUpperCase()}
                    </button>
                    <button
                      onClick={() => window.ipcRenderer.send('open-clock')}
                      className="primary-btn"
                      style={{
                        flex: 1,
                        padding: '10px',
                        background: 'var(--accent)',
                        color: 'var(--text-on-accent)',
                        fontWeight: 800,
                        fontSize: '11px',
                        borderRadius: '6px',
                        display: 'flex',
                        justifyContent: 'center',
                        alignItems: 'center',
                        gap: '8px',
                        boxShadow: '0 4px 12px var(--accent-glow)'
                      }}
                    >
                      <Clock size={14} />
                      {t('clock').toUpperCase()}
                    </button>
                  </div>
                </div>

                {/* Appearance Tab */}
                <div className="settings-column" style={{ display: settingsTab === 'appearance' ? 'block' : 'none' }}>
                  <div style={{ fontSize: '9px', fontWeight: 800, opacity: 0.3, letterSpacing: '0.1em', marginBottom: '10px', textTransform: 'uppercase' }}>{t('appearance')}</div>

                  <div className="setting-row">
                    <span className="setting-label">{t('skinPreset')}</span>
                    <div style={{
                      height: '150px',
                      background: 'linear-gradient(180deg, #2a0000 0%, #0a0000 100%)',
                      border: '2px solid #000',
                      borderRadius: '4px',
                      boxShadow: 'inset 0 4px 15px rgba(0,0,0,0.9), 0 1px 0 rgba(255,255,255,0.05)',
                      position: 'relative',
                      overflow: 'hidden',
                      userSelect: 'none'
                    }}>
                      <div style={{ position: 'absolute', top: 0, left: 0, right: 0, height: '40%', background: 'linear-gradient(180deg, rgba(255,255,255,0.12) 0%, rgba(255,255,255,0) 100%)', pointerEvents: 'none', zIndex: 1 }} />
                      <div style={{
                        width: '100%',
                        height: '100%',
                        overflowY: 'auto',
                        overflowX: 'hidden',
                        display: 'flex',
                        flexDirection: 'column',
                        padding: '4px 0',
                        position: 'relative',
                        zIndex: 2
                      }} className="custom-scrollbar">
                        {skinPresets.map(preset => {
                          const isSelected = preset.id === selectedSkinPresetId;
                          return (
                            <div
                              key={preset.id}
                              onClick={() => {
                                localStorage.setItem('selectedSkinPresetId', preset.id);
                                window.dispatchEvent(new StorageEvent('storage', { key: 'selectedSkinPresetId', newValue: preset.id }));
                              }}
                              style={{
                                fontFamily: "'Courier New', Courier, monospace",
                                color: isSelected ? '#ffffff' : '#ffaaaa',
                                fontSize: '11px',
                                fontWeight: 'bold',
                                textShadow: isSelected ? '0 0 4px rgba(255,255,255,0.9), 0 0 10px rgba(255,255,255,0.7)' : '0 0 4px #ffaaaa',
                                padding: '2px 8px',
                                cursor: 'pointer',
                                whiteSpace: 'nowrap',
                                overflow: 'hidden',
                                textOverflow: 'ellipsis',
                                flexShrink: 0,
                                background: isSelected ? 'rgba(255,255,255,0.1)' : 'transparent',
                                display: 'flex',
                                justifyContent: 'space-between',
                                alignItems: 'center'
                              }}
                            >
                              <span style={{ overflow: 'hidden', textOverflow: 'ellipsis' }}>
                                {isSelected ? '> ' : '  '}{t(preset.nameKey).toUpperCase()}
                              </span>
                              <span style={{ fontSize: '9px', opacity: 0.8, marginLeft: '8px', flexShrink: 0 }}>
                                {preset.id.startsWith('light') || preset.id.startsWith('crystal') ? 'L' : 'D'}
                              </span>
                            </div>
                          );
                        })}
                      </div>
                    </div>
                  </div>

                  <div className="setting-row">
                    <span className="setting-label">{t('progressDisplay')}</span>
                    {renderCyclingSelect<'waveform' | 'bar' | 'slider'>([
                      { value: 'waveform', label: t('waveform') },
                      { value: 'bar', label: t('classicBar') },
                      { value: 'slider', label: t('progressSlider') }
                    ], progressStyle, setProgressStyle, t('progressDisplay'))}
                  </div>

                  <div className="setting-row" style={{ marginBottom: '14px' }}>
                    <span className="setting-label">{t('transparency')} ({Math.round(opacity * 100)}%)</span>
                    <input type="range" min="0.2" max="1" step="0.01" value={opacity} onChange={(e) => {
                      const v = parseFloat(e.target.value);
                      setOpacity(v);
                      localStorage.setItem('opacity', v.toString());
                      window.dispatchEvent(new StorageEvent('storage', { key: 'opacity', newValue: v.toString() }));
                    }} style={{ width: '100%', accentColor: 'var(--accent)' }} className="settings-slider" />
                  </div>

                  <div className="setting-row">
                    <span className="setting-label">{t('sliderThumbDesign')}</span>
                    {renderCyclingSelect(
                      [
                        { value: 'default', label: t('thumbDefault') },
                        { value: 'retro-fader', label: t('thumbRetroFader') },
                        { value: 'vintage-knob', label: t('thumbVintageKnob') },
                        { value: 'neon-blade', label: t('thumbNeonBlade') },
                        { value: 'flat-rect', label: t('thumbFlatRect') },
                        { value: 'retro-square', label: t('thumbRetroSquare') }
                      ],
                      sliderThumbDesign,
                      (val) => {
                        setSliderThumbDesign(val);
                        localStorage.setItem('sliderThumbDesign', val);
                        document.documentElement.setAttribute('data-thumb', val);
                        window.dispatchEvent(new StorageEvent('storage', { key: 'sliderThumbDesign', newValue: val }));
                      },
                      t('sliderThumbDesign')
                    )}
                  </div>
                </div>

                <div className="settings-column" style={{ display: settingsTab === 'audio' ? 'block' : 'none' }}>
                  <div style={{ fontSize: '9px', fontWeight: 800, opacity: 0.3, letterSpacing: '0.1em', marginBottom: '10px', textTransform: 'uppercase' }}>{t('audioEngine')}</div>

                  <div className="setting-row">
                    <span className="setting-label">{t('outputDevice')}</span>
                    {renderCyclingSelect([
                      { value: 'default', label: 'Default Device' },
                      ...outputDevices.map(device => ({
                        value: device.deviceId,
                        label: device.label || 'Device'
                      }))
                    ], selectedDeviceId, setSelectedDeviceId, t('outputDevice'))}
                  </div>

                  <div className="setting-row">
                    <span className="setting-label">{t('sampleRate')}</span>
                    {renderCyclingSelect([
                      { value: '44100', label: '44.1 kHz' },
                      { value: '48000', label: '48.0 kHz' },
                      { value: '96000', label: '96.0 kHz' }
                    ], sampleRate, setSampleRate, t('sampleRate'))}
                  </div>

                  <div className="setting-row">
                    <span className="setting-label">{t('latencyMode')}</span>
                    {renderCyclingSelect<'interactive' | 'playback'>([
                      { value: 'interactive', label: t('performanceMode') },
                      { value: 'playback', label: t('stableMode') }
                    ], latencyMode, setLatencyMode, t('latencyMode'))}
                  </div>

                  <div className="setting-row">
                    <span className="setting-label">{t('bufferSize')}</span>
                    {renderCyclingSelect([
                      { value: '256', label: '256' },
                      { value: '512', label: '512' },
                      { value: '1024', label: '1024' },
                      { value: '2048', label: '2048' }
                    ], bufferSize, setBufferSize, t('bufferSize'))}
                  </div>

                  <div className="setting-row">
                    <span className="setting-label">{t('bitDepth')}</span>
                    {renderCyclingSelect([
                      { value: '16', label: '16-bit Int' },
                      { value: '24', label: '24-bit Int' },
                      { value: '32', label: '32-bit Float' }
                    ], bitDepth, setBitDepth, t('bitDepth'))}
                  </div>

                  <div style={{ fontSize: '9px', opacity: 0.45, lineHeight: 1.4, marginTop: '-4px' }}>
                    {t('bitDepthNote')}
                  </div>

                </div>

                {/* Playlist Tab */}
                <div className="settings-column" style={{ display: settingsTab === 'playlist' ? 'block' : 'none' }}>
                  <div style={{ fontSize: '9px', fontWeight: 800, opacity: 0.3, letterSpacing: '0.1em', marginBottom: '10px', textTransform: 'uppercase' }}>{t('playlistTab')}</div>

                  <div className="setting-row" style={{ marginBottom: '14px' }}>
                    <span className="setting-label">{t('playlistPos')}</span>
                    <div style={{ display: 'flex', gap: '4px', flexWrap: 'wrap' }}>
                      {['left', 'right', 'top', 'bottom'].map((pos) => (
                        <button
                          key={pos}
                          onClick={() => setPlaylistPos(pos as any)}
                          style={{
                            background: playlistPos === pos ? 'var(--accent)' : 'var(--bg-card)',
                            color: playlistPos === pos ? ('var(--text-on-accent)') : 'var(--text-main)',
                            border: '1px solid var(--border)',
                            padding: '4px 8px',
                            borderRadius: '4px',
                            fontSize: '9px',
                            fontWeight: 700,
                            cursor: 'pointer',
                            textTransform: 'uppercase'
                          }}
                        >
                          {pos}
                        </button>
                      ))}
                    </div>
                  </div>

                  <div className="setting-row" style={{ marginBottom: '14px', display: 'flex', flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }}>
                    <span className="setting-label">{t('playlistFontSize')}</span>
                    <div style={{ display: 'flex', gap: '4px' }}>
                      {[10, 11, 12, 13, 14].map((size) => (
                        <button
                          key={size}
                          onClick={() => setPlaylistFontSize(size)}
                          style={{
                            background: playlistFontSize === size ? 'var(--accent)' : 'var(--bg-card)',
                            color: playlistFontSize === size ? ('var(--text-on-accent)') : 'var(--text-main)',
                            border: '1px solid var(--border)',
                            padding: '4px 0',
                            width: '60px',
                            borderRadius: '4px',
                            fontSize: '9px',
                            fontWeight: 700,
                            cursor: 'pointer'
                          }}
                        >
                          {size === 10 ? t('fontSizeXS') :
                            size === 11 ? t('fontSizeS') :
                              size === 12 ? t('fontSizeM') :
                                size === 13 ? t('fontSizeL') :
                                  t('fontSizeXL')}
                        </button>
                      ))}
                    </div>
                  </div>

                  {/* Show Track Artist Toggle */}
                  <div className="setting-row" style={{ marginBottom: '14px' }}>
                    <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
                      <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
                        <div style={{
                          width: '32px', height: '32px', borderRadius: '8px',
                          background: showTrackArtist ? 'var(--accent-glow)' : 'var(--bg-card)',
                          border: `1px solid ${showTrackArtist ? 'var(--accent)' : 'var(--border)'}`,
                          display: 'flex', alignItems: 'center', justifyContent: 'center',
                          transition: 'all 0.2s', flexShrink: 0
                        }}>
                          <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke={showTrackArtist ? 'var(--accent)' : 'var(--text-dim)'} strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                            <path d="M9 18V5l12-2v13" />
                            <circle cx="6" cy="18" r="3" />
                            <circle cx="18" cy="16" r="3" />
                          </svg>
                        </div>
                        <div>
                          <div style={{ fontSize: '11px', fontWeight: 700, color: 'var(--text-main)' }}>{t('showTrackArtist')}</div>
                        </div>
                      </div>
                      <div
                        onClick={() => setShowTrackArtist(v => !v)}
                        style={{
                          width: '40px', height: '22px', borderRadius: '11px',
                          background: showTrackArtist ? 'var(--accent)' : 'var(--bg-card)',
                          border: `1px solid ${showTrackArtist ? 'var(--accent)' : 'var(--border)'}`,
                          position: 'relative', cursor: 'pointer',
                          transition: 'all 0.25s cubic-bezier(0.4,0,0.2,1)',
                          boxShadow: showTrackArtist ? '0 0 10px var(--accent-glow)' : 'none',
                          flexShrink: 0
                        }}
                      >
                        <div style={{
                          position: 'absolute', top: '3px',
                          left: showTrackArtist ? '20px' : '3px',
                          width: '14px', height: '14px', borderRadius: '50%',
                          background: showTrackArtist ? (isLightAccent ? '#000' : '#fff') : 'var(--text-dim)',
                          transition: 'all 0.25s cubic-bezier(0.4,0,0.2,1)',
                          boxShadow: '0 1px 4px rgba(0,0,0,0.4)'
                        }} />
                      </div>
                    </div>
                  </div>

                  <div style={{ fontSize: '9px', fontWeight: 800, opacity: 0.3, letterSpacing: '0.1em', marginBottom: '14px', textTransform: 'uppercase' }}>{t('playlistIcons')}</div>

                  {/* Web URLs Icon Toggle */}
                  <div className="setting-row" style={{ marginBottom: '16px' }}>
                    <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
                      <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
                        <div style={{
                          width: '32px', height: '32px', borderRadius: '8px',
                          background: showWebUrlIcon ? 'var(--accent-glow)' : 'var(--bg-card)',
                          border: `1px solid ${showWebUrlIcon ? 'var(--accent)' : 'var(--border)'}`,
                          display: 'flex', alignItems: 'center', justifyContent: 'center',
                          transition: 'all 0.2s'
                        }}>
                          <Globe size={15} style={{ color: showWebUrlIcon ? 'var(--accent)' : 'var(--text-dim)' }} />
                        </div>
                        <div>
                          <div style={{ fontSize: '11px', fontWeight: 700, color: 'var(--text-main)' }}>{t('iconWebUrls')}</div>
                          <div style={{ fontSize: '9px', color: 'var(--text-dim)', marginTop: '1px' }}>{t('iconToggleHint')}</div>
                        </div>
                      </div>
                      {/* Toggle Switch */}
                      <div
                        onClick={() => setShowWebUrlIcon(v => !v)}
                        style={{
                          width: '40px', height: '22px', borderRadius: '11px',
                          background: showWebUrlIcon ? 'var(--accent)' : 'var(--bg-card)',
                          border: `1px solid ${showWebUrlIcon ? 'var(--accent)' : 'var(--border)'}`,
                          position: 'relative', cursor: 'pointer',
                          transition: 'all 0.25s cubic-bezier(0.4,0,0.2,1)',
                          boxShadow: showWebUrlIcon ? '0 0 10px var(--accent-glow)' : 'none',
                          flexShrink: 0
                        }}
                      >
                        <div style={{
                          position: 'absolute', top: '3px',
                          left: showWebUrlIcon ? '20px' : '3px',
                          width: '14px', height: '14px', borderRadius: '50%',
                          background: showWebUrlIcon ? (isLightAccent ? '#000' : '#fff') : 'var(--text-dim)',
                          transition: 'all 0.25s cubic-bezier(0.4,0,0.2,1)',
                          boxShadow: '0 1px 4px rgba(0,0,0,0.4)'
                        }} />
                      </div>
                    </div>
                  </div>

                  {/* Web Radios Icon Toggle */}
                  <div className="setting-row" style={{ marginBottom: '16px' }}>
                    <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
                      <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
                        <div style={{
                          width: '32px', height: '32px', borderRadius: '8px',
                          background: showWebRadiosIcon ? 'rgba(16,185,129,0.15)' : 'var(--bg-card)',
                          border: `1px solid ${showWebRadiosIcon ? '#10b981' : 'var(--border)'}`,
                          display: 'flex', alignItems: 'center', justifyContent: 'center',
                          transition: 'all 0.2s'
                        }}>
                          <Radio size={15} style={{ color: showWebRadiosIcon ? '#10b981' : 'var(--text-dim)' }} />
                        </div>
                        <div>
                          <div style={{ fontSize: '11px', fontWeight: 700, color: 'var(--text-main)' }}>{t('iconWebRadios')}</div>
                          <div style={{ fontSize: '9px', color: 'var(--text-dim)', marginTop: '1px' }}>{t('iconToggleHint')}</div>
                        </div>
                      </div>
                      {/* Toggle Switch */}
                      <div
                        onClick={() => setShowWebRadiosIcon(v => !v)}
                        style={{
                          width: '40px', height: '22px', borderRadius: '11px',
                          background: showWebRadiosIcon ? '#10b981' : 'var(--bg-card)',
                          border: `1px solid ${showWebRadiosIcon ? '#10b981' : 'var(--border)'}`,
                          position: 'relative', cursor: 'pointer',
                          transition: 'all 0.25s cubic-bezier(0.4,0,0.2,1)',
                          boxShadow: showWebRadiosIcon ? '0 0 10px rgba(16,185,129,0.35)' : 'none',
                          flexShrink: 0
                        }}
                      >
                        <div style={{
                          position: 'absolute', top: '3px',
                          left: showWebRadiosIcon ? '20px' : '3px',
                          width: '14px', height: '14px', borderRadius: '50%',
                          background: showWebRadiosIcon ? '#fff' : 'var(--text-dim)',
                          transition: 'all 0.25s cubic-bezier(0.4,0,0.2,1)',
                          boxShadow: '0 1px 4px rgba(0,0,0,0.4)'
                        }} />
                      </div>
                    </div>
                  </div>

                  {/* Jamendo Icon Toggle */}
                  <div className="setting-row" style={{ marginBottom: '16px' }}>
                    <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
                      <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
                        <div style={{
                          width: '32px', height: '32px', borderRadius: '8px',
                          background: showJamendoIcon ? 'var(--accent-glow)' : 'var(--bg-card)',
                          border: `1px solid ${showJamendoIcon ? 'var(--accent)' : 'var(--border)'}`,
                          display: 'flex', alignItems: 'center', justifyContent: 'center',
                          transition: 'all 0.2s'
                        }}>
                          <span style={{ fontSize: '9px', fontWeight: 900, color: showJamendoIcon ? 'var(--accent)' : 'var(--text-dim)', letterSpacing: '0.02em' }}>JAM</span>
                        </div>
                        <div>
                          <div style={{ fontSize: '11px', fontWeight: 700, color: 'var(--text-main)' }}>{t('iconJamendo')}</div>
                          <div style={{ fontSize: '9px', color: 'var(--text-dim)', marginTop: '1px' }}>{t('iconToggleHint')}</div>
                        </div>
                      </div>
                      {/* Toggle Switch */}
                      <div
                        onClick={() => setShowJamendoIcon(v => !v)}
                        style={{
                          width: '40px', height: '22px', borderRadius: '11px',
                          background: showJamendoIcon ? 'var(--accent)' : 'var(--bg-card)',
                          border: `1px solid ${showJamendoIcon ? 'var(--accent)' : 'var(--border)'}`,
                          position: 'relative', cursor: 'pointer',
                          transition: 'all 0.25s cubic-bezier(0.4,0,0.2,1)',
                          boxShadow: showJamendoIcon ? '0 0 10px var(--accent-glow)' : 'none',
                          flexShrink: 0
                        }}
                      >
                        <div style={{
                          position: 'absolute', top: '3px',
                          left: showJamendoIcon ? '20px' : '3px',
                          width: '14px', height: '14px', borderRadius: '50%',
                          background: showJamendoIcon ? (isLightAccent ? '#000' : '#fff') : 'var(--text-dim)',
                          transition: 'all 0.25s cubic-bezier(0.4,0,0.2,1)',
                          boxShadow: '0 1px 4px rgba(0,0,0,0.4)'
                        }} />
                      </div>
                    </div>
                  </div>

                  {/* Audius Icon Toggle */}
                  <div className="setting-row" style={{ marginBottom: '8px' }}>
                    <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
                      <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
                        <div style={{
                          width: '32px', height: '32px', borderRadius: '8px',
                          background: showAudiusIcon ? 'rgba(168,85,247,0.15)' : 'var(--bg-card)',
                          border: `1px solid ${showAudiusIcon ? '#a855f7' : 'var(--border)'}`,
                          display: 'flex', alignItems: 'center', justifyContent: 'center',
                          transition: 'all 0.2s'
                        }}>
                          <span style={{ fontSize: '9px', fontWeight: 900, color: showAudiusIcon ? '#a855f7' : 'var(--text-dim)', letterSpacing: '0.02em' }}>AUD</span>
                        </div>
                        <div>
                          <div style={{ fontSize: '11px', fontWeight: 700, color: 'var(--text-main)' }}>{t('iconAudius')}</div>
                          <div style={{ fontSize: '9px', color: 'var(--text-dim)', marginTop: '1px' }}>{t('iconToggleHint')}</div>
                        </div>
                      </div>
                      {/* Toggle Switch */}
                      <div
                        onClick={() => setShowAudiusIcon(v => !v)}
                        style={{
                          width: '40px', height: '22px', borderRadius: '11px',
                          background: showAudiusIcon ? '#a855f7' : 'var(--bg-card)',
                          border: `1px solid ${showAudiusIcon ? '#a855f7' : 'var(--border)'}`,
                          position: 'relative', cursor: 'pointer',
                          transition: 'all 0.25s cubic-bezier(0.4,0,0.2,1)',
                          boxShadow: showAudiusIcon ? '0 0 10px rgba(168,85,247,0.35)' : 'none',
                          flexShrink: 0
                        }}
                      >
                        <div style={{
                          position: 'absolute', top: '3px',
                          left: showAudiusIcon ? '20px' : '3px',
                          width: '14px', height: '14px', borderRadius: '50%',
                          background: showAudiusIcon ? '#fff' : 'var(--text-dim)',
                          transition: 'all 0.25s cubic-bezier(0.4,0,0.2,1)',
                          boxShadow: '0 1px 4px rgba(0,0,0,0.4)'
                        }} />
                      </div>
                    </div>
                  </div>

                  {/* Clock Icon Toggle */}
                  <div className="setting-row" style={{ marginBottom: '8px' }}>
                    <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
                      <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
                        <div style={{
                          width: '32px', height: '32px', borderRadius: '8px',
                          background: showClockIcon ? 'var(--accent-glow)' : 'var(--bg-card)',
                          border: `1px solid ${showClockIcon ? 'var(--accent)' : 'var(--border)'}`,
                          display: 'flex', alignItems: 'center', justifyContent: 'center',
                          transition: 'all 0.2s'
                        }}>
                          <Clock size={15} style={{ color: showClockIcon ? 'var(--accent)' : 'var(--text-dim)' }} />
                        </div>
                        <div>
                          <div style={{ fontSize: '11px', fontWeight: 700, color: 'var(--text-main)' }}>{t('iconClock')}</div>
                          <div style={{ fontSize: '9px', color: 'var(--text-dim)', marginTop: '1px' }}>{t('iconToggleHint')}</div>
                        </div>
                      </div>
                      {/* Toggle Switch */}
                      <div
                        onClick={() => setShowClockIcon(v => !v)}
                        style={{
                          width: '40px', height: '22px', borderRadius: '11px',
                          background: showClockIcon ? 'var(--accent)' : 'var(--bg-card)',
                          border: `1px solid ${showClockIcon ? 'var(--accent)' : 'var(--border)'}`,
                          position: 'relative', cursor: 'pointer',
                          transition: 'all 0.25s cubic-bezier(0.4,0,0.2,1)',
                          boxShadow: showClockIcon ? '0 0 10px var(--accent-glow)' : 'none',
                          flexShrink: 0
                        }}
                      >
                        <div style={{
                          position: 'absolute', top: '3px',
                          left: showClockIcon ? '20px' : '3px',
                          width: '14px', height: '14px', borderRadius: '50%',
                          background: showClockIcon ? (isLightAccent ? '#000' : '#fff') : 'var(--text-dim)',
                          transition: 'all 0.25s cubic-bezier(0.4,0,0.2,1)',
                          boxShadow: '0 1px 4px rgba(0,0,0,0.4)'
                        }} />
                      </div>
                    </div>
                  </div>
                </div>

                {/* Hotkeys Tab Removed - Now a standalone window */}
              </div>

              <div style={{ height: '1px', background: 'rgba(255,255,255,0.05)', margin: '12px 0' }} />
              <div style={{ fontSize: '9px', opacity: 0.2, textAlign: 'center', letterSpacing: '0.1em' }}>
                OA Player v{APP_VERSION}
              </div>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>

      {/* Jamendo Modal */}
      <AnimatePresence>
        {showJamendoModal && (
          <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} className="modal-overlay">
            <motion.div initial={{ scale: 0.9, y: 10 }} animate={{ scale: 1, y: 0 }} className="settings-modal glass" style={{ width: '520px', height: '600px', maxHeight: '85vh', display: 'flex', flexDirection: 'column', padding: '20px', gap: '0' }}>
              <div className="settings-header" style={{ flexShrink: 0, marginBottom: '16px' }}>
                <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                  <Music size={16} style={{ color: 'var(--accent)' }} />
                  <h2 style={{ fontSize: '13px', fontWeight: 800, letterSpacing: '0.05em' }}>{t('jamendoTitle').toUpperCase()}</h2>
                </div>
                <button onClick={() => setShowJamendoModal(false)} className="control-btn"><X size={16} /></button>
              </div>

              <div style={{ display: 'flex', gap: '4px', marginBottom: '12px', overflowX: 'auto', paddingBottom: '6px', flexShrink: 0, scrollbarWidth: 'none' }}>
                {[
                  { id: 'newest', label: t('newest') },
                  { id: 'popular', label: t('popular') },
                  { id: 'played', label: t('played') },
                  { id: 'genre', label: t('genres') },
                  { id: 'search', label: t('jamSearch') }
                ].map(tab => (
                  <button
                    key={tab.id}
                    onClick={() => setJamendoActiveTab(tab.id as any)}
                    style={{
                      padding: '6px 14px',
                      fontSize: '10px',
                      fontWeight: 700,
                      background: jamendoActiveTab === tab.id ? 'var(--accent)' : 'var(--bg-card)',
                      color: jamendoActiveTab === tab.id ? ('var(--text-on-accent)') : 'var(--text-main)',
                      border: '1px solid var(--border)',
                      borderRadius: '6px',
                      cursor: 'pointer',
                      whiteSpace: 'nowrap',
                      transition: 'all 0.2s',
                      flexShrink: 0
                    }}
                  >
                    {tab.label.toUpperCase()}
                  </button>
                ))}
              </div>

              {jamendoActiveTab === 'genre' && (
                <div style={{ display: 'flex', gap: '6px', flexWrap: 'wrap', marginBottom: '12px', padding: '8px', background: 'rgba(0,0,0,0.1)', borderRadius: '8px', flexShrink: 0 }}>
                  {GENRES.map(genre => (
                    <button
                      key={genre}
                      onClick={() => setSelectedGenre(genre)}
                      style={{
                        padding: '4px 8px',
                        fontSize: '9px',
                        fontWeight: 600,
                        background: selectedGenre === genre ? 'var(--accent-glow)' : 'transparent',
                        color: selectedGenre === genre ? 'var(--accent)' : 'var(--text-dim)',
                        border: `1px solid ${selectedGenre === genre ? 'var(--accent)' : 'transparent'}`,
                        borderRadius: '4px',
                        cursor: 'pointer'
                      }}
                    >
                      {genre}
                    </button>
                  ))}
                </div>
              )}

              {jamendoActiveTab === 'search' && (
                <div style={{ display: 'flex', gap: '8px', marginBottom: '12px', background: 'rgba(0,0,0,0.2)', padding: '8px', borderRadius: '8px', border: '1px solid var(--border)', flexShrink: 0 }}>
                  <Search size={14} style={{ opacity: 0.4, marginTop: '8px', marginLeft: '4px' }} />
                  <input
                    type="text"
                    placeholder="Search tracks, artists..."
                    value={jamendoSearchQuery}
                    onChange={(e) => setJamendoSearchQuery(e.target.value)}
                    style={{ flex: 1, background: 'transparent', border: 'none', color: 'var(--text-main)', fontSize: '11px', outline: 'none', padding: '8px 0' }}
                  />
                </div>
              )}

              <div style={{ flex: 1, overflowY: 'auto', paddingRight: '4px', minHeight: 0 }}>
                {jamendoLoading ? (
                  <div style={{ display: 'flex', justifyContent: 'center', alignItems: 'center', height: '200px', flexDirection: 'column', gap: '12px' }}>
                    <div className="loading-spinner" style={{ width: '30px', height: '30px', border: '3px solid var(--border)', borderTopColor: 'var(--accent)', borderRadius: '50%', animation: 'spin 1s linear infinite' }} />
                    <span style={{ fontSize: '10px', opacity: 0.5, fontWeight: 700 }}>{t('loading').toUpperCase()}</span>
                  </div>
                ) : (
                  <div style={{ display: 'flex', flexDirection: 'column', gap: '4px' }}>
                    {jamendoTracks.map(jt => {
                      const isPlayingJam = currentTrack.id === `jam-${jt.id}`;
                      return (
                        <div key={jt.id} className={`track-item ${isPlayingJam ? 'playing' : ''}`} style={{ background: isPlayingJam ? 'var(--accent-glow)' : 'rgba(255,255,255,0.02)', border: `1px solid ${isPlayingJam ? 'var(--accent)' : 'rgba(255,255,255,0.03)'}` }}>
                          <img src={jt.image} alt="" style={{ width: '32px', height: '32px', borderRadius: '4px', objectFit: 'cover', border: isPlayingJam ? '1px solid var(--accent)' : 'none' }} />
                          <div className="track-item-info">
                            <div className="track-item-title" style={{ fontSize: `${playlistFontSize}px`, color: isPlayingJam ? 'var(--accent)' : 'inherit' }}>{jt.name}</div>
                            <div className="track-item-artist" style={{ fontSize: `${playlistFontSize - 2}px`, color: isPlayingJam ? 'var(--accent)' : 'inherit', opacity: isPlayingJam ? 1 : 0.6 }}>{jt.artist_name}</div>
                          </div>
                          <div style={{ display: 'flex', gap: '4px' }}>
                            <motion.button
                              onClick={() => handlePlayJamendo(jt)}
                              className="secondary-btn"
                              title="Play Now"
                              animate={isPlayingJam && isPlaying ? { scale: [1, 1.15, 1], opacity: [1, 0.8, 1] } : { scale: 1, opacity: 1 }}
                              transition={{ repeat: Infinity, duration: 1.5, ease: "easeInOut" }}
                              style={{
                                width: '28px',
                                height: '28px',
                                background: isPlayingJam ? 'var(--accent)' : 'rgba(255,255,255,0.05)',
                                color: isPlayingJam ? 'var(--text-main)' : 'inherit',
                                boxShadow: isPlayingJam ? '0 0 10px var(--accent-glow)' : 'none'
                              }}
                            >
                              {isPlayingJam && isPlaying ? <Activity size={12} /> : <Play size={12} fill="currentColor" />}
                            </motion.button>
                            <button onClick={() => handleAddJamendo(jt)} className="secondary-btn" title={t('addToPlaylist')} style={{ width: '28px', height: '28px', background: 'rgba(255,255,255,0.05)' }}>
                              <Plus size={12} />
                            </button>
                          </div>
                        </div>
                      );
                    })}
                    {jamendoTracks.length === 0 && !jamendoLoading && (
                      <div style={{ textAlign: 'center', padding: '40px', opacity: 0.4, fontSize: '11px' }}>{t('noTracks')}</div>
                    )}
                  </div>
                )}
              </div>

              <div style={{ marginTop: '12px', fontSize: '8px', opacity: 0.3, textAlign: 'center' }}>
                {t('poweredBy').toUpperCase()}
              </div>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>

      {/* Web Radios Modal */}
      <AnimatePresence>
        {showRadiosModal && (
          <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} className="modal-overlay">
            <motion.div initial={{ scale: 0.9, y: 10 }} animate={{ scale: 1, y: 0 }} className="settings-modal glass" style={{ width: '480px', height: '600px', maxHeight: '90vh', display: 'flex', flexDirection: 'column', padding: '20px' }}>
              <div className="settings-header" style={{ flexShrink: 0, marginBottom: '16px' }}>
                <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                  <Radio size={16} style={{ color: '#10b981' }} />
                  <h2 style={{ fontSize: '13px', fontWeight: 800, letterSpacing: '0.05em' }}>{t('webRadios').toUpperCase()}</h2>
                </div>
                <button onClick={() => setShowRadiosModal(false)} className="control-btn"><X size={16} /></button>
              </div>

              <div style={{ display: 'flex', gap: '6px', flexWrap: 'wrap', marginBottom: '12px', padding: '8px', background: 'rgba(0,0,0,0.1)', borderRadius: '8px', flexShrink: 0, overflowY: 'auto', maxHeight: '80px', scrollbarWidth: 'none' }}>
                {radioGenres.map(genre => (
                  <button
                    key={genre}
                    onClick={() => setSelectedRadioGenre(genre)}
                    style={{
                      padding: '4px 8px',
                      fontSize: '9px',
                      fontWeight: 600,
                      background: selectedRadioGenre === genre ? 'rgba(16, 185, 129, 0.2)' : 'transparent',
                      color: selectedRadioGenre === genre ? '#10b981' : 'var(--text-dim)',
                      border: `1px solid ${selectedRadioGenre === genre ? '#10b981' : 'transparent'}`,
                      borderRadius: '4px',
                      cursor: 'pointer'
                    }}
                  >
                    {genre === 'All' ? t('all').toUpperCase() : genre}
                  </button>
                ))}
              </div>

              <div style={{ flex: 1, overflowY: 'auto', paddingRight: '4px', minHeight: 0 }}>
                <div style={{ display: 'flex', flexDirection: 'column', gap: '6px' }}>
                  {(radiosData as RadioData[])
                    .filter(r => selectedRadioGenre === 'All' || (r.genre && r.genre.split(',').map(g => g.trim()).includes(selectedRadioGenre)))
                    .map((radio, idx) => {
                      const isPlayingRadio = currentTrack.originalUrl === radio.url || currentTrack.url === radio.url;
                      return (
                        <div key={idx} className={`track-item ${isPlayingRadio ? 'playing' : ''}`} style={{ background: isPlayingRadio ? 'rgba(16, 185, 129, 0.1)' : 'rgba(255,255,255,0.02)', border: `1px solid ${isPlayingRadio ? '#10b981' : 'rgba(255,255,255,0.03)'}` }}>
                          <div style={{ width: '32px', height: '32px', borderRadius: '4px', background: '#10b981', display: 'flex', alignItems: 'center', justifyContent: 'center', color: 'var(--text-main)' }}>
                            <Radio size={16} />
                          </div>
                          <div className="track-item-info">
                            <div className="track-item-title" style={{ fontSize: `${playlistFontSize}px`, color: isPlayingRadio ? '#10b981' : 'inherit' }}>{radio.name}</div>
                            <div className="track-item-artist" style={{ fontSize: `${playlistFontSize - 2}px`, opacity: 0.6 }}>{radio.genre}</div>
                          </div>
                          <div style={{ display: 'flex', gap: '4px' }}>
                            <button
                              onClick={async () => {
                                if (isPlayingRadio) {
                                  togglePlay();
                                } else {
                                  const resolvedUrl = await window.ipcRenderer.invoke('resolve-radio-url', radio.url);
                                  const radioId = `radio-${Date.now()}-${Math.random().toString(36).substr(2, 9)}`;
                                  const tr: Track = { id: radioId, title: radio.name, artist: radio.genre, url: resolvedUrl, originalUrl: radio.url, duration: 'LIVE', image: radio.image || null, cover: radio.image || null };
                                  setPlaybackPlaylistId(activePlaylistId);
                                  setCurrentTrack(tr);
                                  playTrack(resolvedUrl);
                                }
                              }}
                              className="secondary-btn"
                              style={{ width: '28px', height: '28px', background: isPlayingRadio ? '#10b981' : 'rgba(255,255,255,0.05)', color: isPlayingRadio ? 'var(--text-main)' : 'inherit' }}
                            >
                              {isPlayingRadio && isPlaying ? <Activity size={12} /> : <Play size={12} fill="currentColor" />}
                            </button>
                            <button
                              onClick={async () => {
                                const resolvedUrl = await window.ipcRenderer.invoke('resolve-radio-url', radio.url);
                                const radioId = `radio-${Date.now()}-${Math.random().toString(36).substr(2, 9)}`;
                                const tr: Track = { id: radioId, title: radio.name, artist: radio.genre, url: resolvedUrl, originalUrl: radio.url, duration: 'LIVE', image: radio.image || null, cover: radio.image || null };
                                setTracks(prev => [...prev, tr]);
                              }}
                              className="secondary-btn"
                              title={t('addRadio')}
                              style={{ width: '28px', height: '28px', background: 'rgba(255,255,255,0.05)' }}
                            >
                              <Plus size={12} />
                            </button>
                          </div>
                        </div>
                      );
                    })}
                </div>
              </div>
              <div style={{ marginTop: '12px', fontSize: '8px', opacity: 0.3, textAlign: 'center' }}>
                EDIT RADIOS.JSON TO ADD YOUR OWN STATIONS
              </div>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>

      {/* DSP Window Blur Overlay (same pattern as settings modal) */}
      <AnimatePresence>
        {showDsp && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            className="modal-overlay"
            style={{ pointerEvents: 'none', background: 'rgba(0,0,0,0.3)' }}
          />
        )}
      </AnimatePresence>

      {/* About Modal */}
      <AnimatePresence>
        {showAbout && (
          <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} className="modal-overlay">
            <motion.div initial={{ scale: 0.9, y: 10 }} animate={{ scale: 1, y: 0 }} className="settings-modal glass" style={{ textAlign: 'center', padding: '24px', userSelect: 'none', WebkitUserSelect: 'none' }}>
              <img src={logo} alt="OA Player Logo" style={{ width: '80px', height: '80px', objectFit: 'contain', margin: '0 auto 16px', filter: 'drop-shadow(0 0 15px var(--accent-glow))' }} />

              <div>
                <h2 style={{ fontSize: '20px', fontWeight: 800, letterSpacing: '0.05em', marginBottom: '2px', color: 'var(--text-main)' }}>
                  OA Player
                </h2>
                <span style={{ fontSize: '11px', fontWeight: 500, letterSpacing: '0.08em', color: 'var(--text-main)', opacity: 0.65, textTransform: 'uppercase' }}>
                  PURE SOUND, CRYSTAL DESIGN
                </span>
              </div>

              <p style={{ fontSize: '10px', opacity: 0.5, textTransform: 'uppercase', letterSpacing: '0.2em', marginTop: '8px', marginBottom: '16px', color: 'var(--text-main)' }}>
                Version {APP_VERSION}
              </p>

              <div className="credits-container">
                <div className="credits-scroll">
                  <p className="credits-text"><strong>{t('aboutCredits1')}</strong></p>
                  <p className="credits-text">{t('aboutCredits2')}</p>
                  <p className="credits-text">{t('aboutCredits3')}</p>
                  <p className="credits-text">{t('aboutCredits4')}</p>
                  <p className="credits-text">{t('aboutCredits5')}</p>
                  <div style={{ height: '10px' }} />
                  <p className="credits-text" style={{ opacity: 0.7 }}>{t('aboutCredits6')}<br />{t('aboutCredits7')}</p>
                  {/* Empty space to allow scrolling completely out */}
                  <div style={{ height: '50px' }} />
                </div>
              </div>

              <p
                onClick={() => window.ipcRenderer.send('open-url', 'https://github.com/deenbee/oa-player')}
                style={{ fontSize: '10px', color: 'var(--accent)', cursor: 'pointer', fontWeight: 'bold', marginBottom: '8px', textDecoration: 'none' }}
              >
                Github
              </p>

              <p
                onClick={() => window.ipcRenderer.send('open-url', 'https://www.jamendo.com/artist/368880/danubio-rodriguez')}
                style={{ fontSize: '10px', color: 'var(--accent)', cursor: 'pointer', fontWeight: 'bold', marginBottom: '8px', textDecoration: 'none' }}
              >
                {t('aboutJamendo')}
              </p>

              <p
                onClick={() => setShowLicense(true)}
                style={{ fontSize: '10px', color: 'var(--accent)', cursor: 'pointer', fontWeight: 'bold', marginBottom: '16px', textDecoration: 'none' }}
              >
                LICENSE
              </p>

              <button
                onClick={() => window.ipcRenderer.send('open-url', 'https://www.paypal.com/paypalme/dnbstartrek')}
                className="secondary-btn"
                style={{
                  background: 'var(--bg-card)',
                  border: '1px solid var(--border)',
                  color: 'var(--text-main)',
                  padding: '10px 24px',
                  borderRadius: '8px',
                  fontWeight: '700',
                  cursor: 'pointer',
                  width: '100%',
                  fontSize: '11px',
                  marginBottom: '10px',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  gap: '8px'
                }}
              >
                {t('supportProject').toUpperCase()}
              </button>

              <button onClick={() => setShowAbout(false)} className="primary-btn" style={{ background: 'var(--accent)', border: 'none', color: 'var(--text-on-accent)', padding: '10px 24px', borderRadius: '8px', fontWeight: '800', cursor: 'pointer', width: '100%', fontSize: '12px', letterSpacing: '0.05em' }}>{t('close').toUpperCase()}</button>

              {showLicense && (
                <LicenseModal onClose={() => setShowLicense(false)} />
              )}
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>


      {/* Playlist Import Warning Modal */}
      <AnimatePresence>
        {showImportWarning && (
          <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} className="modal-overlay" style={{ zIndex: 10000 }}>
            <motion.div initial={{ scale: 0.9, y: 10 }} animate={{ scale: 1, y: 0 }} className="settings-modal glass" style={{ width: '320px', textAlign: 'center' }}>
              <AlertTriangle size={32} style={{ color: 'var(--accent)', margin: '0 auto 12px' }} />
              <h2 style={{ fontSize: '14px', fontWeight: 800, marginBottom: '8px' }}>{t('loadPlaylist').toUpperCase()}</h2>
              <p style={{ fontSize: '11px', opacity: 0.7, marginBottom: '20px', lineHeight: '1.5' }}>
                {t('loadPlaylistWarning')}
              </p>
              <div style={{ display: 'flex', flexDirection: 'column', gap: '8px' }}>
                <button onClick={() => handleConfirmImport(true)} className="primary-btn" style={{ background: 'var(--accent)', color: 'var(--text-on-accent)', border: 'none', padding: '10px', borderRadius: '6px', fontWeight: 'bold', fontSize: '11px', cursor: 'pointer' }}>{t('clearPlaylistAndLoad').toUpperCase()}</button>
                <button onClick={() => handleConfirmImport(false)} className="primary-btn" style={{ background: 'var(--bg-card)', color: 'var(--text-main)', border: '1px solid var(--border)', padding: '10px', borderRadius: '6px', fontWeight: 'bold', fontSize: '11px', cursor: 'pointer' }}>{t('appendToCurrent').toUpperCase()}</button>
                <button onClick={() => { setShowImportWarning(false); setPendingPlaylistPaths([]); }} className="primary-btn" style={{ background: 'transparent', color: 'var(--text-main)', border: 'none', padding: '10px', borderRadius: '6px', fontWeight: 'bold', fontSize: '11px', cursor: 'pointer', opacity: 0.7 }}>{t('cancel').toUpperCase()}</button>
              </div>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>

      {/* Info Modal */}
      <AnimatePresence>
        {showInfoModal && infoTrack && (
          <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} className="modal-overlay">
            <motion.div initial={{ scale: 0.9, y: 10 }} animate={{ scale: 1, y: 0 }} className="settings-modal glass" style={{ width: '340px', maxHeight: '90vh', overflowY: 'auto' }}>
              <div className="settings-header">
                <h2 style={{ fontSize: '13px', fontWeight: 800, letterSpacing: '0.05em' }}>{t('info').toUpperCase()}</h2>
                <button onClick={() => setShowInfoModal(false)} className="control-btn"><X size={16} /></button>
              </div>

              <div style={{ display: 'flex', justifyContent: 'center', marginBottom: '20px' }}>
                <div style={{ width: '200px', height: '200px', background: 'var(--bg-card)', borderRadius: '12px', border: '1px solid var(--border)', overflow: 'hidden', display: 'flex', alignItems: 'center', justifyContent: 'center', boxShadow: '0 8px 25px rgba(0,0,0,0.3)', position: 'relative' }}>
                  {(modalInfo?.image || infoTrack.image) ? (
                    <img src={modalInfo?.image || infoTrack.image} alt="" style={{ width: '100%', height: '100%', objectFit: 'cover' }} />
                  ) : (
                    <div style={{ textAlign: 'center' }}>
                      <Music size={40} style={{ color: 'var(--accent)', opacity: 0.3, marginBottom: '8px' }} />
                      <div style={{ fontSize: '24px', fontWeight: 900, color: 'var(--accent)', opacity: 0.5, letterSpacing: '0.05em' }}>
                        {infoTrack.url.split('.').pop()?.toUpperCase() || 'AUDIO'}
                      </div>
                    </div>
                  )}
                </div>
              </div>

              <div style={{ display: 'flex', flexDirection: 'column', gap: '14px' }}>
                <div className="info-field">
                  <span className="info-label">TITLE</span>
                  <div className="info-value">{modalInfo?.title || infoTrack.title}</div>
                </div>
                <div className="info-field">
                  <span className="info-label">ARTIST</span>
                  <div className="info-value">{modalInfo?.artist || infoTrack.artist}</div>
                </div>

                {modalInfo && (
                  <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '12px' }}>
                    <div className="info-field">
                      <span className="info-label">FORMAT</span>
                      <div className="info-value">{modalInfo.format}</div>
                    </div>
                    <div className="info-field">
                      <span className="info-label">ENCODING</span>
                      <div className="info-value">{modalInfo.vbr}</div>
                    </div>
                    <div className="info-field">
                      <span className="info-label">SAMPLE RATE</span>
                      <div className="info-value">{modalInfo.sampleRate} Hz</div>
                    </div>
                    <div className="info-field">
                      <span className="info-label">BITRATE</span>
                      <div className="info-value">{modalInfo.bitrate} kbps</div>
                    </div>
                    <div className="info-field">
                      <span className="info-label">SIZE</span>
                      <div className="info-value">{modalInfo.size} MB</div>
                    </div>
                    <div className="info-field">
                      <span className="info-label">YEAR</span>
                      <div className="info-value">{modalInfo.year}</div>
                    </div>
                    <div className="info-field">
                      <span className="info-label">GENRE</span>
                      <div className="info-value">{modalInfo.genre}</div>
                    </div>
                    <div className="info-field">
                      <span className="info-label">CHANNELS</span>
                      <div className="info-value">{modalInfo.channels}</div>
                    </div>
                    <div className="info-field">
                      <span className="info-label">BIT DEPTH</span>
                      <div className="info-value">{modalInfo.bitsPerSample}</div>
                    </div>
                    <div className="info-field">
                      <span className="info-label">AUDIO TYPE</span>
                      <div className="info-value" style={{ color: modalInfo.lossless === 'Lossless' ? 'var(--accent)' : 'inherit', fontWeight: modalInfo.lossless === 'Lossless' ? 'bold' : 'normal' }}>
                        {modalInfo.lossless}
                      </div>
                    </div>
                  </div>
                )}

                {modalInfo?.label && modalInfo.label !== 'N/A' && (
                  <div className="info-field">
                    <span className="info-label">LABEL</span>
                    <div className="info-value">{modalInfo.label}</div>
                  </div>
                )}

                <div className="info-field">
                  <span className="info-label">DURATION</span>
                  <div className="info-value">
                    {infoTrack.id === currentTrack.id && duration > 0
                      ? formatTime(duration)
                      : infoTrack.duration}
                  </div>
                </div>

                <div className="info-field">
                  <span className="info-label">FILE LOCATION</span>
                  <div className="info-value" style={{ wordBreak: 'break-all', fontSize: '9px', opacity: 0.5, lineHeight: '1.4' }}>{infoTrack.url}</div>
                </div>
              </div>
              <button
                onClick={() => setShowInfoModal(false)}
                className="primary-btn"
                style={{ width: '100%', marginTop: '20px', background: 'var(--accent)', border: 'none', color: 'var(--text-on-accent)', padding: '10px', borderRadius: '8px', fontWeight: '800', cursor: 'pointer', fontSize: '11px', letterSpacing: '0.05em' }}
              >
                CLOSE
              </button>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>

      {/* Tooltip */}
      <AnimatePresence>
        {tooltip && (
          <motion.div
            initial={{ opacity: 0, scale: 0.95 }}
            animate={{ opacity: 1, scale: 1 }}
            exit={{ opacity: 0, scale: 0.95 }}
            className="info-tooltip glass"
            style={{
              position: 'fixed',
              top: tooltip.y,
              left: tooltip.x,
              zIndex: 9999,
              padding: '16px',
              minWidth: '260px',
              borderRadius: '12px',
              fontSize: '11px',
              pointerEvents: 'none',
              border: '1px solid var(--border)',
              boxShadow: '0 10px 40px rgba(0,0,0,0.4)',
              background: 'var(--bg-main)',
              backdropFilter: 'blur(10px)'
            }}
          >
            <div style={{ fontWeight: 800, marginBottom: '10px', color: 'var(--accent)', fontSize: '10px', letterSpacing: '0.15em', borderBottom: '1px solid var(--border)', paddingBottom: '6px' }}>FILE METADATA</div>
            <div style={{ display: 'grid', gridTemplateColumns: 'auto 1fr', gap: '8px 24px', alignItems: 'center' }}>
              <span style={{ color: 'var(--text-dim)', fontWeight: 700 }}>Title</span> <span style={{ fontWeight: 600, color: 'var(--text-main)', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap', maxWidth: '180px' }} title={tooltip.info.title}>{tooltip.info.title}</span>
              <span style={{ color: 'var(--text-dim)', fontWeight: 700 }}>Artist</span> <span style={{ fontWeight: 600, color: 'var(--text-main)', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap', maxWidth: '180px' }} title={tooltip.info.artist}>{tooltip.info.artist}</span>
              <span style={{ color: 'var(--text-dim)', fontWeight: 700 }}>Year</span> <span style={{ fontWeight: 600, color: 'var(--text-main)' }}>{(!tooltip.info.year || tooltip.info.year === -1 || tooltip.info.year === 0) ? 'N/A' : tooltip.info.year}</span>
              <span style={{ color: 'var(--text-dim)', fontWeight: 700 }}>Label</span> <span style={{ fontWeight: 600, color: 'var(--text-main)', maxWidth: '180px', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }} title={tooltip.info.label}>{tooltip.info.label}</span>
              <div style={{ height: '1px', background: 'var(--border)', gridColumn: 'span 2', margin: '4px 0' }} />
              <span style={{ color: 'var(--text-dim)', fontWeight: 700 }}>Format</span> <span style={{ fontWeight: 600, color: 'var(--accent)' }}>{tooltip.info.format} <span style={{ opacity: 0.5, fontSize: '9px' }}>({tooltip.info.vbr})</span></span>
              <span style={{ color: 'var(--text-dim)', fontWeight: 700 }}>Size</span> <span style={{ fontWeight: 600, color: 'var(--text-main)' }}>{tooltip.info.size} MB</span>
              <span style={{ color: 'var(--text-dim)', fontWeight: 700 }}>Sample Rate</span> <span style={{ fontWeight: 600, color: 'var(--text-main)' }}>{tooltip.info.sampleRate.toLocaleString()} Hz</span>
              <span style={{ color: 'var(--text-dim)', fontWeight: 700 }}>Bitrate</span> <span style={{ fontWeight: 600, color: 'var(--text-main)' }}>{tooltip.info.bitrate} kbps</span>
            </div>
          </motion.div>
        )}
      </AnimatePresence>

      {/* Cleanup Notification */}
      <AnimatePresence>
        {showCleanupNotify && (
          <motion.div
            initial={{ opacity: 0, y: 50, scale: 0.9 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: 20, scale: 0.9 }}
            style={{
              position: 'fixed',
              bottom: '20px',
              left: '50%',
              transform: 'translateX(-50%)',
              zIndex: 10000,
              padding: '12px 20px',
              borderRadius: '12px',
              background: 'rgba(0,0,0,0.85)',
              backdropFilter: 'blur(10px)',
              border: '1px solid var(--accent)',
              boxShadow: '0 10px 30px rgba(0,0,0,0.5)',
              display: 'flex',
              alignItems: 'center',
              gap: '12px',
              maxWidth: '400px',
              pointerEvents: 'auto'
            }}
          >
            <AlertTriangle color="var(--accent)" size={20} />
            <div style={{ display: 'flex', flexDirection: 'column' }}>
              <span style={{ fontSize: '11px', fontWeight: 800, color: 'var(--accent)', letterSpacing: '0.05em' }}>{t('cleanupTitle').toUpperCase()}</span>
              <span style={{ fontSize: '9px', color: 'rgba(255,255,255,0.8)', lineHeight: '1.4' }}>{t('cleanupMessage')}</span>
            </div>
            <button onClick={() => setShowCleanupNotify(false)} className="control-btn" style={{ marginLeft: '10px' }}><X size={14} /></button>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  )
}

export default App
