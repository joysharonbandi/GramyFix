# Gramy - Modern Electron + React Desktop Application

A modern, feature-rich desktop application built with Electron, React, and TypeScript.

## Features

- ✅ **Electron + React + TypeScript** - Modern development stack
- ✅ **Cross-platform builds** - Windows, macOS, Linux support
- ✅ **Hot reload development** - Fast development experience
- ✅ **Persistent storage** - Using electron-store for data persistence
- ✅ **Auto-updater support** - Built-in update mechanism
- ✅ **Modern UI** - Beautiful interface with theme switching
- ✅ **Frameless popup windows** - Custom window controls
- ✅ **Always-on-top support** - Window management features
- ✅ **System tray integration** - Background app functionality
- ✅ **Menu bar with shortcuts** - Native application menu
- ✅ **Enhanced IPC communication** - Secure main-renderer communication
- ✅ **Dialog integration** - Native file and message dialogs

## Quick Start

### Prerequisites

- Node.js 16+ 
- npm or yarn

### Installation

```bash
# Clone the repository
git clone <repository-url>
cd gramy

# Install dependencies
npm install

# Start development
npm start
```

### Development Scripts

```bash
# Start development (main + renderer)
npm start

# Build for production
npm run build

# Create distributable
npm run dist

# Platform-specific builds
npm run dist:win    # Windows
npm run dist:mac    # macOS
npm run dist:linux  # Linux
```

## Architecture

### Main Process (`src/main/main.ts`)

The main process handles:
- Window creation and management
- System tray integration
- Menu bar setup
- IPC communication
- Auto-updater integration

### Renderer Process (`src/renderer/`)

The renderer process contains:
- React application with TypeScript
- Modern UI components
- Theme switching
- Window controls for popups

### Preload Script (`src/preload/index.ts`)

Secure bridge between main and renderer processes:
- Exposes safe APIs to renderer
- Handles IPC communication
- Provides window management functions

## Window Management

### Main Window
- Standard browser window with menu bar
- Resizable and minimizable
- Theme switching support

### Popup Windows
- Frameless design with custom controls
- Always-on-top capability
- Compact size (400x300)
- Skip taskbar option

### System Tray
- Right-click context menu
- Double-click to show main window
- Create popup windows from tray
- Quit application option

## IPC Communication

The application uses secure IPC communication for:

- **Store operations**: Get, set, delete persistent data
- **Window management**: Create, close, control windows
- **System tray**: Hide/show from tray
- **Dialogs**: Show native file and message dialogs
- **Updates**: Check and install application updates

## Styling

The application features:
- Modern gradient backgrounds
- Glassmorphism effects
- Responsive design
- Dark/light theme support
- Custom scrollbars
- Smooth animations

## Building

### Development
```bash
npm run dev:main    # Build main process
npm run dev:renderer # Start Vite dev server
```

### Production
```bash
npm run build       # Build both processes
npm run dist        # Create distributable
```

## Configuration

### Electron Builder
Configured for cross-platform builds with:
- Windows: NSIS installer and portable
- macOS: DMG and ZIP
- Linux: AppImage and DEB

### Auto-updater
Integrated with electron-updater for automatic updates.

## File Structure

```
gramy/
├── src/
│   ├── main/           # Main process
│   │   ├── main.ts     # Main entry point
│   │   ├── store.ts    # Persistent storage
│   │   └── update.ts   # Auto-updater
│   ├── preload/        # Preload scripts
│   │   └── index.ts    # IPC bridge
│   └── renderer/       # Renderer process
│       ├── App.tsx     # Main React component
│       ├── App.css     # Styles
│       └── main.tsx    # React entry point
├── public/             # Static assets
├── dist/              # Build output
└── release/           # Distributables
```

## Contributing

1. Fork the repository
2. Create a feature branch
3. Make your changes
4. Test thoroughly
5. Submit a pull request

## License

MIT License - see LICENSE file for details.

## Support

For support and questions, please open an issue on GitHub. 