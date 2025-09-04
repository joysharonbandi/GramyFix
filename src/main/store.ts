import Store from 'electron-store'

interface StoreSchema {
  theme: 'light' | 'dark'
  windowBounds: {
    width: number
    height: number
    x?: number
    y?: number
  }
  settings: {
    autoUpdate: boolean
    notifications: boolean
  }
  gemini_api_key?: string
}

export const store = new Store<StoreSchema>({
  defaults: {
    theme: 'light',
    windowBounds: {
      width: 1200,
      height: 800
    },
    settings: {
      autoUpdate: true,
      notifications: true
    },
    gemini_api_key: undefined
  }
}) 