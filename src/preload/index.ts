import { contextBridge, ipcRenderer } from 'electron'

// --------- Expose some API to the Renderer process ---------
contextBridge.exposeInMainWorld('electronAPI', {
  // Store operations
  storeGet: (key: string) => ipcRenderer.invoke('store-get', key),
  storeSet: (key: string, value: any) => ipcRenderer.invoke('store-set', key, value),
  storeDelete: (key: string) => ipcRenderer.invoke('store-delete', key),
  
  // Window operations
  openWindow: (arg: string) => ipcRenderer.invoke('open-win', arg),
  createPopup: () => ipcRenderer.invoke('create-popup'),
  closePopup: (windowId: number) => ipcRenderer.invoke('close-popup', windowId),
  getWindowInfo: () => ipcRenderer.invoke('get-window-info'),
  
  // Window controls for frameless windows
  windowMinimize: (windowId: string | number) => ipcRenderer.invoke('window-minimize', windowId),
  windowMaximize: (windowId: string | number) => ipcRenderer.invoke('window-maximize', windowId),
  windowClose: (windowId: string | number) => ipcRenderer.invoke('window-close', windowId),
  windowSetAlwaysOnTop: (windowId: string | number, alwaysOnTop: boolean) => 
    ipcRenderer.invoke('window-set-always-on-top', windowId, alwaysOnTop),
  
  // System tray operations
  hideToTray: () => ipcRenderer.invoke('hide-to-tray'),
  showFromTray: () => ipcRenderer.invoke('show-from-tray'),
  
  // Dialog operations
  showDialog: (options: any) => ipcRenderer.invoke('show-dialog', options),
  showFileDialog: (options: any) => ipcRenderer.invoke('show-file-dialog', options),
  
  // Text monitoring operations
  textMonitorStart: () => ipcRenderer.invoke('text-monitor-start'),
  textMonitorStop: () => ipcRenderer.invoke('text-monitor-stop'),
  textMonitorStatus: () => ipcRenderer.invoke('text-monitor-status'),
  textMonitorTrigger: () => ipcRenderer.invoke('text-monitor-trigger'),
  textMonitorGetClipboard: () => ipcRenderer.invoke('text-monitor-get-clipboard'),
  textMonitorWriteClipboard: (content: string) => ipcRenderer.invoke('text-monitor-write-clipboard', content),
  getClipboardHistory: () => ipcRenderer.invoke('get-clipboard-history'),

  // AI operations
  aiRephrase: (text: string, variants?: number) => ipcRenderer.invoke('ai-rephrase', { text, variants }),
  simulatePaste: () => ipcRenderer.invoke('simulate-paste'),
  
  // Update operations
  checkForUpdates: () => ipcRenderer.send('ipc-message', 'check-for-updates'),
  downloadUpdate: () => ipcRenderer.send('ipc-message', 'download-update'),
  installUpdate: () => ipcRenderer.send('ipc-message', 'install-update'),
  
  // Listeners
  onUpdateAvailable: (callback: () => void) => {
    ipcRenderer.on('update-available', callback)
  },
  onUpdateDownloaded: (callback: () => void) => {
    ipcRenderer.on('update-downloaded', callback)
  },
  onMainProcessMessage: (callback: (message: string) => void) => {
    ipcRenderer.on('main-process-message', (_, message) => callback(message))
  },
  onTextSelectionDetected: (callback: (data: any) => void) => {
    ipcRenderer.on('text-selection-detected', (_, data) => callback(data))
  },
  onClipboardContentChanged: (callback: (data: any) => void) => {
    ipcRenderer.on('clipboard-content-changed', (_, data) => callback(data))
  },
  onRephraseInput: (callback: (data: { content: string }) => void) => {
    ipcRenderer.on('rephrase-input', (_, data) => callback(data))
  },
  // API key management
  getApiKey: () => ipcRenderer.invoke('get-api-key'),
  setApiKey: (apiKey: string) => ipcRenderer.invoke('set-api-key', apiKey),
  hasApiKey: () => ipcRenderer.invoke('has-api-key'),
})

// --------- Preload scripts loading ---------
function domReady(condition: DocumentReadyState[] = ['complete', 'interactive']) {
  return new Promise(resolve => {
    if (condition.includes(document.readyState)) {
      resolve(true)
    } else {
      document.addEventListener('readystatechange', () => {
        if (condition.includes(document.readyState)) {
          resolve(true)
        }
      })
    }
  })
}

const safeDOM = {
  append(parent: HTMLElement, child: HTMLElement) {
    if (!Array.from(parent.children).find(e => e === child)) {
      return parent.appendChild(child)
    }
    return child
  },
  remove(parent: HTMLElement, child: HTMLElement) {
    if (Array.from(parent.children).find(e => e === child)) {
      return parent.removeChild(child)
    }
    return child
  },
}

/**
 * https://tobiasahlin.com/spinkit
 * https://connoratherton.com/loaders
 * https://projects.lukehaas.me/css-loaders
 * https://matejkustec.animista.net/
 */
function useLoading() {
  const className = `loaders-css__square-spin`
  const styleContent = `
@keyframes square-spin {
  25% { transform: perspective(100px) rotateX(180deg) rotateY(0); }
  50% { transform: perspective(100px) rotateX(180deg) rotateY(180deg); }
  75% { transform: perspective(100px) rotateX(0) rotateY(180deg); }
  100% { transform: perspective(100px) rotateX(0) rotateY(0); }
}
.${className} > div {
  animation-fill-mode: both;
  width: 50px;
  height: 50px;
  background: #fff;
  animation: square-spin 3s 0s cubic-bezier(0.09, 0.57, 0.49, 0.9) infinite;
}
.app-loading-wrap {
  position: fixed;
  top: 0;
  left: 0;
  width: 100vw;
  height: 100vh;
  display: flex;
  align-items: center;
  justify-content: center;
  background: #282c34;
  z-index: 9;
}
    `
  const oStyle = document.createElement('style')
  const oDiv = document.createElement('div')

  oStyle.id = 'app-loading-style'
  oStyle.innerHTML = styleContent
  oDiv.className = 'app-loading-wrap'
  oDiv.innerHTML = `<div class="${className}"><div></div></div>`

  return {
    appendLoading() {
      safeDOM.append(document.head, oStyle)
      safeDOM.append(document.body, oDiv)
    },
    removeLoading() {
      safeDOM.remove(document.head, oStyle)
      safeDOM.remove(document.body, oDiv)
    },
  }
}

// ----------------------------------------------------------------------

const { appendLoading, removeLoading } = useLoading()
domReady().then(appendLoading)

window.onmessage = ev => {
  ev.data.payload === 'removeLoading' && removeLoading()
}

setTimeout(removeLoading, 4999) 