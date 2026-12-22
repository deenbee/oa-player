import { app, BrowserWindow, ipcMain, dialog, protocol, net, shell, Tray, Menu, nativeImage, session } from 'electron'
import path from 'node:path'
import fs from 'node:fs'
import fsp from 'node:fs/promises'
import { execFile } from 'node:child_process'
import { promisify } from 'node:util'
import { pathToFileURL } from 'node:url'
import { Readable } from 'node:stream'
import * as mm from 'music-metadata'

const execFileAsync = promisify(execFile)


const DIST = path.join(__dirname, '../dist')
const VITE_PUBLIC = app.isPackaged ? DIST : path.join(DIST, '../public')

process.env.DIST = DIST
process.env.VITE_PUBLIC = VITE_PUBLIC

if (process.platform === 'linux') {
  app.setName('OA Player')
}
app.setAppUserModelId('com.softwalk.oaplayer')


process.on('uncaughtException', (err) => {
  console.error('Uncaught Exception:', err);
});

// Register custom protocol
protocol.registerSchemesAsPrivileged([
  {
    scheme: 'media',
    privileges: {
      bypassCSP: true,
      stream: true,
      secure: true,
      supportFetchAPI: true,
      corsEnabled: true
    }
  },
  {
    scheme: 'audius',
    privileges: {
      bypassCSP: true,
      stream: true,
      secure: true,
      supportFetchAPI: true,
      corsEnabled: true
    }
  }
])

if (process.platform === 'linux') {
  app.commandLine.appendSwitch('enable-transparent-visuals');
  app.disableHardwareAcceleration();
  if (process.env.SNAP) {
    app.commandLine.appendSwitch('no-sandbox');
    app.commandLine.appendSwitch('use-gl', 'angle');
    app.commandLine.appendSwitch('use-angle', 'swiftshader');
    // Forzar X11 en Snap para evitar crashes con Wayland y los drivers de Mesa
    app.commandLine.appendSwitch('ozone-platform', 'x11');
  }
}


ipcMain.handle('read-license', async () => {
  try {
    let licensePath = ''

    if (app.isPackaged) {
      // Snap / build final
      licensePath = path.join(process.resourcesPath, 'LICENSE.txt')
    } else {
      // Desarrollo
      licensePath = path.join(app.getAppPath(), 'LICENSE.txt')
    }

    return await fs.promises.readFile(licensePath, 'utf8')
  } catch (err) {
    console.error('License read error:', err)
    return 'Could not load license file.'
  }
})


let win: BrowserWindow | null
let splashWin: BrowserWindow | null = null
let eqWin: BrowserWindow | null = null
let naturalDynamicsWin: BrowserWindow | null = null
let highsExciterWin: BrowserWindow | null = null
let limiterWin: BrowserWindow | null = null
let digitalToReelWin: BrowserWindow | null = null
let oaNatureWin: BrowserWindow | null = null
let lastPeakState: 'off' | 'green' | 'orange' | 'red' = 'off'
let agcWin: BrowserWindow | null = null
let reverbWin: BrowserWindow | null = null
let advancedBassWin: BrowserWindow | null = null
let advancedStereoWin: BrowserWindow | null = null
let hotkeysWin: BrowserWindow | null = null
let audiusWin: BrowserWindow | null = null
let folderSelectorWin: BrowserWindow | null = null
let clockWin: BrowserWindow | null = null
let dspWin: BrowserWindow | null = null
let externalPlaylistWin: BrowserWindow | null = null
let visualizerWin: BrowserWindow | null = null
let tray: Tray | null = null
let lastBounds: any = null
let lastMode: 'horiz-list' | 'horiz-no-list' | 'vert-list' | 'vert-no-list' = 'horiz-list';
let isMiniMode = false;
let isRestoring = false;

const HORIZ_WIDTH = 860;
const HORIZ_HEIGHT = 600;
const HORIZ_NO_LIST_WIDTH = 540;
const HORIZ_NO_LIST_HEIGHT = 600;

const VERT_WIDTH = 540;
const VERT_HEIGHT = 700;
const VERT_NO_LIST_WIDTH = 540;
const VERT_NO_LIST_HEIGHT = 276;

const MINI_WIDTH = 320;
const MINI_HEIGHT = 140;

const EXTERNAL_PLAYLIST_DEFAULT_WIDTH = 1160;
const EXTERNAL_PLAYLIST_DEFAULT_HEIGHT = 780;
const EXTERNAL_PLAYLIST_MIN_WIDTH = 1000;
const EXTERNAL_PLAYLIST_MIN_HEIGHT = 600;

const VISUALIZER_DEFAULT_WIDTH = 760;
const VISUALIZER_DEFAULT_HEIGHT = 507;
const VISUALIZER_MIN_WIDTH = 480;
const VISUALIZER_MIN_HEIGHT = 360;

// ── Window Snapping (magnetic edges) ──────────────────────────────────────────
const SNAP_THRESHOLD = 15;   // px from edge to trigger snap
const UNSNAP_THRESHOLD = 50; // px away from edge needed to release snap
let snapEnabled = true;      // default on; toggled via IPC
let snappedEdges = { left: false, right: false, top: false, bottom: false };
// ──────────────────────────────────────────────────────────────────────────────

// Helper: send an IPC message to all relevant windows (main + dsp + visualizer)
function notifyAllWindows(channel: string, ...args: any[]) {
  if (win && !win.isDestroyed()) {
    win.webContents.send(channel, ...args);
  }
  if (dspWin && !dspWin.isDestroyed()) {
    dspWin.webContents.send(channel, ...args);
  }
  if (visualizerWin && !visualizerWin.isDestroyed()) {
    visualizerWin.webContents.send(channel, ...args);
  }
}

function createSplash() {
  // Resolve icon path for splash
  let iconPath = '';
  const iconCandidates = [
    path.join(app.getAppPath(), 'build', 'icon.png'),
    path.resolve(__dirname, '..', 'build', 'icon.png'),
    path.join(process.cwd(), 'build', 'icon.png'),
  ];
  for (const p of iconCandidates) {
    if (fs.existsSync(p)) {
      iconPath = p;
      break;
    }
  }

  splashWin = new BrowserWindow({
    width: 400,
    height: 400,
    frame: false,
    transparent: true,
    resizable: false,
    center: true,
    show: false,
    alwaysOnTop: true,
    webPreferences: {
      contextIsolation: true,
      nodeIntegration: false,
      webSecurity: false,
    },
  });

  const splashPath = path.join(VITE_PUBLIC, 'splash.html');
  splashWin.loadFile(splashPath, { query: { icon: iconPath } });

  splashWin.once('ready-to-show', () => {
    splashWin?.show();
  });

  splashWin.on('closed', () => {
    splashWin = null;
  });
}

function createWindow() {
  const iconFileName = process.platform === 'win32' ? 'icon.ico' : 'icon_512px.png';
  let iconPath = path.join(app.getAppPath(), 'build', iconFileName);

  if (!fs.existsSync(iconPath)) {
    // Try relative to __dirname (dist-electron)
    iconPath = path.resolve(__dirname, '..', 'build', iconFileName);
  }

  if (!fs.existsSync(iconPath)) {
    // Try CWD (current working directory) - common in dev
    iconPath = path.join(process.cwd(), 'build', iconFileName);
  }

  const windowIcon = fs.existsSync(iconPath) ? nativeImage.createFromPath(iconPath) : undefined;

  win = new BrowserWindow({
    width: HORIZ_WIDTH,
    height: HORIZ_HEIGHT,
    minWidth: MINI_WIDTH,
    minHeight: MINI_HEIGHT,
    frame: false,
    show: false,
    transparent: true,
    icon: windowIcon,
    title: 'OA Player',
    webPreferences: {
      preload: path.join(__dirname, 'preload.js'),
      webSecurity: false,
      contextIsolation: true,
      nodeIntegration: false,
      // The detached playlist stays above this window; keep the renderer that
      // owns the audio engine active while it is occluded behind it.
      backgroundThrottling: false,
    },
  })

  if (windowIcon) {
    win.setIcon(windowIcon);
  }

  // Disable default menu (which includes F11 Fullscreen and F12 DevTools) to avoid interfering with our frameless app
  Menu.setApplicationMenu(null);


  win.once('ready-to-show', () => {
    lastBounds = win?.getBounds();
  });

  // THE FINAL SOLUTION FOR WINDOWS PATHS
  protocol.handle('media', async (request) => {
    try {
      const rawPath = request.url.slice(6)
      let decodedPath = decodeURIComponent(rawPath)

      // Normalize Windows drive paths (e.g. "//C:/path" or "///C:/path" to "C:/path")
      if (process.platform === 'win32') {
        decodedPath = decodedPath.replace(/^\/+/g, '')
      }

      const absolutePath = path.normalize(decodedPath)

      if (!fs.existsSync(absolutePath)) {
        console.error('[OpenAimp] File Not Found at:', absolutePath)
        return new Response('File Not Found', { status: 404 })
      }

      const stats = fs.statSync(absolutePath)
      const range = request.headers.get('range')
      if (range) {
        const match = /^bytes=(\d*)-(\d*)$/i.exec(range)
        if (match) {
          const start = match[1] ? parseInt(match[1], 10) : 0
          const end = match[2] ? parseInt(match[2], 10) : stats.size - 1
          const safeStart = Math.max(0, Math.min(start, stats.size - 1))
          const safeEnd = Math.max(safeStart, Math.min(end, stats.size - 1))
          const ext = path.extname(absolutePath).toLowerCase()
          const mimeType =
            ext === '.flac' ? 'audio/flac' :
              ext === '.mp3' ? 'audio/mpeg' :
                ext === '.wav' ? 'audio/wav' :
                  ext === '.ogg' ? 'audio/ogg' :
                    ext === '.m4a' || ext === '.mp4' ? 'audio/mp4' :
                      ext === '.jpg' || ext === '.jpeg' ? 'image/jpeg' :
                        ext === '.png' ? 'image/png' :
                          'application/octet-stream'

          const stream = fs.createReadStream(absolutePath, { start: safeStart, end: safeEnd })
          return new Response(Readable.toWeb(stream) as any, {
            status: 206,
            headers: {
              'Content-Type': mimeType,
              'Content-Length': String(safeEnd - safeStart + 1),
              'Content-Range': `bytes ${safeStart}-${safeEnd}/${stats.size}`,
              'Accept-Ranges': 'bytes',
              'Access-Control-Allow-Origin': '*'
            }
          })
        }
      }

      const response = await net.fetch(pathToFileURL(absolutePath).toString())
      const headers = new Headers(response.headers)
      headers.set('Access-Control-Allow-Origin', '*')
      headers.set('Accept-Ranges', 'bytes')

      return new Response(response.body, {
        status: response.status,
        statusText: response.statusText,
        headers
      })
    } catch (e) {
      console.error('[OpenAimp] Protocol Error:', e)
      return new Response('Error', { status: 500 })
    }
  })

  protocol.handle('audius', async (request) => {
    try {
      const targetUrl = request.url.replace(/^audius:\/+/i, 'https://')

      // Reenviar encabezados de la solicitud (especialmente Range para rebobinar/adelantar)
      const forwardHeaders = new Headers()
      const range = request.headers.get('range')
      if (range) {
        forwardHeaders.set('range', range)
      }
      const userAgent = request.headers.get('user-agent')
      if (userAgent) {
        forwardHeaders.set('user-agent', userAgent)
      }

      const response = await net.fetch(targetUrl, {
        headers: forwardHeaders
      })

      const headers = new Headers(response.headers)
      headers.set('Access-Control-Allow-Origin', '*')

      return new Response(response.body, {
        status: response.status,
        statusText: response.statusText,
        headers
      })
    } catch (e) {
      console.error('[OpenAimp] Audius Protocol Error:', e)
      return new Response('Error', { status: 500 })
    }
  })

  if (process.env.VITE_DEV_SERVER_URL) {
    win.loadURL(process.env.VITE_DEV_SERVER_URL)
  } else {
    win.loadFile(path.join(DIST, 'index.html'))
  }

  win.on('maximize', () => {
    isRestoring = false;
    win?.webContents.send('window-maximized', true);
  })

  win.on('unmaximize', () => {
    isRestoring = false;
    win?.webContents.send('window-maximized', false);
  })

  win.on('will-resize', (event, newBounds) => {
    if (win && win.isMaximized() || isRestoring) {
      isRestoring = true;
      return;
    }
    if (!isMiniMode) {
      if (newBounds.width < 580 || newBounds.height < 600 || newBounds.width > 1450 || newBounds.height > 1200) {
        event.preventDefault()
      }
    }
  })

  win.on('moved', () => {
    if (win && !win.isMaximized() && !isMiniMode && !isRestoring) {
      lastBounds = win.getBounds();
    }
  });

  win.on('resized', () => {
    if (win && !win.isMaximized() && !isMiniMode && !isRestoring) {
      lastBounds = win.getBounds();
    }
  });

  createTray();

  // ── Snap-to-edge event ──────────────────────────────────────────────────────
  win.on('move', () => {
    if (!snapEnabled || !win || isMiniMode || win.isMaximized()) return;
    const { screen } = require('electron');
    const display = screen.getDisplayMatching(win.getBounds());
    const wa = display.workArea; // respects taskbar
    const b = win.getBounds();

    let newX = b.x;
    let newY = b.y;
    let moved = false;

    // ── Snap TO edge ────────────────────────────────────────
    if (!snappedEdges.left && b.x > wa.x && b.x - wa.x <= SNAP_THRESHOLD) {
      newX = wa.x;
      snappedEdges.left = true;
      moved = true;
    }
    if (!snappedEdges.right && (wa.x + wa.width) - (b.x + b.width) <= SNAP_THRESHOLD &&
      (wa.x + wa.width) - (b.x + b.width) >= 0) {
      newX = wa.x + wa.width - b.width;
      snappedEdges.right = true;
      moved = true;
    }
    if (!snappedEdges.top && b.y > wa.y && b.y - wa.y <= SNAP_THRESHOLD) {
      newY = wa.y;
      snappedEdges.top = true;
      moved = true;
    }
    if (!snappedEdges.bottom && (wa.y + wa.height) - (b.y + b.height) <= SNAP_THRESHOLD &&
      (wa.y + wa.height) - (b.y + b.height) >= 0) {
      newY = wa.y + wa.height - b.height;
      snappedEdges.bottom = true;
      moved = true;
    }

    // ── Release from edge ───────────────────────────────────
    if (snappedEdges.left && b.x - wa.x > UNSNAP_THRESHOLD) {
      snappedEdges.left = false;
    }
    if (snappedEdges.right && (wa.x + wa.width) - (b.x + b.width) > UNSNAP_THRESHOLD) {
      snappedEdges.right = false;
    }
    if (snappedEdges.top && b.y - wa.y > UNSNAP_THRESHOLD) {
      snappedEdges.top = false;
    }
    if (snappedEdges.bottom && (wa.y + wa.height) - (b.y + b.height) > UNSNAP_THRESHOLD) {
      snappedEdges.bottom = false;
    }

    if (moved) {
      win.setPosition(newX, newY);
    }
  });
  // ────────────────────────────────────────────────────────────────────────────
}

function createTray() {
  if (tray) return;
  const iconFileName = process.platform === 'win32' ? 'icon.ico' : 'icon_512px.png';
  let iconPath = path.join(app.getAppPath(), 'build', iconFileName);

  if (!fs.existsSync(iconPath)) {
    iconPath = path.resolve(__dirname, '..', 'build', iconFileName);
  }

  if (!fs.existsSync(iconPath)) {
    iconPath = path.join(process.cwd(), 'build', iconFileName);
  }

  const icon = fs.existsSync(iconPath)
    ? nativeImage.createFromPath(iconPath)
    : nativeImage.createEmpty();

  tray = new Tray(icon);

  const contextMenu = Menu.buildFromTemplate([
    { label: 'OA Player', enabled: false },
    { type: 'separator' },
    { label: 'Play / Pause', click: () => win?.webContents.send('tray-control', 'toggle-play') },
    { label: 'Stop', click: () => win?.webContents.send('tray-control', 'stop') },
    { label: 'Next', click: () => win?.webContents.send('tray-control', 'next') },
    { label: 'Previous', click: () => win?.webContents.send('tray-control', 'prev') },
    { type: 'separator' },
    {
      label: 'Volume',
      submenu: [
        { label: '0%', click: () => win?.webContents.send('tray-control', 'volume', 0) },
        { label: '25%', click: () => win?.webContents.send('tray-control', 'volume', 0.25) },
        { label: '50%', click: () => win?.webContents.send('tray-control', 'volume', 0.5) },
        { label: '75%', click: () => win?.webContents.send('tray-control', 'volume', 0.75) },
        { label: '100%', click: () => win?.webContents.send('tray-control', 'volume', 1) },
      ]
    },
    { type: 'separator' },
    {
      label: 'Show / Hide', click: () => {
        if (win?.isVisible()) {
          win.hide();
        } else {
          win?.show();
        }
      }
    },
    {
      label: 'Quit', click: () => {
        app.quit();
      }
    }
  ]);

  tray.setToolTip('OA Player');
  tray.setContextMenu(contextMenu);

  tray.on('click', () => {
    if (win?.isVisible()) {
      win.hide();
    } else {
      win?.show();
      win?.focus();
    }
  });
}


// Window Controls
ipcMain.on('window-close', () => app.quit())
ipcMain.on('window-hide', (event) => {
  const senderWin = BrowserWindow.fromWebContents(event.sender)
  if (senderWin === win && win) {
    win.hide();
  }
})
ipcMain.on('window-minimize', (event) => {
  const senderWin = BrowserWindow.fromWebContents(event.sender)
  if (senderWin === win && win) {
    if (win.isMaximized()) {
      isRestoring = true;
      win.restore();
      if (process.platform === 'win32' && lastBounds) {
        win.setBounds(lastBounds);
      }
    } else {
      lastBounds = win.getBounds();
    }

    // Delay resize to allow unmaximize animation to finish on Windows
    setTimeout(() => {
      if (!win) return;
      const { screen } = require('electron');
      const primaryDisplay = screen.getPrimaryDisplay();
      const { width: screenWidth, height: screenHeight } = primaryDisplay.workAreaSize;

      isMiniMode = true;
      win.setResizable(true);
      win.setMinimumSize(MINI_WIDTH, MINI_HEIGHT);

      win.setBounds({
        x: screenWidth - (MINI_WIDTH + 10),
        y: screenHeight - (MINI_HEIGHT + 10),
        width: MINI_WIDTH,
        height: MINI_HEIGHT
      }, true);

      win.setResizable(false);
      win.setMaximizable(false);
      win.setAlwaysOnTop(true);
      win.setSkipTaskbar(true);
      win.webContents.send('toggle-mini-mode', true);
    }, 150);
  } else {
    senderWin?.minimize();
  }
})

ipcMain.on('restore-main-window', () => {
  if (win && lastBounds) {
    isMiniMode = false;
    win.setResizable(true);

    // Use lastMode to determine min size
    let minW = HORIZ_WIDTH, minH = HORIZ_HEIGHT;
    if (lastMode === 'horiz-no-list') { minW = HORIZ_NO_LIST_WIDTH; minH = HORIZ_NO_LIST_HEIGHT; }
    else if (lastMode === 'vert-list') { minW = VERT_WIDTH; minH = VERT_HEIGHT; }
    else if (lastMode === 'vert-no-list') { minW = VERT_NO_LIST_WIDTH; minH = VERT_NO_LIST_HEIGHT; }

    win.setMinimumSize(minW, minH);
    win.setMaximizable(true);
    win.setBounds(lastBounds, true);
    win.setAlwaysOnTop(false);
    win.setSkipTaskbar(false);
    win.webContents.send('toggle-mini-mode', false);
    win.show();
    win.focus();
  }
})

ipcMain.on('update-window-mode', (event, mode: 'horiz-list' | 'horiz-no-list' | 'vert-list' | 'vert-no-list') => {
  if (!win || isMiniMode) return;
  lastMode = mode;

  let width = HORIZ_WIDTH;
  let height = HORIZ_HEIGHT;

  if (mode === 'horiz-list') {
    width = HORIZ_WIDTH; height = HORIZ_HEIGHT;
  } else if (mode === 'horiz-no-list') {
    width = HORIZ_NO_LIST_WIDTH; height = HORIZ_NO_LIST_HEIGHT;
  } else if (mode === 'vert-list') {
    width = VERT_WIDTH; height = VERT_HEIGHT;
  } else if (mode === 'vert-no-list') {
    width = VERT_NO_LIST_WIDTH; height = VERT_NO_LIST_HEIGHT;
  }

  win.setResizable(true);
  win.setMinimumSize(width, height);
  win.setSize(width, height, true);
})

ipcMain.on('window-maximize', (event) => {
  const senderWin = BrowserWindow.fromWebContents(event.sender)
  if (!senderWin) return;

  isRestoring = true;
  if (senderWin.isMaximized()) {
    senderWin.restore();
    if (process.platform === 'win32' && lastBounds) {
      setTimeout(() => {
        if (senderWin && !senderWin.isDestroyed()) {
          senderWin.setBounds(lastBounds);
        }
      }, 50);
    }
  } else {
    senderWin.maximize()
  }
})





// Settings IPC
ipcMain.on('set-snap-enabled', (_event, enabled: boolean) => {
  snapEnabled = enabled;
  if (!enabled) {
    snappedEdges = { left: false, right: false, top: false, bottom: false };
  }
});

ipcMain.on('set-opacity', (_event, opacity) => {
  if (win && process.platform !== 'linux') {
    win.setOpacity(parseFloat(opacity))
  }
})

ipcMain.on('window-resize', (_event, width, height) => {
  const senderWin = BrowserWindow.fromWebContents(_event.sender)
  if (senderWin) {
    if (isMiniMode) {
      senderWin.setResizable(true);
      senderWin.setMinimumSize(width, height);
      const bounds = senderWin.getBounds();
      const diffHeight = bounds.height - height;
      senderWin.setBounds({
        x: bounds.x,
        y: bounds.y + diffHeight,
        width: width,
        height: height
      }, true);
      senderWin.setResizable(false);
    } else {
      senderWin.setSize(width, height, true)
    }
  }
})

ipcMain.on('open-equalizer', (event) => {
  if (eqWin) {
    eqWin.focus();
    return;
  }

  eqWin = new BrowserWindow({
    width: 1060, // Start wide enough for 32 bands to be safe
    height: 480,
    frame: false,
    transparent: true,
    alwaysOnTop: true,
    show: false, // Hide until first resize
    webPreferences: {
      preload: path.join(__dirname, 'preload.js'),
      webSecurity: false,
      contextIsolation: true,
      nodeIntegration: false,
    },
  })

  if (process.env.VITE_DEV_SERVER_URL) {
    eqWin.loadURL(`${process.env.VITE_DEV_SERVER_URL}?window=equalizer`)
  } else {
    eqWin.loadFile(path.join(DIST, 'index.html'), { query: { window: 'equalizer' } })
  }


  eqWin.on('closed', () => {
    eqWin = null;
    notifyAllWindows('equalizer-closed');
  })
});

ipcMain.on('close-equalizer', () => {
  if (eqWin) {
    eqWin.close();
    eqWin = null;
  }
});

ipcMain.on('resize-equalizer', (event, width, height) => {
  if (eqWin) {
    eqWin.setSize(width, height, true);
    if (!eqWin.isVisible()) {
      eqWin.show();
    }
  }
});

ipcMain.on('open-advanced-bass', (event) => {
  if (advancedBassWin) {
    advancedBassWin.focus();
    return;
  }

  advancedBassWin = new BrowserWindow({
    width: 720,
    height: 490,
    frame: false,
    transparent: true,
    alwaysOnTop: true,
    show: false,
    webPreferences: {
      preload: path.join(__dirname, 'preload.js'),
      webSecurity: false,
      contextIsolation: true,
      nodeIntegration: false,
    },
  })

  if (process.env.VITE_DEV_SERVER_URL) {
    advancedBassWin.loadURL(`${process.env.VITE_DEV_SERVER_URL}?window=advanced-bass`)
  } else {
    advancedBassWin.loadFile(path.join(DIST, 'index.html'), { query: { window: 'advanced-bass' } })
  }

  advancedBassWin.on('closed', () => {
    advancedBassWin = null;
    notifyAllWindows('advanced-bass-closed');
  })
});

ipcMain.on('close-advanced-bass', () => {
  if (advancedBassWin) {
    advancedBassWin.close();
    advancedBassWin = null;
  }
});

ipcMain.on('resize-advanced-bass', (event, width, height) => {
  if (advancedBassWin) {
    advancedBassWin.setSize(width, height, true);
    if (!advancedBassWin.isVisible()) {
      advancedBassWin.show();
    }
  }
});

ipcMain.on('open-advanced-stereo', (event) => {
  if (advancedStereoWin) {
    advancedStereoWin.focus();
    return;
  }

  advancedStereoWin = new BrowserWindow({
    width: 710,
    height: 560,
    frame: false,
    transparent: true,
    alwaysOnTop: true,
    show: false,
    webPreferences: {
      preload: path.join(__dirname, 'preload.js'),
      webSecurity: false,
      contextIsolation: true,
      nodeIntegration: false,
    },
  })

  if (process.env.VITE_DEV_SERVER_URL) {
    advancedStereoWin.loadURL(`${process.env.VITE_DEV_SERVER_URL}?window=advanced-stereo`)
  } else {
    advancedStereoWin.loadFile(path.join(DIST, 'index.html'), { query: { window: 'advanced-stereo' } })
  }

  advancedStereoWin.on('closed', () => {
    advancedStereoWin = null;
    notifyAllWindows('advanced-stereo-closed');
  })
});

ipcMain.on('close-advanced-stereo', () => {
  if (advancedStereoWin) {
    advancedStereoWin.close();
    advancedStereoWin = null;
  }
});

ipcMain.on('resize-advanced-stereo', (event, width, height) => {
  if (advancedStereoWin) {
    advancedStereoWin.setSize(width, height, true);
    if (!advancedStereoWin.isVisible()) {
      advancedStereoWin.show();
    }
  }
});

ipcMain.on('advanced-stereo-meter-frame', (_event, data) => {
  if (advancedStereoWin && !advancedStereoWin.isDestroyed()) {
    advancedStereoWin.webContents.send('advanced-stereo-meter-frame', data);
  }
});

ipcMain.on('open-highs-exciter', (event) => {
  if (highsExciterWin) {
    highsExciterWin.focus();
    return;
  }

  highsExciterWin = new BrowserWindow({
    width: 500,
    height: 480,
    frame: false,
    transparent: true,
    alwaysOnTop: true,
    show: false,
    webPreferences: {
      preload: path.join(__dirname, 'preload.js'),
      webSecurity: false,
      contextIsolation: true,
      nodeIntegration: false,
    },
  })

  if (process.env.VITE_DEV_SERVER_URL) {
    highsExciterWin.loadURL(`${process.env.VITE_DEV_SERVER_URL}?window=highs-exciter`)
  } else {
    highsExciterWin.loadFile(path.join(DIST, 'index.html'), { query: { window: 'highs-exciter' } })
  }

  highsExciterWin.on('closed', () => {
    highsExciterWin = null;
    notifyAllWindows('highs-exciter-closed');
  })
});

ipcMain.on('close-highs-exciter', () => {
  if (highsExciterWin) {
    highsExciterWin.close();
    highsExciterWin = null;
  }
});

ipcMain.on('resize-highs-exciter', (event, width, height) => {
  if (highsExciterWin) {
    // 1. Permitimos el cambio programático
    highsExciterWin.setResizable(true);
    // 2. Redimensionamos con tu animación activa
    highsExciterWin.setSize(width, height, true);
    // 3. Volvemos a bloquear para que el usuario no pueda meter mano con el ratón
    highsExciterWin.setResizable(false);
    if (!highsExciterWin.isVisible()) {
      highsExciterWin.show();
    }
  }
});

ipcMain.on('open-limiter', (event) => {
  if (limiterWin) {
    limiterWin.focus();
    return;
  }

  limiterWin = new BrowserWindow({
    width: 420,
    height: 320,
    frame: false,
    transparent: true,
    alwaysOnTop: true,
    show: false,
    webPreferences: {
      preload: path.join(__dirname, 'preload.js'),
      webSecurity: false,
      contextIsolation: true,
      nodeIntegration: false,
    },
  })

  if (process.env.VITE_DEV_SERVER_URL) {
    limiterWin.loadURL(`${process.env.VITE_DEV_SERVER_URL}?window=limiter`)
  } else {
    limiterWin.loadFile(path.join(DIST, 'index.html'), { query: { window: 'limiter' } })
  }

  limiterWin.webContents.on('did-finish-load', () => {
    if (limiterWin && !limiterWin.isDestroyed()) {
      limiterWin.webContents.send('update-master-led', lastPeakState);
    }
  });

  limiterWin.on('closed', () => {
    limiterWin = null;
    notifyAllWindows('limiter-closed');
  })
});

ipcMain.on('close-limiter', () => {
  if (limiterWin) {
    limiterWin.close();
    limiterWin = null;
  }
});

ipcMain.on('resize-limiter', (event, width, height) => {
  if (limiterWin) {
    // 1. Permitimos el cambio programático
    limiterWin.setResizable(true);
    // 2. Redimensionamos con tu animación activa
    limiterWin.setSize(width, height, true);
    // 3. Volvemos a bloquear para que el usuario no pueda meter mano con el ratón
    limiterWin.setResizable(false);

    if (!limiterWin.isVisible()) {
      limiterWin.show();
    }
  }
});

ipcMain.on('open-digital-to-reel', (event) => {
  if (digitalToReelWin) {
    digitalToReelWin.focus();
    return;
  }

  digitalToReelWin = new BrowserWindow({
    width: 420,
    height: 320,
    center: true,
    frame: false,
    transparent: true,
    alwaysOnTop: true,
    show: false,
    webPreferences: {
      preload: path.join(__dirname, 'preload.js'),
      webSecurity: false,
      contextIsolation: true,
      nodeIntegration: false,
    },
  })

  if (process.env.VITE_DEV_SERVER_URL) {
    digitalToReelWin.loadURL(`${process.env.VITE_DEV_SERVER_URL}?window=digital-to-reel`)
  } else {
    digitalToReelWin.loadFile(path.join(DIST, 'index.html'), { query: { window: 'digital-to-reel' } })
  }

  digitalToReelWin.on('closed', () => {
    digitalToReelWin = null;
    notifyAllWindows('digital-to-reel-closed');
  })
});

ipcMain.on('close-digital-to-reel', () => {
  if (digitalToReelWin) {
    digitalToReelWin.close();
    digitalToReelWin = null;
  }
});

ipcMain.on('resize-digital-to-reel', (event, width, height) => {
  if (digitalToReelWin) {
    digitalToReelWin.setResizable(true);
    digitalToReelWin.setSize(width, height, true);
    digitalToReelWin.center();
    digitalToReelWin.setResizable(false);
    if (!digitalToReelWin.isVisible()) {
      digitalToReelWin.show();
    }
  }
});

ipcMain.on('open-oa-nature', (event) => {
  if (oaNatureWin) {
    oaNatureWin.focus();
    return;
  }

  oaNatureWin = new BrowserWindow({
    width: 420,
    height: 320,
    center: true,
    frame: false,
    transparent: true,
    alwaysOnTop: true,
    show: false,
    webPreferences: {
      preload: path.join(__dirname, 'preload.js'),
      webSecurity: false,
      contextIsolation: true,
      nodeIntegration: false,
    },
  })

  if (process.env.VITE_DEV_SERVER_URL) {
    oaNatureWin.loadURL(`${process.env.VITE_DEV_SERVER_URL}?window=oa-nature`)
  } else {
    oaNatureWin.loadFile(path.join(DIST, 'index.html'), { query: { window: 'oa-nature' } })
  }

  oaNatureWin.on('closed', () => {
    oaNatureWin = null;
    notifyAllWindows('oa-nature-closed');
  })
});

ipcMain.on('close-oa-nature', () => {
  if (oaNatureWin) {
    oaNatureWin.close();
    oaNatureWin = null;
  }
});

ipcMain.on('resize-oa-nature', (event, width, height) => {
  if (oaNatureWin) {
    oaNatureWin.setResizable(true);
    oaNatureWin.setSize(width, height, true);
    oaNatureWin.center();
    oaNatureWin.setResizable(false);
    if (!oaNatureWin.isVisible()) {
      oaNatureWin.show();
    }
  }
});

ipcMain.on('open-agc', (event) => {
  if (agcWin) {
    agcWin.focus();
    return;
  }

  agcWin = new BrowserWindow({
    width: 420,
    height: 380,
    frame: false,
    transparent: true,
    alwaysOnTop: true,
    show: false,
    webPreferences: {
      preload: path.join(__dirname, 'preload.js'),
      webSecurity: false,
      contextIsolation: true,
      nodeIntegration: false,
    },
  })

  if (process.env.VITE_DEV_SERVER_URL) {
    agcWin.loadURL(`${process.env.VITE_DEV_SERVER_URL}?window=agc`)
  } else {
    agcWin.loadFile(path.join(DIST, 'index.html'), { query: { window: 'agc' } })
  }

  agcWin.on('closed', () => {
    agcWin = null;
    notifyAllWindows('agc-closed');
  })
});

ipcMain.on('close-agc', () => {
  if (agcWin) {
    agcWin.close();
    agcWin = null;
  }
});

ipcMain.on('resize-agc', (event, width, height) => {
  if (agcWin) {
    // 1. Permitimos el cambio programático
    agcWin.setResizable(true);
    // 2. Redimensionamos con tu animación activa
    agcWin.setSize(width, height, true);
    // 3. Volvemos a bloquear para que el usuario no pueda meter mano con el ratón
    agcWin.setResizable(false);
    if (!agcWin.isVisible()) {
      agcWin.show();
    }
  }
});

ipcMain.on('open-reverb', (event) => {
  if (reverbWin) {
    reverbWin.focus();
    return;
  }

  reverbWin = new BrowserWindow({
    width: 440,
    height: 420,
    frame: false,
    transparent: true,
    alwaysOnTop: true,
    show: false,
    webPreferences: {
      preload: path.join(__dirname, 'preload.js'),
      webSecurity: false,
      contextIsolation: true,
      nodeIntegration: false,
    },
  })

  if (process.env.VITE_DEV_SERVER_URL) {
    reverbWin.loadURL(`${process.env.VITE_DEV_SERVER_URL}?window=reverb`)
  } else {
    reverbWin.loadFile(path.join(DIST, 'index.html'), { query: { window: 'reverb' } })
  }

  reverbWin.on('closed', () => {
    reverbWin = null;
    notifyAllWindows('reverb-closed');
  })
});

ipcMain.on('close-reverb', () => {
  if (reverbWin) {
    reverbWin.close();
    reverbWin = null;
  }
});

ipcMain.on('resize-reverb', (event, width, height) => {
  if (reverbWin) {
    // 1. Permitimos el cambio programático
    reverbWin.setResizable(true);
    // 2. Redimensionamos con tu animación activa
    reverbWin.setSize(width, height, true);
    // 3. Volvemos a bloquear para que el usuario no pueda meter mano con el ratón
    reverbWin.setResizable(false);
    if (!reverbWin.isVisible()) {
      reverbWin.show();
    }
  }
});

ipcMain.on('open-natural-dynamics', (event) => {
  if (naturalDynamicsWin) {
    naturalDynamicsWin.focus();
    return;
  }

  naturalDynamicsWin = new BrowserWindow({
    width: 560,
    height: 618,
    frame: false,
    transparent: true,
    alwaysOnTop: true,
    show: false,
    webPreferences: {
      preload: path.join(__dirname, 'preload.js'),
      webSecurity: false,
      contextIsolation: true,
      nodeIntegration: false,
    },
  })

  if (process.env.VITE_DEV_SERVER_URL) {
    naturalDynamicsWin.loadURL(`${process.env.VITE_DEV_SERVER_URL}?window=natural-dynamics`)
  } else {
    naturalDynamicsWin.loadFile(path.join(DIST, 'index.html'), { query: { window: 'natural-dynamics' } })
  }

  naturalDynamicsWin.on('closed', () => {
    naturalDynamicsWin = null;
    notifyAllWindows('natural-dynamics-closed');
  })
});

ipcMain.on('close-natural-dynamics', () => {
  if (naturalDynamicsWin) {
    naturalDynamicsWin.close();
    naturalDynamicsWin = null;
  }
});

ipcMain.on('resize-natural-dynamics', (event, width, height) => {
  if (naturalDynamicsWin) {
    naturalDynamicsWin.setSize(width, height, true);
    if (!naturalDynamicsWin.isVisible()) {
      naturalDynamicsWin.show();
    }
  }
});

ipcMain.on('open-audius', (event) => {
  if (audiusWin) {
    audiusWin.focus();
    return;
  }

  audiusWin = new BrowserWindow({
    width: 520,
    height: 600,
    frame: false,
    transparent: true,
    alwaysOnTop: true,
    show: false,
    webPreferences: {
      preload: path.join(__dirname, 'preload.js'),
      webSecurity: false,
      contextIsolation: true,
      nodeIntegration: false,
    },
  })

  if (process.env.VITE_DEV_SERVER_URL) {
    audiusWin.loadURL(`${process.env.VITE_DEV_SERVER_URL}?window=audius`)
  } else {
    audiusWin.loadFile(path.join(DIST, 'index.html'), { query: { window: 'audius' } })
  }

  audiusWin.on('closed', () => {
    audiusWin = null;
    if (win && !win.isDestroyed()) {
      win.webContents.send('audius-closed');
    }
  })
});

ipcMain.on('close-audius', () => {
  if (audiusWin) {
    audiusWin.close();
    audiusWin = null;
  }
});

ipcMain.on('resize-audius', (event, width, height) => {
  if (audiusWin) {
    audiusWin.setSize(width, height, true);
    if (!audiusWin.isVisible()) {
      audiusWin.show();
    }
  }
});

ipcMain.on('play-audius-track', (event, track) => {
  if (win && !win.isDestroyed()) {
    win.webContents.send('play-audius-track', track);
  }
});

ipcMain.on('add-audius-track', (event, track) => {
  if (win && !win.isDestroyed()) {
    win.webContents.send('add-audius-track', track);
  }
});

ipcMain.on('open-hotkeys', (event) => {
  if (hotkeysWin) {
    hotkeysWin.focus();
    return;
  }

  hotkeysWin = new BrowserWindow({
    width: 600,
    height: 840,
    frame: false,
    transparent: true,
    alwaysOnTop: true,
    show: false,
    webPreferences: {
      preload: path.join(__dirname, 'preload.js'),
      webSecurity: false,
      contextIsolation: true,
      nodeIntegration: false,
    },
  })

  if (process.env.VITE_DEV_SERVER_URL) {
    hotkeysWin.loadURL(`${process.env.VITE_DEV_SERVER_URL}?window=hotkeys`)
  } else {
    hotkeysWin.loadFile(path.join(DIST, 'index.html'), { query: { window: 'hotkeys' } })
  }

  hotkeysWin.on('closed', () => {
    hotkeysWin = null;
    if (win && !win.isDestroyed()) {
      win.webContents.send('hotkeys-closed');
    }
  })
});

ipcMain.on('audio-peak-state', (_event, state) => {
  lastPeakState = state;
  if (limiterWin && !limiterWin.isDestroyed()) {
    limiterWin.webContents.send('update-master-led', state);
  }
});

ipcMain.on('close-hotkeys', () => {
  if (hotkeysWin) {
    hotkeysWin.close();
    hotkeysWin = null;
  }
});

ipcMain.on('resize-hotkeys', (event, width, height) => {
  if (hotkeysWin) {
    hotkeysWin.setSize(width, height, true);
    if (!hotkeysWin.isVisible()) {
      hotkeysWin.show();
    }
  }
});

ipcMain.on('open-clock', (event) => {
  if (clockWin) {
    clockWin.focus();
    return;
  }

  const winBounds = win?.getBounds();
  let x: number | undefined, y: number | undefined;
  if (winBounds) {
    x = Math.round(winBounds.x + (winBounds.width - 680) / 2);
    y = Math.round(winBounds.y + (winBounds.height - 360) / 2);
  }

  clockWin = new BrowserWindow({
    width: 680,
    height: 360,
    x, y,
    resizable: false,
    frame: false,
    transparent: true,
    alwaysOnTop: true,
    show: false,
    webPreferences: {
      preload: path.join(__dirname, 'preload.js'),
      webSecurity: false,
      contextIsolation: true,
      nodeIntegration: false,
    },
  })

  if (process.env.VITE_DEV_SERVER_URL) {
    clockWin.loadURL(`${process.env.VITE_DEV_SERVER_URL}?window=clock`)
  } else {
    clockWin.loadFile(path.join(DIST, 'index.html'), { query: { window: 'clock' } })
  }

  clockWin.on('closed', () => {
    clockWin = null;
  })
});

ipcMain.on('close-clock', () => {
  if (clockWin) {
    clockWin.close();
    clockWin = null;
  }
});

ipcMain.on('clock-test-play', () => {
  if (win && !win.isDestroyed()) {
    win.webContents.send('clock-test-play');
  }
});

ipcMain.on('resize-clock', (event, width, height) => {
  if (clockWin) {
    clockWin.setSize(width, height, true);
    if (!clockWin.isVisible()) {
      clockWin.show();
    }
  }
});

// External playlist triggers — forward to the main window
ipcMain.on('external-trigger-save-playlist', () => {
  if (win && !win.isDestroyed()) {
    win.webContents.send('external-trigger-save-playlist');
  }
});
ipcMain.on('external-trigger-load-playlist', () => {
  if (win && !win.isDestroyed()) {
    win.webContents.send('external-trigger-load-playlist');
  }
});
ipcMain.on('external-trigger-add-files', () => {
  if (win && !win.isDestroyed()) {
    win.webContents.send('external-trigger-add-files');
  }
});
ipcMain.on('external-trigger-add-folder', () => {
  if (win && !win.isDestroyed()) {
    win.webContents.send('external-trigger-add-folder');
  }
});
ipcMain.on('external-trigger-add-url', () => {
  if (win && !win.isDestroyed()) {
    win.webContents.send('external-trigger-add-url');
  }
});
ipcMain.on('external-trigger-add-radios', () => {
  if (win && !win.isDestroyed()) {
    win.webContents.send('external-trigger-add-radios');
  }
});
ipcMain.on('external-trigger-add-jamendo', () => {
  if (win && !win.isDestroyed()) {
    win.webContents.send('external-trigger-add-jamendo');
  }
});
ipcMain.on('external-play-track', (event, track: any, playlistId: string) => {
  if (win && !win.isDestroyed()) {
    win.webContents.send('external-play-track', track, playlistId);
  }
});
// The main renderer owns playlist state. The detached playlist window sends
// commands to it and receives snapshots after each committed state change.
ipcMain.on('external-playlist-command', (_event, command: any) => {
  if (win && !win.isDestroyed()) {
    win.webContents.send('external-playlist-command', command);
  }
});
ipcMain.on('external-playlist-request-state', () => {
  if (win && !win.isDestroyed()) {
    win.webContents.send('external-playlist-request-state');
  }
});
ipcMain.on('external-playlist-state', (_event, state: any) => {
  if (externalPlaylistWin && !externalPlaylistWin.isDestroyed()) {
    externalPlaylistWin.webContents.send('external-playlist-state', state);
  }
});
ipcMain.on('external-playlist-progress', (_event, progress: number) => {
  if (externalPlaylistWin && !externalPlaylistWin.isDestroyed()) {
    externalPlaylistWin.webContents.send('external-playlist-progress', progress);
  }
});
ipcMain.on('external-rename-playlist', (event, playlistId: string, newName: string) => {
  if (win && !win.isDestroyed()) {
    win.webContents.send('external-rename-playlist', playlistId, newName);
  }
});
ipcMain.on('external-add-playlist', () => {
  if (win && !win.isDestroyed()) {
    win.webContents.send('external-add-playlist');
  }
});
ipcMain.on('external-delete-playlist', (event, playlistId: string) => {
  if (win && !win.isDestroyed()) {
    win.webContents.send('external-delete-playlist', playlistId);
  }
});
ipcMain.on('external-rename-track', (event, trackId: string, newName: string) => {
  if (win && !win.isDestroyed()) {
    win.webContents.send('external-rename-track', trackId, newName);
  }
});
ipcMain.on('external-rename-track-artist', (event, trackId: string, newArtist: string) => {
  if (win && !win.isDestroyed()) {
    win.webContents.send('external-rename-track-artist', trackId, newArtist);
  }
});
ipcMain.on('external-delete-track', (event, trackId: string) => {
  if (win && !win.isDestroyed()) {
    win.webContents.send('external-delete-track', trackId);
  }
});
ipcMain.on('focus-main-window', () => {
  if (win && !win.isDestroyed()) {
    win.focus();
    win.setAlwaysOnTop(true, 'screen-saver' as any);
    setTimeout(() => { if (win && !win.isDestroyed()) win.setAlwaysOnTop(true, 'normal' as any); }, 2000);
  }
});

ipcMain.on('open-dsp', (event) => {
  if (dspWin) {
    dspWin.focus();
    return;
  }

  const winBounds = win?.getBounds();
  const width = 630;
  const height = 550;
  let x: number | undefined, y: number | undefined;
  if (winBounds) {
    x = Math.round(winBounds.x + (winBounds.width - width) / 2);
    y = Math.round(winBounds.y + (winBounds.height - height) / 2);
  }

  // Safety: clamp window position within the display work area so the title bar
  // (and close button) is always reachable.
  try {
    const { screen } = require('electron');
    const display = dspWin ? screen.getDisplayMatching({ x: x ?? 0, y: y ?? 0, width, height }) : screen.getPrimaryDisplay();
    const wa = display.workArea;
    if (x === undefined || y === undefined) {
      x = wa.x + Math.round((wa.width - width) / 2);
      y = wa.y + Math.round((wa.height - height) / 2);
    } else {
      if (x! < wa.x) x = wa.x;
      if (y! < wa.y) y = wa.y;
      if (x! + width > wa.x + wa.width) x = wa.x + wa.width - width;
      if (y! + height > wa.y + wa.height) y = wa.y + wa.height - height;
    }
  } catch (_) { /* ignore if screen module unavailable */ }

  if (x === undefined) x = 0;
  if (y === undefined) y = 0;

  dspWin = new BrowserWindow({
    width,
    height,
    x, y,
    resizable: false,
    frame: false,
    transparent: true,
    alwaysOnTop: true,
    show: false,
    webPreferences: {
      preload: path.join(__dirname, 'preload.js'),
      webSecurity: false,
      contextIsolation: true,
      nodeIntegration: false,
    },
  });

  if (process.env.VITE_DEV_SERVER_URL) {
    dspWin.loadURL(`${process.env.VITE_DEV_SERVER_URL}?window=dsp`);
  } else {
    dspWin.loadFile(path.join(DIST, 'index.html'), { query: { window: 'dsp' } });
  }

  // Re-clamp after show in case the display changed between creation and show
  dspWin.once('ready-to-show', () => {
    try {
      const { screen } = require('electron');
      const b = dspWin!.getBounds();
      const display = screen.getDisplayMatching(b);
      const wa = display.workArea;
      let nx = b.x, ny = b.y;
      if (nx < wa.x) nx = wa.x;
      if (ny < wa.y) ny = wa.y;
      if (nx + b.width > wa.x + wa.width) nx = wa.x + wa.width - b.width;
      if (ny + b.height > wa.y + wa.height) ny = wa.y + wa.height - b.height;
      if (nx !== b.x || ny !== b.y) dspWin!.setBounds({ x: nx, y: ny, width: b.width, height: b.height });
      dspWin!.show();
    } catch (_) {
      dspWin!.show();
    }
  });

  dspWin.on('closed', () => {
    dspWin = null;
    if (win && !win.isDestroyed()) {
      win.webContents.send('dsp-closed');
    }
  });
});

ipcMain.on('close-dsp', () => {
  if (dspWin) {
    dspWin.close();
    dspWin = null;
  }
});

ipcMain.on('resize-dsp', (event, width, height) => {
  if (dspWin) {
    const currentBounds = dspWin.getBounds();
    let newX = Math.round(currentBounds.x + (currentBounds.width - width) / 2);
    let newY = Math.round(currentBounds.y + (currentBounds.height - height) / 2);
    // Safety: clamp window position within the display work area
    try {
      const { screen } = require('electron');
      const display = screen.getDisplayMatching({ x: newX, y: newY, width, height });
      const wa = display.workArea;
      if (newX < wa.x) newX = wa.x;
      if (newY < wa.y) newY = wa.y;
      if (newX + width > wa.x + wa.width) newX = wa.x + wa.width - width;
      if (newY + height > wa.y + wa.height) newY = wa.y + wa.height - height;
    } catch (_) { /* ignore */ }
    dspWin.setBounds({ x: newX, y: newY, width, height });
    dspWin.setResizable(false);
    if (!dspWin.isVisible()) {
      dspWin.show();
    }
  }
});

ipcMain.on('open-external-playlist', (event) => {
  if (externalPlaylistWin) {
    externalPlaylistWin.focus();
    return;
  }

  const winBounds = win?.getBounds();
  let x: number | undefined, y: number | undefined;
  let width = EXTERNAL_PLAYLIST_DEFAULT_WIDTH;
  let height = EXTERNAL_PLAYLIST_DEFAULT_HEIGHT;

  // Restore saved size
  try {
    const sizeData = win?.webContents?.executeJavaScript?.('localStorage.getItem("externalPlaylistSize")') as any;
    // We'll use the IPC resize from the renderer instead
  } catch { }

  if (winBounds) {
    x = Math.round(winBounds.x + (winBounds.width - width) / 2);
    y = Math.round(winBounds.y + (winBounds.height - height) / 2);
  }

  // Clamp position within display work area
  try {
    const { screen } = require('electron');
    const display = screen.getDisplayMatching({ x: x ?? 0, y: y ?? 0, width, height });
    const wa = display.workArea;
    if (x === undefined || y === undefined) {
      x = wa.x + Math.round((wa.width - width) / 2);
      y = wa.y + Math.round((wa.height - height) / 2);
    } else {
      if (x! < wa.x) x = wa.x;
      if (y! < wa.y) y = wa.y;
      if (x! + width > wa.x + wa.width) x = wa.x + wa.width - width;
      if (y! + height > wa.y + wa.height) y = wa.y + wa.height - height;
    }
  } catch (_) { }

  if (x === undefined) x = 0;
  if (y === undefined) y = 0;

  externalPlaylistWin = new BrowserWindow({
    width,
    height,
    minWidth: EXTERNAL_PLAYLIST_MIN_WIDTH,
    minHeight: EXTERNAL_PLAYLIST_MIN_HEIGHT,
    x, y,
    resizable: true,
    frame: false,
    transparent: true,
    alwaysOnTop: true,
    show: false,
    webPreferences: {
      preload: path.join(__dirname, 'preload.js'),
      webSecurity: false,
      contextIsolation: true,
      nodeIntegration: false,
    },
  });

  if (process.env.VITE_DEV_SERVER_URL) {
    externalPlaylistWin.loadURL(`${process.env.VITE_DEV_SERVER_URL}?window=external-playlist`);
  } else {
    externalPlaylistWin.loadFile(path.join(DIST, 'index.html'), { query: { window: 'external-playlist' } });
  }

  externalPlaylistWin.on('focus', () => {
    if (win && !win.isDestroyed() && typeof (win as any).moveBelow === 'function') {
      (win as any).moveBelow(externalPlaylistWin!);
    }
  });

  externalPlaylistWin.on('show', () => {
    if (win && !win.isDestroyed() && typeof (win as any).moveBelow === 'function') {
      (win as any).moveBelow(externalPlaylistWin!);
    }
  });

  externalPlaylistWin.on('resize', () => {
    if (externalPlaylistWin) {
      const b = externalPlaylistWin.getBounds();
      try {
        externalPlaylistWin.webContents.executeJavaScript(
          `localStorage.setItem('externalPlaylistSize', JSON.stringify({ width: ${b.width}, height: ${b.height} }));`
        );
      } catch { }
    }
  });

  externalPlaylistWin.on('closed', () => {
    externalPlaylistWin = null;
    notifyAllWindows('external-playlist-closed');
  });
});

ipcMain.on('close-external-playlist', () => {
  if (externalPlaylistWin) {
    externalPlaylistWin.close();
    externalPlaylistWin = null;
  }
});

ipcMain.on('resize-external-playlist', (event, width, height) => {
  if (externalPlaylistWin) {
    const currentBounds = externalPlaylistWin.getBounds();
    let newX = Math.round(currentBounds.x + (currentBounds.width - width) / 2);
    let newY = Math.round(currentBounds.y + (currentBounds.height - height) / 2);

    // Clamp within display work area
    try {
      const { screen } = require('electron');
      const display = screen.getDisplayMatching({ x: newX, y: newY, width, height });
      const wa = display.workArea;
      if (newX < wa.x) newX = wa.x;
      if (newY < wa.y) newY = wa.y;
      if (newX + width > wa.x + wa.width) newX = wa.x + wa.width - width;
      if (newY + height > wa.y + wa.height) newY = wa.y + wa.height - height;
    } catch (_) { }

    externalPlaylistWin.setBounds({ x: newX, y: newY, width, height });
    if (!externalPlaylistWin.isVisible()) {
      externalPlaylistWin.show();
    }
    if (win && !win.isDestroyed() && typeof (win as any).moveBelow === 'function') {
      (win as any).moveBelow(externalPlaylistWin);
    }
  }
});

ipcMain.on('resize-external-playlist-drag', (_event, width: number, height: number) => {
  if (!externalPlaylistWin || externalPlaylistWin.isDestroyed()) return;
  const bounds = externalPlaylistWin.getBounds();
  const { screen } = require('electron');
  const workArea = screen.getDisplayMatching(bounds).workArea;
  const maxWidth = Math.max(EXTERNAL_PLAYLIST_MIN_WIDTH, workArea.x + workArea.width - bounds.x);
  const maxHeight = Math.max(EXTERNAL_PLAYLIST_MIN_HEIGHT, workArea.y + workArea.height - bounds.y);
  const nextWidth = Math.max(EXTERNAL_PLAYLIST_MIN_WIDTH, Math.min(Math.round(width), maxWidth));
  const nextHeight = Math.max(EXTERNAL_PLAYLIST_MIN_HEIGHT, Math.min(Math.round(height), maxHeight));

  // Keep the top-left corner fixed while the bottom-right grip is dragged.
  externalPlaylistWin.setBounds({ ...bounds, width: nextWidth, height: nextHeight });
});

ipcMain.on('move-external-playlist-drag', (_event, x: number, y: number) => {
  if (!externalPlaylistWin || externalPlaylistWin.isDestroyed()) return;
  const bounds = externalPlaylistWin.getBounds();
  const { screen } = require('electron');
  const workArea = screen.getDisplayMatching({ ...bounds, x, y }).workArea;
  const maxX = Math.max(workArea.x, workArea.x + workArea.width - bounds.width);
  const maxY = Math.max(workArea.y, workArea.y + workArea.height - bounds.height);
  const nextX = Math.max(workArea.x, Math.min(Math.round(x), maxX));
  const nextY = Math.max(workArea.y, Math.min(Math.round(y), maxY));
  externalPlaylistWin.setPosition(nextX, nextY, true);
});

// ── 3D Visualizer Window Handlers ─────────────────────────────────────────────
ipcMain.on('open-visualizer', () => {
  if (visualizerWin) {
    if (visualizerWin.isMinimized()) visualizerWin.restore();
    visualizerWin.focus();
    return;
  }

  let width = VISUALIZER_DEFAULT_WIDTH;
  let height = VISUALIZER_DEFAULT_HEIGHT;
  let x: number | undefined;
  let y: number | undefined;

  const winBounds = win?.getBounds();
  if (winBounds) {
    x = Math.round(winBounds.x + (winBounds.width - width) / 2);
    y = Math.round(winBounds.y + (winBounds.height - height) / 2);
  }

  visualizerWin = new BrowserWindow({
    width,
    height,
    minWidth: VISUALIZER_MIN_WIDTH,
    minHeight: VISUALIZER_MIN_HEIGHT,
    x, y,
    resizable: true,
    frame: false,
    transparent: true,
    backgroundColor: '#00000000',
    alwaysOnTop: false,
    show: false,
    webPreferences: {
      preload: path.join(__dirname, 'preload.js'),
      webSecurity: false,
      contextIsolation: true,
      nodeIntegration: false,
    },
  });

  if (process.env.VITE_DEV_SERVER_URL) {
    visualizerWin.loadURL(`${process.env.VITE_DEV_SERVER_URL}?window=visualizer`);
  } else {
    visualizerWin.loadFile(path.join(DIST, 'index.html'), { query: { window: 'visualizer' } });
  }

  visualizerWin.once('ready-to-show', () => {
    if (visualizerWin) visualizerWin.show();
  });

  // Fallback: si la página tarda (dev server frío transformando) o falla la
  // carga, mostrar igual la ventana en vez de dejar solo el icono en la barra
  visualizerWin.webContents.on('did-fail-load', () => {
    if (visualizerWin && !visualizerWin.isDestroyed() && !visualizerWin.isVisible()) {
      visualizerWin.show();
    }
  });
  setTimeout(() => {
    if (visualizerWin && !visualizerWin.isDestroyed() && !visualizerWin.isVisible()) {
      visualizerWin.show();
    }
  }, 10000);

  visualizerWin.on('enter-full-screen', () => {
    if (visualizerWin && !visualizerWin.isDestroyed()) {
      visualizerWin.webContents.send('visualizer-fullscreen-change', true);
    }
  });

  visualizerWin.on('leave-full-screen', () => {
    if (visualizerWin && !visualizerWin.isDestroyed()) {
      visualizerWin.webContents.send('visualizer-fullscreen-change', false);
    }
  });

  visualizerWin.on('closed', () => {
    visualizerWin = null;
    notifyAllWindows('visualizer-closed');
  });
});

ipcMain.on('close-visualizer', () => {
  if (visualizerWin) {
    visualizerWin.close();
    visualizerWin = null;
  }
});

let visualizerPreFSBounds: { x: number; y: number; width: number; height: number } | null = null;

ipcMain.on('set-visualizer-fullscreen', (_event, enable: boolean) => {
  if (!visualizerWin || visualizerWin.isDestroyed()) return;
  const want = !!enable;
  if (want && !visualizerWin.isFullScreen()) {
    try {
      visualizerPreFSBounds = { ...visualizerWin.getBounds() };
    } catch { visualizerPreFSBounds = null; }
  }
  try {
    visualizerWin.setFullScreen(want);
  } catch { /* noop */ }
  // Verificación para ventanas sin marco transparentes: si salir no surtió
  // efecto, reintentar y restaurar los bounds previos al fullscreen.
  if (!want) {
    setTimeout(() => {
      if (!visualizerWin || visualizerWin.isDestroyed()) return;
      try {
        if (visualizerWin.isFullScreen()) {
          visualizerWin.setFullScreen(false);
        }
        if (visualizerPreFSBounds && !visualizerWin.isFullScreen()) {
          visualizerWin.setBounds(visualizerPreFSBounds);
        }
      } catch { /* noop */ }
    }, 350);
  }
});

ipcMain.on('visualizer-audio-data', (_event, data) => {
  if (visualizerWin && !visualizerWin.isDestroyed()) {
    visualizerWin.webContents.send('visualizer-audio-data', data);
  }
});

ipcMain.handle('get-visualizer-models', async () => {
  try {
    const devPath = path.join(__dirname, '../src/assets/3d_glb');
    const prodPath = path.join(DIST, 'assets/3d_glb');
    const modelsDir = fs.existsSync(devPath) ? devPath : (fs.existsSync(prodPath) ? prodPath : '');
    if (modelsDir && fs.existsSync(modelsDir)) {
      const files = fs.readdirSync(modelsDir);
      return files.filter(f => f.toLowerCase().endsWith('.glb') || f.toLowerCase().endsWith('.gltf'));
    }
  } catch (err) {
    console.error('Error reading 3D models:', err);
  }
  return ['default.glb'];
});

ipcMain.on('open-folder-selector', (event) => {
  if (folderSelectorWin) {
    folderSelectorWin.focus();
    return;
  }

  folderSelectorWin = new BrowserWindow({
    width: 480,
    height: 600,
    frame: false,
    transparent: true,
    alwaysOnTop: true,
    show: false,
    webPreferences: {
      preload: path.join(__dirname, 'preload.js'),
      webSecurity: false,
      contextIsolation: true,
      nodeIntegration: false,
    },
  })

  if (process.env.VITE_DEV_SERVER_URL) {
    folderSelectorWin.loadURL(`${process.env.VITE_DEV_SERVER_URL}?window=folder-selector`)
  } else {
    folderSelectorWin.loadFile(path.join(DIST, 'index.html'), { query: { window: 'folder-selector' } })
  }

  folderSelectorWin.on('closed', () => {
    folderSelectorWin = null;
    if (win && !win.isDestroyed()) {
      win.webContents.send('folder-selector-closed');
    }
  })
});

ipcMain.on('close-folder-selector', () => {
  if (folderSelectorWin) {
    folderSelectorWin.close();
    folderSelectorWin = null;
  }
});

ipcMain.on('resize-folder-selector', (event, width, height) => {
  if (folderSelectorWin) {
    folderSelectorWin.setSize(width, height, true);
    if (!folderSelectorWin.isVisible()) {
      folderSelectorWin.show();
    }
  }
});

ipcMain.on('folder-selector-selected', (event, folders: string[]) => {
  if (win && !win.isDestroyed()) {
    win.webContents.send('folders-loaded', folders);
  }
  if (folderSelectorWin) {
    folderSelectorWin.close();
    folderSelectorWin = null;
  }
});

ipcMain.handle('get-drives', async () => {
  if (process.platform === 'win32') {
    const drives = [];
    const volumeLabels = new Map<string, string>();
    try {
      const { stdout } = await execFileAsync('powershell.exe', [
        '-NoProfile',
        '-NonInteractive',
        '-Command',
        'Get-CimInstance Win32_LogicalDisk | ForEach-Object { "$($_.DeviceID)|$($_.VolumeName)" }',
      ], { windowsHide: true, timeout: 5000, encoding: 'utf8' });
      for (const line of stdout.split(/\r?\n/)) {
        const separator = line.indexOf('|');
        if (separator < 0) continue;
        const drive = line.slice(0, separator).trim().toUpperCase();
        const label = line.slice(separator + 1).trim();
        if (drive && label) volumeLabels.set(drive, label);
      }
    } catch (e) {
      // Keep listing drives by letter if volume labels cannot be queried.
    }

    for (let i = 65; i <= 90; i++) {
      const drive = String.fromCharCode(i) + ':\\';
      try {
        if (fs.existsSync(drive)) {
          const volumeLabel = volumeLabels.get(drive.slice(0, 2).toUpperCase());
          drives.push({ name: volumeLabel ? `${drive} (${volumeLabel})` : drive, path: drive });
        }
      } catch (e) {
        // ignore drives that are empty like DVD drives
      }
    }
    return drives;
  } else {
    const drives = [{ name: 'Root (/)', path: '/' }];
    const homeDir = app.getPath('home');
    if (homeDir) {
      drives.push({ name: `Home (${path.basename(homeDir)})`, path: homeDir });
    }
    // Check /media/username
    const username = process.env.USER || process.env.USERNAME || '';
    if (username) {
      const mediaDir = path.join('/media', username);
      if (fs.existsSync(mediaDir)) {
        try {
          const contents = fs.readdirSync(mediaDir);
          contents.forEach(item => {
            const fullPath = path.join(mediaDir, item);
            drives.push({ name: item, path: fullPath });
          });
        } catch (e) { }
      }
    }
    // Check /mnt
    if (fs.existsSync('/mnt')) {
      try {
        const contents = fs.readdirSync('/mnt');
        contents.forEach(item => {
          const fullPath = path.join('/mnt', item);
          drives.push({ name: `mnt/${item}`, path: fullPath });
        });
      } catch (e) { }
    }
    return drives;
  }
});

ipcMain.handle('read-directories', async (_event, dirPath) => {
  try {
    if (!fs.existsSync(dirPath)) return [];
    const stats = fs.statSync(dirPath);
    if (!stats.isDirectory()) return [];

    const items = fs.readdirSync(dirPath, { withFileTypes: true });
    return items
      .filter(item => item.isDirectory() && !item.name.startsWith('.') && item.name !== 'node_modules')
      .map(item => ({
        name: item.name,
        path: path.join(dirPath, item.name)
      }))
      .sort((a, b) => a.name.localeCompare(b.name));
  } catch (e) {
    console.error('Error reading directories:', e);
    return [];
  }
});

ipcMain.handle('scan-folders-recursive', async (_event, folderPaths: string[]) => {
  const filePaths: string[] = [];
  const allowedExtensions = /\.(mp3|wav|ogg|flac|mp4|mkv|mov)$/i;

  async function walk(dir: string) {
    try {
      const entries = await fs.promises.readdir(dir, { withFileTypes: true });
      for (const entry of entries) {
        const fullPath = path.join(dir, entry.name);
        if (entry.isDirectory()) {
          if (!entry.name.startsWith('.') && entry.name !== 'node_modules') {
            await walk(fullPath);
          }
        } else if (entry.isFile()) {
          if (allowedExtensions.test(entry.name)) {
            filePaths.push(fullPath);
          }
        }
      }
    } catch (e) {
      console.error('Error walking directory:', dir, e);
    }
  }

  for (const folderPath of folderPaths) {
    await walk(folderPath);
  }
  return filePaths;
});

ipcMain.on('open-url', (_event, url) => {
  shell.openExternal(url)
})

// File Dialogs — singleton: only one dialog open at a time, always on top
let fileDialogOpen = false;

// Helper: run a file dialog with alwaysOnTop enforcement (cross-platform)
// Ensures the dialog appears above ALL other windows on both Windows and Linux
// by temporarily raising the alwaysOnTop level of the sender window to the
// highest level ('screen-saver') before showing the dialog.
async function withAlwaysOnTopDialog<T>(senderWin: BrowserWindow | null, fn: (w: BrowserWindow) => Promise<T>): Promise<T> {
  if (!senderWin) return fn(win!);
  const wasAlwaysOnTop = senderWin.isAlwaysOnTop();
  // Raise to highest level so dialog is guaranteed on top
  if (!wasAlwaysOnTop) senderWin.setAlwaysOnTop(true);
  // 'screen-saver' is a higher level than 'normal' on Linux
  senderWin.setAlwaysOnTop(true, 'screen-saver' as any);
  senderWin.setVisibleOnAllWorkspaces(true);
  senderWin.focus();
  senderWin.moveTop();
  try {
    return await fn(senderWin);
  } finally {
    if (!wasAlwaysOnTop) senderWin.setAlwaysOnTop(false);
    senderWin.setVisibleOnAllWorkspaces(false);
  }
}

ipcMain.handle('open-file-dialog', async (event) => {
  if (fileDialogOpen) return [];
  fileDialogOpen = true;
  try {
    const senderWin = BrowserWindow.fromWebContents(event.sender) || win
    const result = await withAlwaysOnTopDialog(senderWin, (w) => dialog.showOpenDialog(w, {
      properties: ['openFile', 'multiSelections'],
      filters: [{ name: 'Music', extensions: ['mp3', 'wav', 'ogg', 'flac', 'mp4', 'mkv', 'mov'] }]
    }));
    if (result.canceled) return [];
    return result.filePaths;
  } finally {
    fileDialogOpen = false;
  }
})

ipcMain.handle('open-folder-dialog', async (event) => {
  if (fileDialogOpen) return [];
  fileDialogOpen = true;
  try {
    const senderWin = BrowserWindow.fromWebContents(event.sender) || win
    const result = await withAlwaysOnTopDialog(senderWin, (w) => dialog.showOpenDialog(w, {
      properties: ['openDirectory']
    }));
    if (result.canceled || result.filePaths.length === 0) return [];
    const folderPath = result.filePaths[0];
    const files = await fsp.readdir(folderPath);
    return files
      .filter(file => /\.(mp3|wav|ogg|flac|mp4|mkv|mov)$/i.test(file))
      .map(file => path.join(folderPath, file))
  } finally {
    fileDialogOpen = false;
  }
})

ipcMain.handle('save-playlist-dialog', async (event, tracksString, defaultName = 'Playlist') => {
  if (fileDialogOpen) return false;
  fileDialogOpen = true;
  try {
    const senderWin = BrowserWindow.fromWebContents(event.sender) || win
    if (senderWin) {
      const result = await withAlwaysOnTopDialog(senderWin, (w) => dialog.showSaveDialog(w, {
        defaultPath: defaultName,
        filters: [
          { name: 'M3U Playlists', extensions: ['m3u'] },
          { name: 'M3U Playlists (Unicode)', extensions: ['m3u8'] },
          { name: 'XML Sharable Playlists', extensions: ['xspf'] },
          { name: 'AIMP4 Playlist', extensions: ['aimppl4'] },
          { name: 'Winamp Playlists', extensions: ['pls'] },
        ]
      }));

      if (result.canceled || !result.filePath) return false;
      const tracks = JSON.parse(tracksString);
      let filePath = result.filePath;
      let ext = path.extname(filePath).toLowerCase();

      if (!ext) {
        ext = '.m3u';
        filePath += ext;
      }

      let content = '';
      if (ext === '.m3u' || ext === '.m3u8') {
        content = '#EXTM3U\n';
        tracks.forEach((t: any) => {
          content += `#EXTINF:-1,${t.artist ? t.artist + ' - ' : ''}${t.title}\n`;
          content += `${t.url.replace('media:', '')}\n`;
        });
      } else if (ext === '.pls') {
        content = '[playlist]\n';
        tracks.forEach((t: any, i: number) => {
          content += `File${i + 1}=${t.url.replace('media:', '')}\n`;
          content += `Title${i + 1}=${t.artist ? t.artist + ' - ' : ''}${t.title}\n`;
        });
        content += `NumberOfEntries=${tracks.length}\nVersion=2\n`;
      } else if (ext === '.xspf') {
        content = '<?xml version="1.0" encoding="UTF-8"?>\n<playlist version="1" xmlns="http://xspf.org/ns/0/">\n  <trackList>\n';
        tracks.forEach((t: any) => {
          content += `    <track>\n      <location>${t.url.replace('media:', '')}</location>\n      <title>${t.title}</title>\n      <creator>${t.artist}</creator>\n    </track>\n`;
        });
        content += '  </trackList>\n</playlist>';
      } else if (ext === '.aimppl4') {
        content = '# AIMP Playlist\n';
        tracks.forEach((t: any) => {
          content += `${t.url.replace('media:', '')}|${t.title}|${t.artist}\n`;
        });
      }

      await fsp.writeFile(filePath, content, ext === '.m3u8' ? 'utf8' : undefined);
      return true;
    }
    return false;
  } finally {
    fileDialogOpen = false;
  }
});

ipcMain.handle('load-playlist-dialog', async (event) => {
  if (fileDialogOpen) return null;
  fileDialogOpen = true;
  try {
    const senderWin = BrowserWindow.fromWebContents(event.sender) || win
    const result = await withAlwaysOnTopDialog(senderWin, (w) => dialog.showOpenDialog(w, {
      properties: ['openFile'],
      filters: [
        { name: 'Playlists', extensions: ['xspf', 'aimppl4', 'm3u', 'm3u8', 'pls'] }
      ]
    }));

    if (result.canceled || result.filePaths.length === 0) return null;
    const filePath = result.filePaths[0];
    const content = await fsp.readFile(filePath, 'utf8');
    const ext = path.extname(filePath).toLowerCase();
    const paths: string[] = [];

    if (ext === '.m3u' || ext === '.m3u8') {
      const lines = content.split('\n');
      lines.forEach(line => {
        line = line.trim();
        if (line && !line.startsWith('#')) paths.push(line);
      });
    } else if (ext === '.pls') {
      const lines = content.split('\n');
      lines.forEach(line => {
        line = line.trim();
        if (line.toLowerCase().startsWith('file')) {
          const parts = line.split('=');
          if (parts.length > 1) paths.push(parts[1].trim());
        }
      });
    } else if (ext === '.xspf') {
      const regex = /<location>(.*?)<\/location>/g;
      let match;
      while ((match = regex.exec(content)) !== null) if (match[1]) paths.push(match[1].trim());
    } else if (ext === '.aimppl4') {
      const lines = content.split('\n');
      lines.forEach(line => {
        line = line.trim();
        if (line && !line.startsWith('#')) {
          const parts = line.split('|');
          if (parts[0]) paths.push(parts[0].trim());
        }
      });
    }

    const dir = path.dirname(filePath);
    return {
      paths: paths.map(p => (p.startsWith('http') || path.isAbsolute(p)) ? p : path.resolve(dir, p)),
      name: path.parse(filePath).name
    };
  } finally {
    fileDialogOpen = false;
  }
});

ipcMain.handle('resolve-radio-url', async (_event, url) => {
  if (!url || !url.startsWith('http')) return url;

  const lowerUrl = url.toLowerCase();
  if (!lowerUrl.endsWith('.m3u') && !lowerUrl.endsWith('.m3u8') && !lowerUrl.endsWith('.pls')) {
    return url;
  }

  try {
    const response = await net.fetch(url);
    const text = await response.text();

    if (lowerUrl.endsWith('.m3u') || lowerUrl.endsWith('.m3u8')) {
      const lines = text.split('\n');
      for (let line of lines) {
        line = line.trim();
        if (line && !line.startsWith('#')) return line;
      }
    } else if (lowerUrl.endsWith('.pls')) {
      const lines = text.split('\n');
      for (let line of lines) {
        line = line.trim();
        if (line.toLowerCase().startsWith('file1=')) {
          return line.split('=')[1].trim();
        }
      }
    }
  } catch (e) {
    console.error('Error resolving radio URL:', e);
  }
  return url;
});

ipcMain.handle('get-cover', async (_event, filePath, includeEmbedded = true) => {
  if (!filePath || filePath.startsWith('http')) return null;
  try {
    const dir = path.dirname(filePath);
    const fileName = path.basename(filePath, path.extname(filePath));
    const files = fs.readdirSync(dir);

    // 1. Search for external images with same name as track or common names
    const coverPatterns = [
      new RegExp(`^${fileName}\\.(jpg|jpeg|png)$`, 'i'),
      /^cover\.(jpg|jpeg|png)$/i,
      /^folder\.(jpg|jpeg|png)$/i,
      /^album\.(jpg|jpeg|png)$/i
    ];

    for (const pattern of coverPatterns) {
      const match = files.find(f => pattern.test(f));
      if (match) {
        const fullPath = path.join(dir, match);
        // Replace all backslashes with forward slashes for safe CSS and URI handling
        const safePath = fullPath.replace(/\\/g, '/');
        return `media:${safePath}`;
      }
    }

    if (includeEmbedded) {
      const metadata = await mm.parseFile(filePath, { skipCovers: false });
      const picture = metadata.common.picture?.[0];
      if (picture) {
        const mimeType = picture.format.includes('/') ? picture.format : `image/${picture.format}`;
        return `data:${mimeType};base64,${Buffer.from(picture.data).toString('base64')}`;
      }
    }
  } catch (e) {
    console.error('Error finding cover:', e);
  }
  return null;
});

ipcMain.handle('get-file-info', async (_event, filePath, includeImage = true) => {
  if (!filePath || filePath.startsWith('http')) return null;
  try {
    const metadata = await mm.parseFile(filePath, { skipCovers: !includeImage });
    const stats = fs.statSync(filePath);

    let image = null;
    if (includeImage) {
      const picture = metadata.common.picture?.[0];
      if (picture) {
        const mimeType = picture.format.includes('/') ? picture.format : `image/${picture.format}`;
        image = `data:${mimeType};base64,${Buffer.from(picture.data).toString('base64')}`;
      }
    }

    return {
      size: (stats.size / (1024 * 1024)).toFixed(2), // MB
      format: path.extname(filePath).toUpperCase().replace('.', ''),
      sampleRate: metadata.format.sampleRate,
      bitrate: metadata.format.bitrate ? Math.round(metadata.format.bitrate / 1000) : 'N/A', // kbps
      vbr: (metadata.format as any).vbr ? 'VBR' : (metadata.format.codecProfile || 'CBR'),
      artist: metadata.common.artist || 'Unknown Artist',
      title: metadata.common.title || path.basename(filePath, path.extname(filePath)),
      year: metadata.common.year || 'N/A',
      label: metadata.common.label?.[0] || metadata.common.publisher || 'N/A',
      genre: metadata.common.genre?.[0] || 'N/A',
      channels: metadata.format.numberOfChannels === 1 ? 'Mono' : metadata.format.numberOfChannels === 2 ? 'Stereo' : `${metadata.format.numberOfChannels} Ch`,
      bitsPerSample: metadata.format.bitsPerSample ? `${metadata.format.bitsPerSample}-bit` : 'N/A',
      lossless: metadata.format.lossless ? 'Lossless' : 'Lossy',
      duration: metadata.format.duration,
      image: image // Return embedded image
    };
  } catch (e) {
    console.error('Error getting file info:', e);
    return null;
  }
});


app.on('window-all-closed', () => {
  if (process.platform !== 'darwin') {
    app.quit()
    win = null
  }
})

app.on('activate', () => {
  if (BrowserWindow.getAllWindows().length === 0) {
    createWindow()
  }
})

// Una sola copia abierta: dos instancias comparten perfil y se pisan los ajustes.
// Un segundo arranque solo trae al frente la ventana que ya existe.
const isPrimaryInstance = app.requestSingleInstanceLock();
if (!isPrimaryInstance) app.quit();

app.on('second-instance', () => {
  // Durante la pantalla de carga la ventana principal aún no debe mostrarse
  if (!win || win.isDestroyed() || splashWin) return;
  if (win.isMinimized()) win.restore();
  win.show();
  win.focus();
});

app.whenReady().then(() => {
  if (!isPrimaryInstance) return;

  // Global CORS interceptor for all HTTP/HTTPS traffic
  // This bypasses the Chromium Web Audio strict CORS check by ensuring every response has Access-Control-Allow-Origin: *
  session.defaultSession.webRequest.onHeadersReceived({
    urls: ['http://*/*', 'https://*/*']
  }, (details, callback) => {
    callback({
      responseHeaders: {
        ...details.responseHeaders,
        'Access-Control-Allow-Origin': ['*'],
        'Access-Control-Allow-Methods': ['GET, POST, OPTIONS'],
        'Access-Control-Allow-Headers': ['*']
      }
    });
  });

  createSplash();
  createWindow();

  let appReadyReceived = false;
  const appStartTime = Date.now();

  ipcMain.on('app-ready', () => {
    if (appReadyReceived) return;
    appReadyReceived = true;

    const elapsed = Date.now() - appStartTime;
    const minSplashMs = 5000;
    const remaining = Math.max(0, minSplashMs - elapsed);

    setTimeout(() => {
      if (splashWin && !splashWin.isDestroyed()) {
        splashWin.close();
      }
      if (win && !win.isDestroyed()) {
        win.show();
        if (process.platform !== 'linux') {
          win.setOpacity(0);
          let opacity = 0;
          const fadeInterval = setInterval(() => {
            opacity += 0.08;
            if (opacity >= 1) {
              opacity = 1;
              clearInterval(fadeInterval);
            }
            win?.setOpacity(opacity);
          }, 16);
        }
      }
    }, remaining);
  });

  // Fallback: show mainWindow even if app-ready never comes
  setTimeout(() => {
    if (!appReadyReceived) {
      appReadyReceived = true;
      if (splashWin && !splashWin.isDestroyed()) {
        splashWin.close();
      }
      if (win && !win.isDestroyed()) {
        win.show();
        win.setOpacity(1);
      }
    }
  }, 12000);
});

ipcMain.on('update-tray-status', (_event, isPlaying, trackTitle) => {
  if (tray) {
    tray.setToolTip(`OA Player${trackTitle ? ` - ${trackTitle}` : ''} (${isPlaying ? 'Playing' : 'Paused'})`);
  }
});
