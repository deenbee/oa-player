import React, { useEffect, useState, useRef, useMemo } from 'react';
import { useThemeSync } from '../hooks/useThemeSync';
import { motion } from 'framer-motion';
import { FolderOpen, X, ChevronRight, ChevronDown, HardDrive, Folder, CheckSquare, Square, RefreshCw } from 'lucide-react';
import { translations } from '../translations';

interface FSNode {
  name: string;
  path: string;
}

export default function FolderSelectorWindow() {
  const { isLight, isLightAccent } = useThemeSync();
  const [language, setLanguage] = useState(() => {
    const saved = localStorage.getItem('language');
    if (saved) return saved;
    const sysLang = window.navigator.language.split('-')[0];
    return translations[sysLang] ? sysLang : 'en';
  });

  const t = (key: keyof typeof translations['en']) => {
    return translations[language]?.[key] || translations['en']?.[key] || key;
  };

  const [drives, setDrives] = useState<FSNode[]>([]);
  const [expandedPaths, setExpandedPaths] = useState<Set<string>>(new Set());
  const [checkedPaths, setCheckedPaths] = useState<Set<string>>(new Set());
  const [foldersCache, setFoldersCache] = useState<Record<string, FSNode[]>>({});
  const [loadingPaths, setLoadingPaths] = useState<Set<string>>(new Set());

  useEffect(() => {
    const handleStorage = (e: StorageEvent) => {
      if (e.key === 'language' && e.newValue) setLanguage(e.newValue);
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

  // Load drives on start
  useEffect(() => {
    const loadDrives = async () => {
      try {
        const systemDrives = await window.electronAPI.getDrives();
        setDrives(systemDrives);
      } catch (err) {
        console.error('Failed to load drives:', err);
      }
    };
    loadDrives();
    
    // Resize the Electron window once shown
    window.ipcRenderer.send('resize-folder-selector', 480, 600);
  }, []);

  const handleToggleExpand = async (nodePath: string) => {
    const nextExpanded = new Set(expandedPaths);
    if (nextExpanded.has(nodePath)) {
      nextExpanded.delete(nodePath);
      setExpandedPaths(nextExpanded);
    } else {
      nextExpanded.add(nodePath);
      setExpandedPaths(nextExpanded);

      // If not in cache, load directories
      if (!foldersCache[nodePath]) {
        const nextLoading = new Set(loadingPaths);
        nextLoading.add(nodePath);
        setLoadingPaths(nextLoading);

        try {
          const subdirs = await window.electronAPI.readDirectories(nodePath);
          setFoldersCache(prev => ({
            ...prev,
            [nodePath]: subdirs
          }));
        } catch (err) {
          console.error('Failed to read subdirectories:', err);
        } finally {
          const finishedLoading = new Set(loadingPaths);
          finishedLoading.delete(nodePath);
          setLoadingPaths(finishedLoading);
        }
      }
    }
  };

  const handleToggleCheck = (nodePath: string) => {
    const nextChecked = new Set(checkedPaths);
    if (nextChecked.has(nodePath)) {
      nextChecked.delete(nodePath);
    } else {
      nextChecked.add(nodePath);
    }
    setCheckedPaths(nextChecked);
  };

  const handleLoadSelected = () => {
    // Filter out redundant checked child folders if parent is also checked
    const filteredChecked = Array.from(checkedPaths).filter(path => {
      for (const otherPath of checkedPaths) {
        if (otherPath !== path && path.startsWith(otherPath + (path.includes('/') ? '/' : '\\'))) {
          return false; // Skip child path
        }
      }
      return true;
    });

    if (filteredChecked.length > 0) {
      window.ipcRenderer.send('folder-selector-selected', filteredChecked);
    }
  };

  const handleCancel = () => {
    window.ipcRenderer.send('close-folder-selector');
  };

  const renderNode = (node: FSNode, depth: number) => {
    const isExpanded = expandedPaths.has(node.path);
    const isChecked = checkedPaths.has(node.path);
    const isLoading = loadingPaths.has(node.path);
    const children = foldersCache[node.path] || [];
    const isDrive = depth === 0;

    return (
      <div key={node.path} style={{ display: 'flex', flexDirection: 'column' }}>
        <div style={{
          display: 'flex',
          alignItems: 'center',
          padding: '4px 6px',
          paddingLeft: `${depth * 16 + 6}px`,
          borderRadius: '6px',
          cursor: 'pointer',
          userSelect: 'none',
          gap: '6px',
          background: 'transparent',
          transition: 'background 0.2s ease',
        }}
        className="folder-node-hover"
        onClick={() => handleToggleExpand(node.path)}
        >
          {/* Chevron expand arrow */}
          <div style={{
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            width: '18px',
            height: '18px',
            opacity: 0.6,
          }}>
            {isLoading ? (
              <RefreshCw size={12} className="animate-spin" style={{ color: 'var(--accent)' }} />
            ) : (
              <ChevronRight
                size={14}
                style={{
                  transform: isExpanded ? 'rotate(90deg)' : 'none',
                  transition: 'transform 0.15s ease',
                }}
              />
            )}
          </div>

          {/* Checkbox */}
          <div 
            style={{
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              color: isChecked ? 'var(--accent)' : 'var(--text-main)',
              opacity: isChecked ? 1 : 0.6,
              transition: 'all 0.15s ease',
            }}
            onClick={(e) => {
              e.stopPropagation();
              handleToggleCheck(node.path);
            }}
            title={t('selectFoldersPlaceholder')}
          >
            {isChecked ? (
              <CheckSquare size={15} style={{ fill: 'rgba(255,255,255,0.05)' }} />
            ) : (
              <Square size={15} />
            )}
          </div>

          {/* Icon (HardDrive or Folder) */}
          <div style={{ display: 'flex', alignItems: 'center', opacity: 0.8 }}>
            {isDrive ? (
              <HardDrive size={14} style={{ color: isChecked ? 'var(--accent)' : 'var(--text-main)' }} />
            ) : (
              <Folder size={14} style={{ color: isChecked ? 'var(--accent)' : 'var(--text-main)' }} />
            )}
          </div>

          {/* Name */}
          <span style={{
            fontSize: '11px',
            fontWeight: isChecked ? 700 : 500,
            color: isChecked ? 'var(--accent)' : 'var(--text-main)',
            overflow: 'hidden',
            textOverflow: 'ellipsis',
            whiteSpace: 'nowrap',
          }}>
            {node.name}
          </span>
        </div>

        {/* Child nodes */}
        {isExpanded && children.length > 0 && (
          <div style={{ display: 'flex', flexDirection: 'column' }}>
            {children.map(child => renderNode(child, depth + 1))}
          </div>
        )}
      </div>
    );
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
        initial={{ scale: 0.92, opacity: 0 }}
        animate={{ scale: 1, opacity: 1 }}
        className="settings-modal glass"
        style={{
          width: '100%',
          height: '100%',
          margin: 0,
          display: 'flex',
          flexDirection: 'column',
          position: 'relative',
          zIndex: 100,
          boxShadow: '0 8px 32px rgba(0, 0, 0, 0.25)',
          overflow: 'hidden'
        }}
      >
        {/* Header (Drag Zone) */}
        <div className="settings-header" style={{ WebkitAppRegion: 'drag', position: 'relative', zIndex: 50, userSelect: 'none', WebkitUserSelect: 'none' } as any}>
          <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
            <FolderOpen size={14} style={{ color: 'var(--accent)' }} />
            <h2 style={{ fontSize: '12px', fontWeight: 800, letterSpacing: '0.05em' }}>{t('selectFoldersTitle')}</h2>
          </div>
          <div style={{ display: 'flex', gap: '8px', WebkitAppRegion: 'no-drag' } as any}>
            <button onClick={handleCancel} className="control-btn"><X size={16} /></button>
          </div>
        </div>

        {/* Instructions */}
        <div style={{
          padding: '8px 16px',
          background: 'rgba(255, 255, 255, 0.01)',
          borderBottom: '1px solid rgba(255, 255, 255, 0.03)',
          fontSize: '10px',
          opacity: 0.6,
          fontWeight: 600,
        }}>
          {t('selectFoldersPlaceholder')}
        </div>

        {/* Tree Content */}
        <div style={{
          flex: 1,
          overflowY: 'auto',
          padding: '12px 14px',
          background: 'rgba(0,0,0,0.15)',
          display: 'flex',
          flexDirection: 'column',
          gap: '2px',
        }}
        className="playlist-scroll-container"
        >
          {drives.length > 0 ? (
            drives.map(drive => renderNode(drive, 0))
          ) : (
            <div style={{
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              height: '100%',
              fontSize: '11px',
              opacity: 0.4,
              fontWeight: 700,
              gap: '8px',
            }}>
              <RefreshCw size={14} className="animate-spin" />
              <span>{t('loading').toUpperCase()}</span>
            </div>
          )}
        </div>

        {/* Footer Actions */}
        <div style={{
          padding: '12px 16px',
          display: 'flex',
          justifyContent: 'space-between',
          alignItems: 'center',
          background: 'rgba(0,0,0,0.2)',
          borderTop: '1px solid rgba(255,255,255,0.03)',
          gap: '12px'
        }}>
          <button
            onClick={handleCancel}
            className="secondary-btn"
            style={{
              fontSize: '10px',
              padding: '6px 14px',
              borderRadius: '6px',
              background: 'rgba(255,255,255,0.03)',
              color: 'var(--text-main)',
              border: '1px solid rgba(255,255,255,0.05)',
              fontWeight: 700,
            }}
          >
            {t('cancel').toUpperCase()}
          </button>
          
          <button
            onClick={handleLoadSelected}
            disabled={checkedPaths.size === 0}
            className="secondary-btn"
            style={{
              fontSize: '10px',
              padding: '6px 16px',
              borderRadius: '6px',
              background: checkedPaths.size > 0 ? 'var(--accent)' : 'rgba(255,255,255,0.03)',
              color: checkedPaths.size > 0 ? 'var(--text-on-accent)' : 'var(--text-main)',
              border: 'none',
              fontWeight: 800,
              opacity: checkedPaths.size > 0 ? 1 : 0.4,
              cursor: checkedPaths.size > 0 ? 'pointer' : 'default',
              boxShadow: checkedPaths.size > 0 ? '0 0 12px var(--accent-glow)' : 'none',
            }}
          >
            {t('loadSelected').toUpperCase()} ({checkedPaths.size})
          </button>
        </div>
      </motion.div>
    </div>
  );
}
