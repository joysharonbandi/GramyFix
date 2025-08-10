import { GlobalKeyboardListener } from 'node-global-key-listener'
import { BrowserWindow, clipboard } from 'electron'

export class TextMonitor {
  private keyboardListener: GlobalKeyboardListener | null = null
  private clipboardInterval: NodeJS.Timeout | null = null
  private lastClipboardContent: string = ''
  private isMonitoring: boolean = false
  private mainWindow: BrowserWindow | null = null
  private onClipboardChange: ((content: string) => void) | null = null
  private onSelectionDetected: ((content: string) => void) | null = null

  constructor(mainWindow: BrowserWindow, onClipboardChange?: (content: string) => void, onSelectionDetected?: (content: string) => void) {
    this.mainWindow = mainWindow
    this.onClipboardChange = onClipboardChange || null
    this.onSelectionDetected = onSelectionDetected || null
  }

  async initialize(): Promise<void> {
    try {
      // Check and request permissions
      await this.checkPermissions()
      
      // Initialize keyboard listener
      await this.initializeKeyboardListener()
      
      // Initialize clipboard monitoring
      this.initializeClipboardMonitoring()
      
      this.isMonitoring = true
      console.log('Text monitoring initialized successfully')
    } catch (error) {
      console.error('Failed to initialize text monitoring:', error)
      throw error
    }
  }

  private async checkPermissions(): Promise<void> {
    if (process.platform === 'darwin') {
      // For now, just log that permissions might be needed
      // We'll let the user handle permissions manually if needed
      console.log('Note: On macOS, you may need to grant Accessibility and Input Monitoring permissions in System Preferences > Security & Privacy > Privacy')
    }
  }

  private async initializeKeyboardListener(): Promise<void> {
    this.keyboardListener = new GlobalKeyboardListener()
    
    // Track modifier state for robustness
    let isCtrlOrCmdDown = false

    this.keyboardListener.addListener((e) => {
      const name = e.name
      const isDown = e.state === 'DOWN'
      const isUp = e.state === 'UP'

      // Track command/ctrl
      if (name === 'LEFT META' || name === 'RIGHT META' || name === 'LEFT CTRL' || name === 'RIGHT CTRL') {
        isCtrlOrCmdDown = isDown ? true : isUp ? false : isCtrlOrCmdDown
      }

      // Hotkey G when modifier is held
      if (name === 'G' && isDown && isCtrlOrCmdDown) {
        this.handleGlobalHotkey()
      }

      // Copy detection C when modifier is held
      if (name === 'C' && isDown && isCtrlOrCmdDown) {
        setTimeout(() => {
          this.handleCopyOperation()
        }, 150)
      }
    })
    
    console.log('Global keyboard listener initialized')
  }

  private initializeClipboardMonitoring(): void {
    // Monitor clipboard changes every 500ms
    this.clipboardInterval = setInterval(async () => {
      try {
        const currentClipboard = this.readClipboard()
        
        if (currentClipboard !== this.lastClipboardContent && currentClipboard.trim()) {
          this.lastClipboardContent = currentClipboard
          this.handleClipboardChange(currentClipboard)
        }
      } catch (error) {
        console.error('Error reading clipboard:', error)
      }
    }, 500)
    
    console.log('Clipboard monitoring initialized')
  }

  private handleGlobalHotkey(): void {
    console.log('Global hotkey triggered (Ctrl+G/Cmd+G)')
    
    // Get current clipboard content
    this.getCurrentTextSelection()
  }

  private handleCopyOperation(): void {
    console.log('Copy operation detected')
    
    // Small delay to ensure clipboard is updated
    setTimeout(() => {
      this.getCurrentTextSelection()
    }, 150)
  }

  private handleClipboardChange(content: string): void {
    console.log('Clipboard content changed:', content.substring(0, 50) + '...')
    
    // Use callback if provided, otherwise send to main window
    if (this.onClipboardChange) {
      this.onClipboardChange(content)
    } else if (this.mainWindow) {
      this.mainWindow.webContents.send('clipboard-content-changed', {
        content,
        timestamp: Date.now()
      })
    }
  }

  private getCurrentTextSelection(): void {
    try {
      const clipboardContent = this.readClipboard()
      
      if (clipboardContent && clipboardContent.trim()) {
        // Send to renderer process
        if (this.mainWindow) {
          this.mainWindow.webContents.send('text-selection-detected', {
            content: clipboardContent,
            source: 'clipboard',
            timestamp: Date.now()
          })
        }
        // Notify main via callback
        if (this.onSelectionDetected) {
          this.onSelectionDetected(clipboardContent)
        }
        
        console.log('Text selection detected:', clipboardContent.substring(0, 50) + '...')
      }
    } catch (error) {
      console.error('Error getting text selection:', error)
    }
  }

  // Helper method to read clipboard using Electron's clipboard API
  private readClipboard(): string {
    return clipboard.readText()
  }

  // Public method to manually trigger text selection
  async triggerTextSelection(): Promise<void> {
    this.getCurrentTextSelection()
  }

  // Public method to get current clipboard content
  async getClipboardContent(): Promise<string> {
    try {
      return this.readClipboard()
    } catch (error) {
      console.error('Error reading clipboard:', error)
      return ''
    }
  }

  // Public method to write to clipboard
  async writeToClipboard(content: string): Promise<void> {
    try {
      // Write to system clipboard
      clipboard.writeText(content)

      console.log("sinise")
      
      // Notify about clipboard change
      if (this.onClipboardChange) {
        this.onClipboardChange(content)
      }
      
      // Also send to main window for consistency
      if (this.mainWindow) {
        this.mainWindow.webContents.send('clipboard-content-changed', {
          content,
          timestamp: Date.now()
        })
      }

      console.log('Content written to clipboard:', content.substring(0, 50) + '...')
    } catch (error) {
      console.error('Error writing to clipboard:', error)
      throw error
    }
  }

  // Stop monitoring
  stop(): void {
    this.isMonitoring = false
    
    if (this.keyboardListener) {
      this.keyboardListener.kill()
      this.keyboardListener = null
    }
    
    if (this.clipboardInterval) {
      clearInterval(this.clipboardInterval)
      this.clipboardInterval = null
    }
    
    console.log('Text monitoring stopped')
  }

  // Check if monitoring is active
  isActive(): boolean {
    return this.isMonitoring
  }
} 