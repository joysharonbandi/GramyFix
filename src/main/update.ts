import { BrowserWindow } from 'electron'
import { autoUpdater } from 'electron-updater'

export function update(win: BrowserWindow) {
  // When set to false, the update download will be triggered through the API
  autoUpdater.autoDownload = false

  autoUpdater.on('error', (err) => {
    console.log('Error in auto-updater. ' + err)
  })

  autoUpdater.on('update-available', () => {
    console.log('Update available')
    win.webContents.send('update-available')
  })

  autoUpdater.on('update-downloaded', () => {
    console.log('Update downloaded')
    win.webContents.send('update-downloaded')
  })

  // IPC handlers for update operations
  win.webContents.on('ipc-message', (_event, channel) => {
    if (channel === 'check-for-updates') {
      autoUpdater.checkForUpdates()
    }
    if (channel === 'download-update') {
      autoUpdater.downloadUpdate()
    }
    if (channel === 'install-update') {
      autoUpdater.quitAndInstall()
    }
  })
} 