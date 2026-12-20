import React, { useEffect, useState, useRef, useMemo } from 'react';
import { useThemeSync } from '../hooks/useThemeSync';
import { motion, AnimatePresence } from 'framer-motion';
import { Music, X, Search, Play, Plus, Activity } from 'lucide-react';
import { translations } from '../translations';
import { getTrendingTracks, searchTracks, getStreamUrl, AudiusTrack } from '../service/audius';

const AUDIUS_GENRES = ['All', 'Electronic', 'Rock', 'Hip-Hop', 'Rap', 'Pop', 'Jazz', 'Classical', 'Lofi', 'Ambient', 'Metal'];

export default function AudiusWindow() {
  const { isLight, isLightAccent } = useThemeSync();
  const [language, setLanguage] = useState(() => {
    const saved = localStorage.getItem('language');
    if (saved) return saved;
    const sysLang = window.navigator.language.split('-')[0];
    return translations[sysLang] ? sysLang : 'en';
  });

  const [currentTrack, setCurrentTrack] = useState(() => {
    const saved = localStorage.getItem('currentTrack');
    return saved ? JSON.parse(saved) : { id: '0' };
  });

  const [isPlaying, setIsPlaying] = useState(() => {
    return localStorage.getItem('isPlaying') === 'true';
  });

  // Local storage synchronization
  useEffect(() => {
    const handleStorage = (e: StorageEvent) => {
      if (e.key === 'language' && e.newValue) setLanguage(e.newValue);
      if (e.key === 'currentTrack' && e.newValue) setCurrentTrack(JSON.parse(e.newValue));
      if (e.key === 'isPlaying' && e.newValue) setIsPlaying(e.newValue === 'true');
    };
    window.addEventListener('storage', handleStorage);
    return () => window.removeEventListener('storage', handleStorage);
  }, []);


  useEffect(() => {
    const savedOpacity = localStorage.getItem('opacity');
    document.documentElement.style.setProperty('--bg-alpha', savedOpacity || '0.95');
    const handleOpacityStorage = (e: StorageEvent) => {
      if (e.key === 'opacity' && e.newValue) {
        document.documentElement.style.setProperty('--bg-alpha', e.newValue);
      }
    };
    window.addEventListener('storage', handleOpacityStorage);
    return () => window.removeEventListener('storage', handleOpacityStorage);
  }, []);

  // Window initialization size
  useEffect(() => {
    window.ipcRenderer.send('resize-audius', 520, 600);
  }, []);

  const t = (key: string) => {
    const dict: Record<string, Record<string, string>> = {
      en: {
        audiusTitle: "Audius Music",
        trending: "Trending",
        search: "Search",
        searchPlaceholder: "Search tracks on Audius...",
        genres: "Genres",
        loading: "Loading...",
        noTracks: "No tracks found.",
        addToPlaylist: "Add to Playlist",
        playNow: "Play Now"
      },
      es: {
        audiusTitle: "Música Audius",
        trending: "Tendencias",
        search: "Búsqueda",
        searchPlaceholder: "Buscar pistas en Audius...",
        genres: "Géneros",
        loading: "Cargando...",
        noTracks: "No se encontraron pistas.",
        addToPlaylist: "Agregar a la lista",
        playNow: "Reproducir ahora"
      },
      pt: {
        audiusTitle: "Música Audius",
        trending: "Tendências",
        search: "Busca",
        searchPlaceholder: "Buscar faixas no Audius...",
        genres: "Gêneros",
        loading: "Carregando...",
        noTracks: "Nenhuma faixa encontrada.",
        addToPlaylist: "Adicionar à lista",
        playNow: "Reproduzir agora"
      },
      fr: {
        audiusTitle: "Musique Audius",
        trending: "Tendances",
        search: "Recherche",
        searchPlaceholder: "Rechercher sur Audius...",
        genres: "Genres",
        loading: "Chargement...",
        noTracks: "Aucune piste trouvée.",
        addToPlaylist: "Ajouter à la liste",
        playNow: "Écouter maintenant"
      },
      it: {
        audiusTitle: "Musica Audius",
        trending: "Tendenze",
        search: "Ricerca",
        searchPlaceholder: "Cerca tracce su Audius...",
        genres: "Generi",
        loading: "Caricamento...",
        noTracks: "Nessuna traccia trovata.",
        addToPlaylist: "Aggiungi alla playlist",
        playNow: "Riproduci ora"
      },
      de: {
        audiusTitle: "Audius Musik",
        trending: "Trends",
        search: "Suche",
        searchPlaceholder: "Titel auf Audius suchen...",
        genres: "Genres",
        loading: "Laden...",
        noTracks: "Keine Titel gefunden.",
        addToPlaylist: "Zur Playlist hinzufügen",
        playNow: "Jetzt abspielen"
      },
      ru: {
        audiusTitle: "Музыка Audius",
        trending: "В тренде",
        search: "Поиск",
        searchPlaceholder: "Поиск треков на Audius...",
        genres: "Жанры",
        loading: "Загрузка...",
        noTracks: "Треки не найдены.",
        addToPlaylist: "Добавить в плейлист",
        playNow: "Воспроизвести"
      }
    };
    return dict[language]?.[key] || dict['en']?.[key] || key;
  };

  // Audius state management
  const [activeTab, setActiveTab] = useState<'trending' | 'search'>('trending');
  const [selectedGenre, setSelectedGenre] = useState('All');
  const [searchQuery, setSearchQuery] = useState('');
  const [tracks, setTracks] = useState<AudiusTrack[]>([]);
  const [loading, setLoading] = useState(false);

  // Fetch trending or search tracks
  useEffect(() => {
    if (activeTab === 'search') return;

    const fetchTrending = async () => {
      setLoading(true);
      try {
        const results = await getTrendingTracks(selectedGenre);
        setTracks(results);
      } catch (err) {
        console.error('Failed to fetch trending tracks:', err);
      } finally {
        setLoading(false);
      }
    };

    fetchTrending();
  }, [activeTab, selectedGenre]);

  const handleSearchSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!searchQuery.trim()) return;

    setLoading(true);
    try {
      const results = await searchTracks(searchQuery);
      setTracks(results);
    } catch (err) {
      console.error('Failed to search tracks:', err);
    } finally {
      setLoading(false);
    }
  };

  // Play and Add Track IPC helpers
  const handlePlayTrack = async (track: AudiusTrack) => {
    try {
      setLoading(true);
      const streamUrl = await getStreamUrl(track.id);
      const formattedTrack = {
        id: `audius-${track.id}-${Date.now()}`,
        title: track.title,
        artist: track.artist,
        duration: formatTime(track.duration),
        url: streamUrl,
        cover: track.cover_art || undefined
      };
      window.ipcRenderer.send('play-audius-track', formattedTrack);
    } catch (err) {
      console.error('Failed to stream track:', err);
    } finally {
      setLoading(false);
    }
  };

  const handleAddTrack = async (track: AudiusTrack) => {
    try {
      setLoading(true);
      const streamUrl = await getStreamUrl(track.id);
      const formattedTrack = {
        id: `audius-${track.id}-${Date.now()}`,
        title: track.title,
        artist: track.artist,
        duration: formatTime(track.duration),
        url: streamUrl,
        cover: track.cover_art || undefined
      };
      window.ipcRenderer.send('add-audius-track', formattedTrack);
    } catch (err) {
      console.error('Failed to stream track:', err);
    } finally {
      setLoading(false);
    }
  };

  const formatTime = (seconds: number): string => {
    if (isNaN(seconds) || seconds < 0) return '0:00';
    const m = Math.floor(seconds / 60);
    const s = Math.floor(seconds % 60);
    return `${m}:${s < 10 ? '0' : ''}${s}`;
  };

  return (
    <div style={{
      background: 'transparent',
      display: 'flex',
      alignItems: 'center',
      justifyContent: 'center',
      height: '100vh',
      width: '100vw',
      padding: '20px',
      overflow: 'hidden',
      boxSizing: 'border-box'
    }}>
      <motion.div
        initial={{ scale: 0.9, opacity: 0 }}
        animate={{ scale: 1, opacity: 1 }}
        className="settings-modal glass"
        style={{
          width: '520px',
          height: '560px',
          margin: 0,
          display: 'flex',
          flexDirection: 'column',
          position: 'relative',
          zIndex: 100,
          boxShadow: '0 8px 32px rgba(0, 0, 0, 0.20)',
          overflow: 'hidden',
          padding: '20px',
          gap: '0'
        }}
      >
        {/* Title Drag Bar */}
        <div className="settings-header" style={{ WebkitAppRegion: 'drag', flexShrink: 0, marginBottom: '16px', position: 'relative', zIndex: 50, userSelect: 'none', WebkitUserSelect: 'none' } as any}>
          <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
            <Music size={16} style={{ color: 'var(--accent)' }} />
            <h2 style={{ fontSize: '13px', fontWeight: 800, letterSpacing: '0.05em' }}>{t('audiusTitle').toUpperCase()}</h2>
          </div>
          <div style={{ display: 'flex', gap: '8px', WebkitAppRegion: 'no-drag' } as any}>
            <button onClick={() => window.ipcRenderer.send('close-audius')} className="control-btn"><X size={16} /></button>
          </div>
        </div>

        {/* Tab Selection */}
        <div style={{ display: 'flex', gap: '4px', marginBottom: '12px', flexShrink: 0 }}>
          {[
            { id: 'trending', label: t('trending') },
            { id: 'search', label: t('search') }
          ].map(tab => (
            <button
              key={tab.id}
              onClick={() => setActiveTab(tab.id as any)}
              style={{
                padding: '6px 14px',
                fontSize: '10px',
                fontWeight: 700,
                background: activeTab === tab.id ? 'var(--accent)' : 'var(--bg-card)',
                color: activeTab === tab.id ? 'var(--text-on-accent)' : 'var(--text-main)',
                border: '1px solid var(--border)',
                borderRadius: '6px',
                cursor: 'pointer',
                flex: 1,
                textAlign: 'center',
                textTransform: 'uppercase',
                transition: 'all 0.2s',
                boxShadow: activeTab === tab.id ? '0 0 8px var(--accent-glow)' : 'none'
              }}
            >
              {tab.label}
            </button>
          ))}
        </div>

        {/* Dynamic Filters */}
        <div style={{ flexShrink: 0, marginBottom: '12px' }}>
          {activeTab === 'trending' ? (
            <div style={{
              display: 'flex',
              gap: '5px',
              flexWrap: 'wrap',
              marginBottom: '4px',
              padding: '6px 8px',
              background: 'rgba(0,0,0,0.1)',
              borderRadius: '8px',
              overflowY: 'auto',
              maxHeight: '75px',
              scrollbarWidth: 'none'
            }}>
              {AUDIUS_GENRES.map(genre => (
                <button
                  key={genre}
                  onClick={() => setSelectedGenre(genre)}
                  style={{
                    padding: '3px 8px',
                    fontSize: '8.5px',
                    fontWeight: 600,
                    borderRadius: '4px',
                    border: `1px solid ${selectedGenre === genre ? 'var(--accent)' : 'transparent'}`,
                    cursor: 'pointer',
                    background: selectedGenre === genre ? 'var(--accent-glow)' : 'transparent',
                    color: selectedGenre === genre ? 'var(--accent)' : 'var(--text-dim)',
                    transition: 'all 0.15s',
                    whiteSpace: 'nowrap'
                  }}
                >
                  {genre === 'All' ? t('all').toUpperCase() : genre.toUpperCase()}
                </button>
              ))}
            </div>
          ) : (
            <form onSubmit={handleSearchSubmit} style={{ display: 'flex', gap: '6px', background: 'rgba(0,0,0,0.2)', padding: '4px 8px', borderRadius: '8px', border: '1px solid var(--border)', alignItems: 'center' }}>
              <Search size={12} style={{ opacity: 0.4 }} />
              <input
                type="text"
                placeholder={t('searchPlaceholder')}
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                style={{ flex: 1, background: 'transparent', border: 'none', color: 'var(--text-main)', fontSize: '11px', outline: 'none', padding: '8px 0' }}
              />
            </form>
          )}
        </div>

        {/* Scrollable Track list */}
        <div style={{ flex: 1, overflowY: 'auto', paddingRight: '4px', minHeight: 0 }}>
          {loading ? (
            <div style={{ display: 'flex', justifyContent: 'center', alignItems: 'center', height: '200px', flexDirection: 'column', gap: '12px' }}>
              <div className="loading-spinner" style={{ width: '30px', height: '30px', border: '3px solid var(--border)', borderTopColor: 'var(--accent)', borderRadius: '50%', animation: 'spin 1s linear infinite' }} />
              <span style={{ fontSize: '10px', opacity: 0.5, fontWeight: 700 }}>{t('loading').toUpperCase()}</span>
            </div>
          ) : (
            <div style={{ display: 'flex', flexDirection: 'column', gap: '4px' }}>
              {tracks.map(track => {
                // Check if current track playing in main app matches this track ID
                const isPlayingAudius = currentTrack && currentTrack.id && currentTrack.id.startsWith(`audius-${track.id}`);
                return (
                  <div
                    key={track.id}
                    className={`track-item ${isPlayingAudius ? 'playing' : ''}`}
                    style={{
                      background: isPlayingAudius ? 'var(--accent-glow)' : 'rgba(255,255,255,0.02)',
                      border: `1px solid ${isPlayingAudius ? 'var(--accent)' : 'rgba(255,255,255,0.03)'}`,
                      display: 'flex',
                      alignItems: 'center',
                      padding: '6px 8px',
                      borderRadius: '6px',
                      gap: '8px',
                      transition: 'all 0.2s'
                    }}
                  >
                    {track.cover_art ? (
                      <img src={track.cover_art} alt="" style={{ width: '32px', height: '32px', borderRadius: '4px', objectFit: 'cover', border: isPlayingAudius ? '1px solid var(--accent)' : 'none' }} />
                    ) : (
                      <div style={{ width: '32px', height: '32px', borderRadius: '4px', background: 'rgba(255,255,255,0.05)', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
                        <Music size={14} style={{ opacity: 0.3 }} />
                      </div>
                    )}

                    <div style={{ flex: 1, minWidth: 0 }}>
                      <div style={{ fontSize: '11px', fontWeight: 700, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap', color: isPlayingAudius ? 'var(--accent)' : 'inherit' }}>{track.title}</div>
                      <div style={{ fontSize: '9px', opacity: isPlayingAudius ? 1 : 0.6, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap', color: isPlayingAudius ? 'var(--accent)' : 'inherit', marginTop: '1px' }}>{track.artist}</div>
                    </div>

                    <div style={{ display: 'flex', gap: '4px', alignItems: 'center', flexShrink: 0 }}>
                      <span style={{ fontSize: '9px', opacity: 0.4, marginRight: '4px' }}>{formatTime(track.duration)}</span>

                      <button
                        onClick={() => handlePlayTrack(track)}
                        className="secondary-btn"
                        title={t('playNow')}
                        style={{
                          width: '28px',
                          height: '28px',
                          background: isPlayingAudius ? 'var(--accent)' : 'rgba(255,255,255,0.05)',
                          color: isPlayingAudius ? 'var(--text-main)' : 'inherit',
                          boxShadow: isPlayingAudius ? '0 0 10px var(--accent-glow)' : 'none',
                          border: 'none',
                          borderRadius: '4px',
                          cursor: 'pointer',
                          display: 'flex',
                          alignItems: 'center',
                          justifyContent: 'center'
                        }}
                      >
                        {isPlayingAudius && isPlaying ? <Activity size={12} /> : <Play size={12} fill="currentColor" />}
                      </button>

                      <button
                        onClick={() => handleAddTrack(track)}
                        className="secondary-btn"
                        title={t('addToPlaylist')}
                        style={{
                          width: '28px',
                          height: '28px',
                          background: 'rgba(255,255,255,0.05)',
                          border: 'none',
                          borderRadius: '4px',
                          cursor: 'pointer',
                          display: 'flex',
                          alignItems: 'center',
                          justifyContent: 'center'
                        }}
                      >
                        <Plus size={12} />
                      </button>
                    </div>
                  </div>
                );
              })}
              {tracks.length === 0 && !loading && (
                <div style={{ textAlign: 'center', padding: '40px', opacity: 0.4, fontSize: '11px' }}>{t('noTracks')}</div>
              )}
            </div>
          )}
        </div>

        {/* Footer */}
        <div style={{ marginTop: '12px', fontSize: '8px', opacity: 0.3, textAlign: 'center', flexShrink: 0 }}>
          {`Powered by Audius Open API`.toUpperCase()}
        </div>
      </motion.div>
    </div>
  );
}
