"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
const electron_1 = require("electron");
// --------- Expose some API to the Renderer process ---------
electron_1.contextBridge.exposeInMainWorld('electronAPI', {
    // Store operations
    storeGet: (key) => electron_1.ipcRenderer.invoke('store-get', key),
    storeSet: (key, value) => electron_1.ipcRenderer.invoke('store-set', key, value),
    storeDelete: (key) => electron_1.ipcRenderer.invoke('store-delete', key),
    // Window operations
    openWindow: (arg) => electron_1.ipcRenderer.invoke('open-win', arg),
    createPopup: () => electron_1.ipcRenderer.invoke('create-popup'),
    closePopup: (windowId) => electron_1.ipcRenderer.invoke('close-popup', windowId),
    getWindowInfo: () => electron_1.ipcRenderer.invoke('get-window-info'),
    // Window controls for frameless windows
    windowMinimize: (windowId) => electron_1.ipcRenderer.invoke('window-minimize', windowId),
    windowMaximize: (windowId) => electron_1.ipcRenderer.invoke('window-maximize', windowId),
    windowClose: (windowId) => electron_1.ipcRenderer.invoke('window-close', windowId),
    windowSetAlwaysOnTop: (windowId, alwaysOnTop) => electron_1.ipcRenderer.invoke('window-set-always-on-top', windowId, alwaysOnTop),
    // System tray operations
    hideToTray: () => electron_1.ipcRenderer.invoke('hide-to-tray'),
    showFromTray: () => electron_1.ipcRenderer.invoke('show-from-tray'),
    // Dialog operations
    showDialog: (options) => electron_1.ipcRenderer.invoke('show-dialog', options),
    showFileDialog: (options) => electron_1.ipcRenderer.invoke('show-file-dialog', options),
    // Text monitoring operations
    textMonitorStart: () => electron_1.ipcRenderer.invoke('text-monitor-start'),
    textMonitorStop: () => electron_1.ipcRenderer.invoke('text-monitor-stop'),
    textMonitorStatus: () => electron_1.ipcRenderer.invoke('text-monitor-status'),
    textMonitorTrigger: () => electron_1.ipcRenderer.invoke('text-monitor-trigger'),
    textMonitorGetClipboard: () => electron_1.ipcRenderer.invoke('text-monitor-get-clipboard'),
    textMonitorWriteClipboard: (content) => electron_1.ipcRenderer.invoke('text-monitor-write-clipboard', content),
    // Update operations
    checkForUpdates: () => electron_1.ipcRenderer.send('ipc-message', 'check-for-updates'),
    downloadUpdate: () => electron_1.ipcRenderer.send('ipc-message', 'download-update'),
    installUpdate: () => electron_1.ipcRenderer.send('ipc-message', 'install-update'),
    // Listeners
    onUpdateAvailable: (callback) => {
        electron_1.ipcRenderer.on('update-available', callback);
    },
    onUpdateDownloaded: (callback) => {
        electron_1.ipcRenderer.on('update-downloaded', callback);
    },
    onMainProcessMessage: (callback) => {
        electron_1.ipcRenderer.on('main-process-message', (_, message) => callback(message));
    },
    onTextSelectionDetected: (callback) => {
        electron_1.ipcRenderer.on('text-selection-detected', (_, data) => callback(data));
    },
    onClipboardContentChanged: (callback) => {
        electron_1.ipcRenderer.on('clipboard-content-changed', (_, data) => callback(data));
    }
});
// --------- Preload scripts loading ---------
function domReady(condition = ['complete', 'interactive']) {
    return new Promise(resolve => {
        if (condition.includes(document.readyState)) {
            resolve(true);
        }
        else {
            document.addEventListener('readystatechange', () => {
                if (condition.includes(document.readyState)) {
                    resolve(true);
                }
            });
        }
    });
}
const safeDOM = {
    append(parent, child) {
        if (!Array.from(parent.children).find(e => e === child)) {
            return parent.appendChild(child);
        }
    },
    remove(parent, child) {
        if (Array.from(parent.children).find(e => e === child)) {
            return parent.removeChild(child);
        }
    },
};
/**
 * https://tobiasahlin.com/spinkit
 * https://connoratherton.com/loaders
 * https://projects.lukehaas.me/css-loaders
 * https://matejkustec.animista.net/
 */
function useLoading() {
    const className = `loaders-css__square-spin`;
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
    `;
    const oStyle = document.createElement('style');
    const oDiv = document.createElement('div');
    oStyle.id = 'app-loading-style';
    oStyle.innerHTML = styleContent;
    oDiv.className = 'app-loading-wrap';
    oDiv.innerHTML = `<div class="${className}"><div></div></div>`;
    return {
        appendLoading() {
            safeDOM.append(document.head, oStyle);
            safeDOM.append(document.body, oDiv);
        },
        removeLoading() {
            safeDOM.remove(document.head, oStyle);
            safeDOM.remove(document.body, oDiv);
        },
    };
}
// ----------------------------------------------------------------------
const { appendLoading, removeLoading } = useLoading();
domReady().then(appendLoading);
window.onmessage = ev => {
    ev.data.payload === 'removeLoading' && removeLoading();
};
setTimeout(removeLoading, 4999);
//# sourceMappingURL=index.js.map