import { contextBridge, ipcRenderer } from 'electron'

contextBridge.exposeInMainWorld('ipcRenderer', {

  on(channel: string, listener: (...args: any[]) => void) {
    const wrappedListener = (_event: any, ...args: any[]) => listener(...args)
    ipcRenderer.on(channel, wrappedListener)
    return () => ipcRenderer.removeListener(channel, wrappedListener)
  },
  send(...args: Parameters<typeof ipcRenderer.send>) {
    const [channel, ...omit] = args
    return ipcRenderer.send(channel, ...omit)
  },
  invoke(...args: Parameters<typeof ipcRenderer.invoke>) {
    const [channel, ...omit] = args
    return ipcRenderer.invoke(channel, ...omit)
  },
})

// Expose dialog triggers
contextBridge.exposeInMainWorld('electronAPI', {
  openFiles: () => ipcRenderer.invoke('open-file-dialog'),
  openFolder: () => ipcRenderer.invoke('open-folder-dialog'),
  getCover: (path: string, includeEmbedded = true) => ipcRenderer.invoke('get-cover', path, includeEmbedded),
  getFileInfo: (path: string, includeImage = true) => ipcRenderer.invoke('get-file-info', path, includeImage),
  resizeWindow: (width: number, height: number) => ipcRenderer.send('window-resize', width, height),
  updateWindowMode: (mode: 'horiz-list' | 'horiz-no-list' | 'vert-list' | 'vert-no-list') => ipcRenderer.send('update-window-mode', mode),
  savePlaylist: (tracks: string, defaultName?: string) => ipcRenderer.invoke('save-playlist-dialog', tracks, defaultName),
  loadPlaylist: () => ipcRenderer.invoke('load-playlist-dialog'),
  getDrives: () => ipcRenderer.invoke('get-drives'),
  readDirectories: (dirPath: string) => ipcRenderer.invoke('read-directories', dirPath),
  scanFoldersRecursive: (folders: string[]) => ipcRenderer.invoke('scan-folders-recursive', folders),
  readLicense: () => ipcRenderer.invoke('read-license'),
})
