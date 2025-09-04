import 'dotenv/config'
import { app, BrowserWindow, shell, ipcMain, Menu, Tray, nativeImage, dialog } from 'electron'
import { clipboard } from 'electron'
import { release } from 'node:os'
import { join } from 'node:path'
import { update } from './update'
import { store } from './store'
import { TextMonitor } from './textMonitor'
import { exec } from 'child_process'

// The built directory structure
//
// ├─┬ dist-electron
// │ ├─┬ main
// │ │ └── index.js    > Electron-Main
// │ └─┬ preload
// │   └── index.js    > Preload-Scripts
// ├─┬ dist
// │ └── index.html    > Electron-Renderer
//
process.env.DIST_ELECTRON = join(__dirname, '../')
process.env.DIST = join(process.env.DIST_ELECTRON, '../dist/renderer')
process.env.VITE_PUBLIC = process.env.VITE_DEV_SERVER_URL
  ? join(process.env.DIST_ELECTRON, '../public')
  : process.env.DIST

// Disable GPU Acceleration for Windows 7
if (release().startsWith('6.1')) app.disableHardwareAcceleration()

// Set application name for Windows 10+ notifications
if (process.platform === 'win32') app.setName(app.getName())

if (!app.requestSingleInstanceLock()) {
  app.quit()
  process.exit(0)
}

let win: BrowserWindow | null = null
let tray: Tray | null = null
let menuBarWindow: BrowserWindow | null = null
let popupWindows: BrowserWindow[] = []
let textMonitor: TextMonitor | null = null
let clipboardHistory: string[] = []

// Here, you can also use other preload
const preload = join(__dirname, '../preload/index.js')
const url = process.env.VITE_DEV_SERVER_URL
const indexHtml = join(process.env.DIST, 'index.html')

// Check if we're in development mode
const isDev = process.env.NODE_ENV === 'development' || !app.isPackaged

// Debug logging for production
if (!isDev) {
  console.log('Production build detected')
  console.log('Preload path:', preload)
  console.log('Index HTML path:', indexHtml)
  console.log('Current directory:', __dirname)
  console.log('DIST env:', process.env.DIST)
}

// Function to load the appropriate URL/file
function loadAppContent(window: BrowserWindow, hash: string = '') {
  try {
    if (isDev && url) {
      // Development: load from Vite dev server
      console.log('Loading development URL:', `${url}${hash ? `#${hash}` : ''}`)
      window.loadURL(`${url}${hash ? `#${hash}` : ''}`)
    } else {
      // Production: load from built files
      console.log('Loading production file:', indexHtml, 'with hash:', hash)
      window.loadFile(indexHtml, { hash })
    }

    // Add error handling for failed loads
    window.webContents.on('did-fail-load', (_event, errorCode, errorDescription, validatedURL) => {
      console.error('Failed to load content:', {
        errorCode,
        errorDescription,
        validatedURL,
        isDev,
        url,
        indexHtml
      })
    })

    // Add success logging
    window.webContents.on('did-finish-load', () => {
      console.log('Content loaded successfully for window:', window.id)
    })

  } catch (error) {
    console.error('Error in loadAppContent:', error)
  }
}

// Function to send clipboard events to all windows
function sendClipboardToAllWindows(content: string) {
  // Add to central clipboard history
  clipboardHistory.unshift(content)
  clipboardHistory = clipboardHistory.slice(0, 20) // Keep last 20 items
  
  // Send to main window
  if (win) {
    win.webContents.send('clipboard-content-changed', {
      content,
      timestamp: Date.now()
    })
  }
  
  // Send to all popup windows
  popupWindows.forEach(popup => {
    popup.webContents.send('clipboard-content-changed', {
      content,
      timestamp: Date.now()
    })
  })
}

function positionWindowAtTray(win: BrowserWindow) {
  if (!tray) return
  try {
    const trayBounds = tray.getBounds()
    const winBounds = win.getBounds()
    const x = Math.round(trayBounds.x + trayBounds.width / 2 - winBounds.width / 2)
    const y = Math.round(trayBounds.y + trayBounds.height + 4)
    win.setPosition(Math.max(0, x), Math.max(0, y))
  } catch {}
}

function createMenuBarWindow() {
  if (menuBarWindow && !menuBarWindow.isDestroyed()) return menuBarWindow
  menuBarWindow = new BrowserWindow({
    width: 400,
    height: 400,
    frame: false,
    transparent: true,
    alwaysOnTop: true,
    resizable: false,
    show: false,
    skipTaskbar: true,
    hasShadow: false,
    webPreferences: {
      preload,
      nodeIntegration: false,
      contextIsolation: true,
    },
    // Native macOS appearance
    titleBarStyle: 'hidden',
    vibrancy: 'menu',
    visualEffectState: 'active',
    backgroundColor: '#00000000',
  })

  // Set window level to float above regular windows
  if (process.platform === 'darwin') {
    menuBarWindow.setWindowButtonVisibility(false)
    menuBarWindow.setVisibleOnAllWorkspaces(true, {
      visibleOnFullScreen: true
    })
  }

  loadAppContent(menuBarWindow, 'popup')

  menuBarWindow.on('blur', () => {
    // Auto-hide when lost focus to behave like a menu bar popover
    try { menuBarWindow?.hide() } catch {}
  })

  menuBarWindow.on('closed', () => {
    menuBarWindow = null
  })

  return menuBarWindow
}

function showMenuBarWindowWithContent(content: string) {
  if (!content || !content.trim()) return
  const win = createMenuBarWindow()!
  positionWindowAtTray(win)
  win.show()
  win.focus()
  if (win.webContents.isLoading()) {
    win.webContents.once('did-finish-load', () => {
      win.webContents.send('rephrase-input', { content })
    })
  } else {
    win.webContents.send('rephrase-input', { content })
  }
}

// Create system tray
function createTray() {
  const iconPath = process.env.VITE_PUBLIC 
    ? join(process.env.VITE_PUBLIC, 'favicon.ico')
    : join(__dirname, '../public/favicon.ico')
  
  const icon = nativeImage.createFromPath(iconPath)
  const trayImg = icon.resize({ width: 18, height: 18 })
  if (process.platform === 'darwin') {
    try { trayImg.setTemplateImage(true) } catch {}
  }
  tray = new Tray(trayImg)
  try { tray.setTitle('Gramy') } catch {}
  
  const contextMenu = Menu.buildFromTemplate([
    {
      label: 'Show Main Window',
      click: () => {
        if (win) {
          win.show()
          win.focus()
        }
      }
    },
    {
      label: 'Create Popup Window',
      click: () => {
        createMenuBarWindow(); positionWindowAtTray(menuBarWindow!) ; menuBarWindow?.show();
      }
    },
    { type: 'separator' },
    {
      label: 'Quit',
      click: () => {
        app.quit()
      }
    }
  ])
  
  tray.setContextMenu(contextMenu)
  tray.setToolTip('Gramy')
  
  tray.on('click', () => {
    const w = createMenuBarWindow()!
    if (w.isVisible()) {
      w.hide()
    } else {
      positionWindowAtTray(w)
      w.show(); w.focus()
    }
  })
}

// Create popup window (frameless, always-on-top)
function createPopupWindow(x?: number, y?: number) {
  const popup = new BrowserWindow({
    width: 500,
    height: 500,
    frame: false,
    alwaysOnTop: true,
    resizable: false,
    webPreferences: {
      preload,
      nodeIntegration: false,
      contextIsolation: true,
    },
    show: false,
    skipTaskbar: true,
  })

  loadAppContent(popup, 'popup')

  popup.once('ready-to-show', () => {
    if (typeof x === 'number' && typeof y === 'number') {
      popup.setPosition(Math.max(0, x - 200), Math.max(0, y + 12))
    }
    popup.show()
    
    // Open DevTools for popup in development mode
    if (isDev) {
      popup.webContents.openDevTools()
    }
  })

  popup.on('closed', () => {
    const index = popupWindows.indexOf(popup)
    if (index > -1) {
      popupWindows.splice(index, 1)
    }
  })

  popupWindows.push(popup)
  return popup
}

function showPopupWithContent(content: string) { showMenuBarWindowWithContent(content) }

// Create application menu
function createMenu() {
  const template: Electron.MenuItemConstructorOptions[] = [
    {
      label: 'File',
      submenu: [
        {
          label: 'New Window',
          accelerator: 'CmdOrCtrl+N',
          click: () => {
            createWindow()
          }
        },
        {
          label: 'Create Popup',
          accelerator: 'CmdOrCtrl+P',
          click: () => {
            createPopupWindow()
          }
        },
        { type: 'separator' },
        {
          label: 'Quit',
          accelerator: process.platform === 'darwin' ? 'Cmd+Q' : 'Ctrl+Q',
          click: () => {
            app.quit()
          }
        }
      ]
    },
    {
      label: 'Edit',
      submenu: [
        { role: 'undo' },
        { role: 'redo' },
        { type: 'separator' },
        { role: 'cut' },
        { role: 'copy' },
        { role: 'paste' }
      ]
    },
    {
      label: 'View',
      submenu: [
        { role: 'reload' },
        { role: 'forceReload' },
        { role: 'toggleDevTools' },
        { type: 'separator' },
        { role: 'resetZoom' },
        { role: 'zoomIn' },
        { role: 'zoomOut' },
        { type: 'separator' },
        { role: 'togglefullscreen' }
      ]
    },
    {
      label: 'Window',
      submenu: [
        { role: 'minimize' },
        { role: 'close' }
      ]
    }
  ]

  if (process.platform === 'darwin') {
    template.unshift({
      label: app.getName(),
      submenu: [
        { role: 'about' },
        { type: 'separator' },
        { role: 'services' },
        { type: 'separator' },
        { role: 'hide' },
        { role: 'hideOthers' },
        { role: 'unhide' },
        { type: 'separator' },
        { role: 'quit' }
      ]
    })
  }

  const menu = Menu.buildFromTemplate(template)
  Menu.setApplicationMenu(menu)
}

async function createWindow() {
  win = new BrowserWindow({
    title: 'Gramy',
    icon: process.env.VITE_PUBLIC ? join(process.env.VITE_PUBLIC, 'favicon.ico') : undefined,
    webPreferences: {
      preload,
      // Warning: Enable nodeIntegration and disable contextIsolation is not secure in production
      // Consider using contextBridge.exposeInMainWorld
      // Read more on https://www.electronjs.org/docs/latest/tutorial/context-isolation
      nodeIntegration: false,
      contextIsolation: true,
    },
    width: 1200,
    height: 800,
    minWidth: 800,
    minHeight: 600,
    show: false,
    autoHideMenuBar: true,
    alwaysOnTop: isDev, // ← Add this line to make it always on top in dev mode
    ...(process.platform === 'linux' && process.env.VITE_PUBLIC ? { icon: join(process.env.VITE_PUBLIC, 'favicon.ico') } : {}),
  })

  // Load the appropriate URL based on development or production mode
  loadAppContent(win)

  // Test actively push message to the Electron-Renderer
  win.webContents.on('did-finish-load', () => {
    win?.webContents.send('main-process-message', new Date().toLocaleString())
  })

  // Make all links open with the browser, not with the application
  win.webContents.setWindowOpenHandler(({ url }) => {
    if (url.startsWith('https:')) shell.openExternal(url)
    return { action: 'deny' }
  })

  win.once('ready-to-show', () => {
    win?.show()
    
    // Initialize text monitoring after window is ready
    if (win && !textMonitor) {
      textMonitor = new TextMonitor(
        win,
        sendClipboardToAllWindows,
        (content: string) => {
          showPopupWithContent(content)
        }
      )
      textMonitor.initialize().catch((error) => {
        console.error('Failed to initialize text monitoring:', error)
        // Show error dialog to user
        dialog.showErrorBox('Text Monitoring Error', 
          'Failed to initialize global text monitoring. Some features may not work properly.')
      })
    }
  })

  win.on('closed', () => {
    // Stop text monitoring when window is closed
    if (textMonitor) {
      textMonitor.stop()
      textMonitor = null
    }
    win = null
  })

  // Apply electron-updater
  update(win)
}

app.whenReady().then(() => {
  console.log("inside when ready")
  // macOS: hide dock for menu bar style app
  if (process.platform === 'darwin' && app.dock) {
    try { app.dock.hide() } catch {}
  }
  createTray()
  createMenu()
  // Register global hotkey for selection trigger
  try {
    const { globalShortcut } = require('electron')
    const registered = globalShortcut.register('CommandOrControl+G', async () => {
      try {
        // On macOS, simulate Cmd+C to copy current selection from frontmost app
        if (process.platform === 'darwin') {
          exec("osascript -e 'tell application \"System Events\" to keystroke \"c\" using command down'", async (error) => {
            if (error) {
              console.error('Global hotkey simulate copy error:', error)
              // Fallback: try reading existing clipboard and show popup
              const content = clipboard.readText()
              showMenuBarWindowWithContent(content)
              return
            }
            // After copy, give the clipboard a moment to update
            setTimeout(async () => {
              const content = clipboard.readText()
              showMenuBarWindowWithContent(content)
            }, 150)
          })
          return
        }
        // Non-macOS: read clipboard and show popup
        const content = clipboard.readText()
        showMenuBarWindowWithContent(content)
      } catch (e) {
        console.error('Global hotkey handler error:', e)
      }
    })
    if (!registered) {
      console.warn('Failed to register global hotkey CommandOrControl+G')
    }
  } catch (e) {
    console.error('Error registering global hotkey:', e)
  }
})

app.on('ready', () => {
  try {
    if (tray) tray.setTitle('Gramy')
  } catch {}
  // Pre-create the menu bar window so first click is instant
  try { createMenuBarWindow() } catch {}
})

app.on('window-all-closed', () => {
  if (process.platform !== 'darwin') app.quit()
})

app.on('will-quit', () => {
  try {
    const { globalShortcut } = require('electron')
    globalShortcut.unregisterAll()
  } catch {}
})

app.on('second-instance', () => {
  if (win) {
    // Focus on the main window if the user tried to open another
    if (win.isMinimized()) win.restore()
    win.focus()
  }
})

app.on('activate', () => {
  const allWindows = BrowserWindow.getAllWindows()
  if (allWindows.length) {
    allWindows[0].focus()
  } else {
    createWindow()
  }
})

// New window example arg: new windows url
ipcMain.handle('open-win', (_, arg) => {
  const childWindow = new BrowserWindow({
    webPreferences: {
      preload,
      nodeIntegration: false,
      contextIsolation: true,
    },
  })

  loadAppContent(childWindow, arg)
})

// IPC handlers for store operations
ipcMain.handle('store-get', async (_, key) => {
  return store.get(key)
})

ipcMain.handle('store-set', async (_, key, value) => {
  store.set(key, value)
  return true
})

ipcMain.handle('store-delete', async (_, key) => {
  store.delete(key)
  return true
})

// IPC handlers for window operations
ipcMain.handle('create-popup', () => {
  return createPopupWindow()
})

ipcMain.handle('close-popup', (_, windowId) => {
  const popup = popupWindows.find(w => w.id === windowId)
  if (popup) {
    popup.close()
    return true
  }
  return false
})

ipcMain.handle('get-window-info', () => {
  return {
    mainWindow: win ? { id: win.id, isVisible: win.isVisible() } : null,
    popupWindows: popupWindows.map(w => ({ id: w.id, isVisible: w.isVisible() }))
  }
})

ipcMain.handle('show-dialog', async (_, options) => {
  const result = await dialog.showMessageBox(win!, options)
  return result
})

ipcMain.handle('show-file-dialog', async (_, options) => {
  const result = await dialog.showOpenDialog(win!, options)
  return result
})

// IPC handlers for system tray
ipcMain.handle('hide-to-tray', () => {
  if (win) {
    win.hide()
    return true
  }
  return false
})

ipcMain.handle('show-from-tray', () => {
  if (win) {
    win.show()
    win.focus()
    return true
  }
  return false
})

// Handle window controls for frameless windows
ipcMain.handle('window-minimize', (_, windowId) => {
  const targetWindow = windowId === 'main' ? win : popupWindows.find(w => w.id === windowId)
  if (targetWindow) {
    targetWindow.minimize()
    return true
  }
  return false
})

ipcMain.handle('window-maximize', (_, windowId) => {
  const targetWindow = windowId === 'main' ? win : popupWindows.find(w => w.id === windowId)
  if (targetWindow) {
    if (targetWindow.isMaximized()) {
      targetWindow.unmaximize()
    } else {
      targetWindow.maximize()
    }
    return true
  }
  return false
})

ipcMain.handle('window-close', (_, windowId) => {
  const targetWindow = windowId === 'main' ? win : popupWindows.find(w => w.id === windowId)
  if (targetWindow) {
    targetWindow.close()
    return true
  }
  return false
})

ipcMain.handle('window-set-always-on-top', (_, windowId, alwaysOnTop) => {
  const targetWindow = windowId === 'main' ? win : popupWindows.find(w => w.id === windowId)
  if (targetWindow) {
    targetWindow.setAlwaysOnTop(alwaysOnTop)
    return true
  }
  return false
})

// IPC handlers for text monitoring
ipcMain.handle('text-monitor-start', async () => {
  if (textMonitor && !textMonitor.isActive()) {
    await textMonitor.initialize()
    return true
  }
  return false
})

ipcMain.handle('text-monitor-stop', () => {
  if (textMonitor) {
    textMonitor.stop()
    return true
  }
  return false
})

ipcMain.handle('text-monitor-status', () => {
  return {
    isActive: textMonitor ? textMonitor.isActive() : false,
    platform: process.platform
  }
})

ipcMain.handle('text-monitor-trigger', async () => {
  if (textMonitor) {
    await textMonitor.triggerTextSelection()
    return true
  }
  return false
})

ipcMain.handle('text-monitor-get-clipboard', async () => {
  if (textMonitor) {
    return await textMonitor.getClipboardContent()
  }
  return ''
})

ipcMain.handle('text-monitor-write-clipboard', async (_, content: string) => {
  if (textMonitor) {
    await textMonitor.writeToClipboard(content)
    return true
  }
  return false
})

// IPC handler to get clipboard history
ipcMain.handle('get-clipboard-history', () => {
  return clipboardHistory
})

// API key management handlers
ipcMain.handle('get-api-key', async () => {
  return await store.get('gemini_api_key') || null
})

ipcMain.handle('set-api-key', async (_, apiKey: string) => {
  try {
    await store.set('gemini_api_key', apiKey)
    return true
  } catch (error) {
    console.error('Error setting API key:', error)
    return false
  }
})

ipcMain.handle('has-api-key', async () => {
  const apiKey = await store.get('gemini_api_key')
  return !!apiKey
})

// New: IPC handler for AI rephrasing via Gemini
ipcMain.handle('ai-rephrase', async (_event, { text, variants = 3 }: { text: string; variants?: number }) => {
  try {
    // Get API key from store
    const apiKey = await store.get('gemini_api_key');
    if (!apiKey) {
      throw new Error('No API key found. Please set your Gemini API key in settings.');
    }

    // Dynamically import to avoid CJS/ESM issues
    const { GoogleGenerativeAI } = await import('@google/generative-ai');
    
    const genAI = new GoogleGenerativeAI(apiKey);
    const model = genAI.getGenerativeModel({ model: 'gemini-1.5-flash' });

    const prompt = `You are a text rephrasing assistant. Rephrase the following text in ${variants} different ways. Each rephrasing should maintain the same meaning but use different words and sentence structures. Return ONLY a JSON array of strings, no other text.

Text to rephrase: "${text}"

Return format: ["rephrased version 1", "rephrased version 2", "rephrased version 3"]`;

    const result = await model.generateContent(prompt);
    const response = await result.response;
    const textResponse = response.text();

    // Try to parse as JSON first
    try {
      const jsonMatch = textResponse.match(/\[.*\]/s);
      if (jsonMatch) {
        const parsed = JSON.parse(jsonMatch[0]);
        if (Array.isArray(parsed) && parsed.every(item => typeof item === 'string')) {
          return parsed;
        }
      }
    } catch (parseError) {
      console.log('JSON parsing failed, trying newline split:', parseError);
    }

    // Fallback: split by newlines and clean up
    const lines = textResponse.split('\n').filter(line => line.trim());
    const cleanedLines = lines.map(line => line.replace(/^[-*•]\s*/, '').trim()).filter(line => line.length > 0);
    
    return cleanedLines.slice(0, variants);
  } catch (error: any) {
    console.error('AI rephrase error:', error);
    throw error;
  }
}); 

// New: IPC handler to simulate paste into frontmost app (macOS only)
ipcMain.handle('simulate-paste', async () => {
  if (process.platform !== 'darwin') {
    return false;
  }
  return await new Promise<boolean>((resolve) => {
    try {
      // Hide current focused window (likely our popup) so previous app becomes frontmost
      const focused = BrowserWindow.getFocusedWindow();
      if (focused) {
        try { focused.hide(); } catch {}
      }

      // Small delay to ensure window focus changes
      setTimeout(() => {
        try {
          // Send Cmd+V via AppleScript
          exec("osascript -e 'tell application \"System Events\" to keystroke \"v\" using command down'", (error) => {
            if (error) {
              console.error('simulate-paste error:', error);
              resolve(false);
              return;
            }
            resolve(true);
          });
        } catch (e) {
          console.error('simulate-paste exception:', e);
          resolve(false);
        }
      }, 100);
    } catch (e) {
      console.error('simulate-paste outer error:', e);
      resolve(false);
    }
  });
}); 