import React, { useState, useEffect } from "react";
import "./App.css";

// Extend Window interface to include electronAPI
declare global {
  interface Window {
    electronAPI: {
      storeGet: (key: string) => Promise<any>;
      storeSet: (key: string, value: any) => Promise<boolean>;
      storeDelete: (key: string) => Promise<boolean>;
      openWindow: (arg: string) => Promise<void>;
      createPopup: () => Promise<any>;
      closePopup: (windowId: number) => Promise<boolean>;
      getWindowInfo: () => Promise<any>;
      windowMinimize: (windowId: string | number) => Promise<boolean>;
      windowMaximize: (windowId: string | number) => Promise<boolean>;
      windowClose: (windowId: string | number) => Promise<boolean>;
      windowSetAlwaysOnTop: (
        windowId: string | number,
        alwaysOnTop: boolean
      ) => Promise<boolean>;
      hideToTray: () => Promise<boolean>;
      showFromTray: () => Promise<boolean>;
      showDialog: (options: any) => Promise<any>;
      showFileDialog: (options: any) => Promise<any>;
      textMonitorStart: () => Promise<boolean>;
      textMonitorStop: () => Promise<boolean>;
      textMonitorStatus: () => Promise<any>;
      textMonitorTrigger: () => Promise<boolean>;
      textMonitorGetClipboard: () => Promise<string>;
      textMonitorWriteClipboard: (content: string) => Promise<boolean>;
      getClipboardHistory: () => Promise<string[]>;
      checkForUpdates: () => void;
      downloadUpdate: () => void;
      installUpdate: () => void;
      onUpdateAvailable: (callback: () => void) => void;
      onUpdateDownloaded: (callback: () => void) => void;
      onMainProcessMessage: (callback: (message: string) => void) => void;
      onTextSelectionDetected: (callback: (data: any) => void) => void;
      onClipboardContentChanged: (callback: (data: any) => void) => void;
      aiRephrase: (text: string, variants?: number) => Promise<string[]>;
      onRephraseInput: (callback: (data: { content: string }) => void) => void;
      simulatePaste: () => Promise<boolean>;
    };
  }
}

interface TextSelection {
  content: string;
  source: string;
  timestamp: number;
}

function App() {
  const [message, setMessage] = useState<string>("");
  const [theme, setTheme] = useState<"light" | "dark">("light");
  const [windowInfo, setWindowInfo] = useState<any>(null);
  const [isPopup, setIsPopup] = useState<boolean>(false);
  const [textMonitorStatus, setTextMonitorStatus] = useState<any>(null);
  const [textSelections, setTextSelections] = useState<TextSelection[]>([]);
  const [clipboardHistory, setClipboardHistory] = useState<string[]>([]);
  const [logs, setLogs] = useState<string[]>([]);
  const [rephraseInput, setRephraseInput] = useState<string>("");
  const [rephraseVariants, setRephraseVariants] = useState<string[]>([]);
  const [rephraseLoading, setRephraseLoading] = useState<boolean>(false);
  const [rephraseError, setRephraseError] = useState<string>("");

  useEffect(() => {
    // Check if this is a popup window
    const hash = window.location.hash;
    setIsPopup(hash === "#popup");

    // Listen for messages from main process
    window.electronAPI?.onMainProcessMessage((msg: string) => {
      setMessage(msg);
    });

    // Listen for text selection events
    window.electronAPI?.onTextSelectionDetected((data: TextSelection) => {
      setTextSelections((prev) => [data, ...prev.slice(0, 9)]); // Keep last 10 selections
    });

    // Listen for clipboard changes
    window.electronAPI?.onClipboardContentChanged((data: any) => {
      console.log(data, "data");
      setClipboardHistory((prev) => [data.content, ...prev.slice(0, 9)]); // Keep last 10 items
      // Add to logs
      setLogs((prev) => [
        `Clipboard changed: ${data.content.substring(0, 50)}...`,
        ...prev.slice(0, 19),
      ]);
    });

    // Listen for rephrase-input to auto-run in popup
    window.electronAPI?.onRephraseInput(({ content }) => {
      setRephraseInput(content);
      // Only auto-run in popup to avoid surprising behavior in main window
      if (window.location.hash === "#popup") {
        // Slight defer to ensure state updates render
        setTimeout(() => {
          runRephraseWith(content);
        }, 0);
      }
    });

    // Load theme from store
    const loadTheme = async () => {
      const savedTheme = await window.electronAPI?.storeGet("theme");
      if (savedTheme) {
        setTheme(savedTheme);
      }
    };
    loadTheme();

    // Get window info
    const loadWindowInfo = async () => {
      const info = await window.electronAPI?.getWindowInfo();
      setWindowInfo(info);
    };
    loadWindowInfo();

    // Load clipboard history if this is a popup
    const loadClipboardHistory = async () => {
      if (hash === "#popup") {
        try {
          console.log("Loading clipboard history for popup...");
          const history = await window.electronAPI?.getClipboardHistory();
          console.log("Received clipboard history:", history);
          if (history && Array.isArray(history)) {
            setClipboardHistory(history);
          }
        } catch (error) {
          console.error("Error loading clipboard history:", error);
        }
      }
    };
    loadClipboardHistory();

    // Load status after a short delay to ensure main process is ready
    setTimeout(async () => {
      try {
        const status = await window.electronAPI?.textMonitorStatus();
        console.log("Text monitor status:", status);
        setTextMonitorStatus(status);
      } catch (error) {
        console.error("Error getting text monitor status:", error);
      }
    }, 1000);
  }, []);

  const toggleTheme = async () => {
    const newTheme = theme === "light" ? "dark" : "light";
    setTheme(newTheme);
    await window.electronAPI?.storeSet("theme", newTheme);
  };

  const openNewWindow = () => {
    window.electronAPI?.openWindow("new-window");
  };

  const createPopup = async () => {
    await window.electronAPI?.createPopup();
  };

  const checkForUpdates = () => {
    window.electronAPI?.checkForUpdates();
  };

  const hideToTray = async () => {
    await window.electronAPI?.hideToTray();
  };

  const showDialog = async () => {
    const result = await window.electronAPI?.showDialog({
      type: "info",
      title: "Information",
      message: "This is a test dialog from the renderer process!",
      buttons: ["OK", "Cancel"],
    });
    console.log("Dialog result:", result);
  };

  const showFileDialog = async () => {
    const result = await window.electronAPI?.showFileDialog({
      properties: ["openFile", "multiSelections"],
      filters: [
        { name: "Text Files", extensions: ["txt"] },
        { name: "All Files", extensions: ["*"] },
      ],
    });
    console.log("File dialog result:", result);
  };

  // Text monitoring functions
  const startTextMonitoring = async () => {
    const success = await window.electronAPI?.textMonitorStart();
    if (success) {
      const status = await window.electronAPI?.textMonitorStatus();
      setTextMonitorStatus(status);
    }
  };

  const stopTextMonitoring = async () => {
    const success = await window.electronAPI?.textMonitorStop();
    if (success) {
      const status = await window.electronAPI?.textMonitorStatus();
      setTextMonitorStatus(status);
    }
  };

  const triggerTextSelection = async () => {
    await window.electronAPI?.textMonitorTrigger();
  };

  const getCurrentClipboard = async () => {
    const content = await window.electronAPI?.textMonitorGetClipboard();
    if (content) {
      setTextSelections((prev) => [
        {
          content,
          source: "manual",
          timestamp: Date.now(),
        },
        ...prev.slice(0, 9),
      ]);
    }
  };

  const writeToClipboard = async (content: string) => {
    await window.electronAPI?.textMonitorWriteClipboard(content);
  };

  const runRephrase = async () => {
    if (!rephraseInput.trim()) return;
    setRephraseLoading(true);
    setRephraseError("");
    try {
      const variants = await window.electronAPI?.aiRephrase(rephraseInput, 4);
      console.log("insie the run rephrase");
      setRephraseVariants(variants || []);
    } catch (e: any) {
      setRephraseError(e?.message || "Failed to rephrase");
      setRephraseVariants([]);
    } finally {
      setRephraseLoading(false);
    }
  };

  const runRephraseWith = async (input: string) => {
    const text = (input || "").trim();
    if (!text) return;
    setRephraseInput(text);
    setRephraseLoading(true);
    setRephraseError("");
    try {
      const variants = await window.electronAPI?.aiRephrase(text, 4);
      setRephraseVariants(variants || []);
    } catch (e: any) {
      setRephraseError(e?.message || "Failed to rephrase");
      setRephraseVariants([]);
    } finally {
      setRephraseLoading(false);
    }
  };

  const applyVariant = async (text: string) => {
    try {
      // First write to clipboard
      await window.electronAPI?.textMonitorWriteClipboard(text);

      // Update selections list
      setTextSelections((prev) => [
        { content: text, source: "rephrase", timestamp: Date.now() },
        ...prev.slice(0, 9),
      ]);

      // Then simulate paste on macOS
      // if (navigator.platform.toLowerCase().includes("mac")) {
      //   try {
      //     // Small delay to ensure clipboard is updated
      //     await new Promise((resolve) => setTimeout(resolve, 50));
      //     const success = await window.electronAPI?.simulatePaste();
      //     if (!success) {
      //       throw new Error("Paste simulation failed");
      //     }
      //   } catch (e) {
      //     console.error("Paste simulation error:", e);
      //     // Show error to user
      //     setRephraseError(
      //       "Failed to paste. Please use Cmd+V to paste manually."
      //     );
      //   }
      // }
    } catch (e) {
      console.error("Apply variant error:", e);
      setRephraseError("Failed to copy text. Please try again.");
    }
  };

  // Window control functions
  const minimizeWindow = async () => {
    const windowId = isPopup ? windowInfo?.popupWindows?.[0]?.id : "main";
    await window.electronAPI?.windowMinimize(windowId);
  };

  const maximizeWindow = async () => {
    const windowId = isPopup ? windowInfo?.popupWindows?.[0]?.id : "main";
    await window.electronAPI?.windowMaximize(windowId);
  };

  const closeWindow = async () => {
    const windowId = isPopup ? windowInfo?.popupWindows?.[0]?.id : "main";
    await window.electronAPI?.windowClose(windowId);
  };

  const toggleAlwaysOnTop = async () => {
    const windowId = isPopup ? windowInfo?.popupWindows?.[0]?.id : "main";
    await window.electronAPI?.windowSetAlwaysOnTop(windowId, true);
  };

  const loadTextMonitorStatus = async () => {
    try {
      const status = await window.electronAPI?.textMonitorStatus();
      console.log("Text monitor status:", status);
      setTextMonitorStatus(status);
    } catch (error) {
      console.error("Error getting text monitor status:", error);
    }
  };

  const refreshClipboardHistory = async () => {
    try {
      const history = await window.electronAPI?.getClipboardHistory();
      if (history && Array.isArray(history)) {
        setClipboardHistory(history);
      }
    } catch (error) {
      console.error("Error refreshing clipboard history:", error);
    }
  };

  console.log(clipboardHistory, "clipboardHistory");

  if (isPopup) {
    return (
      <div className={`app ${theme} popup`}>
        <div className="popup-header">
          <div className="popup-title">Gramy</div>
          <div className="popup-controls">
            <button onClick={closeWindow} className="control-btn close">
              ×
            </button>
          </div>
        </div>

        <div className="popup-content">
          <div className="rephrase-card">
            {rephraseLoading ? (
              <div className="loading-indicator">Generating variants...</div>
            ) : rephraseError ? (
              <div className="error-text">{rephraseError}</div>
            ) : rephraseVariants.length > 0 ? (
              <div className="variants-list">
                {rephraseVariants.map((v, idx) => (
                  <div key={idx} className="variant-item">
                    <div className="variant-content">{v}</div>
                    <div className="variant-actions">
                      <button
                        className="btn btn-primary"
                        onClick={() => applyVariant(v)}
                      >
                        Use this
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            ) : (
              <div
                style={{
                  textAlign: "center",
                  color: "#666",
                  fontSize: 13,
                  padding: "20px 0",
                }}
              >
                Select text and press <kbd className="kbd">⌘G</kbd> to rephrase
              </div>
            )}
          </div>
          <div className="footer">
            <div className="shortcut-hint">
              <span>Theme:</span>
              <button onClick={toggleTheme} className="btn btn-secondary">
                {theme === "light" ? "Dark" : "Light"}
              </button>
            </div>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className={`app ${theme}`}>
      <header className="app-header">
        <h1>Welcome to Gramy</h1>
        <p>
          A modern Electron + React desktop application with global text
          monitoring
        </p>
      </header>

      <main className="app-main">
        <div className="card">
          <h2>Global Text Monitoring</h2>
          <p>
            Monitor text selection globally across your system with keyboard
            shortcuts and clipboard monitoring.
          </p>

          <div className="text-monitor-status">
            <h3>Status</h3>
            <p>
              <strong>Platform:</strong>{" "}
              {textMonitorStatus?.platform || "Unknown"}
              <br />
              <strong>Monitoring:</strong>{" "}
              {textMonitorStatus?.isActive ? "✅ Active" : "❌ Inactive"}
              <br />
              <strong>Global Hotkey:</strong>{" "}
              {process.platform === "darwin" ? "Cmd+G" : "Ctrl+G"}
              <br />
              <strong>Copy Detection:</strong>{" "}
              {process.platform === "darwin" ? "Cmd+C" : "Ctrl+C"}
            </p>
          </div>

          <div className="button-group">
            <button
              onClick={startTextMonitoring}
              className="btn btn-success"
              disabled={textMonitorStatus?.isActive}
            >
              Start Monitoring
            </button>

            <button
              onClick={stopTextMonitoring}
              className="btn btn-danger"
              disabled={!textMonitorStatus?.isActive}
            >
              Stop Monitoring
            </button>

            <button onClick={triggerTextSelection} className="btn btn-info">
              Trigger Selection
            </button>

            <button onClick={getCurrentClipboard} className="btn btn-secondary">
              Get Clipboard
            </button>

            <button onClick={loadTextMonitorStatus} className="btn btn-warning">
              Refresh Status
            </button>
          </div>
        </div>

        <div className="card">
          <h2>Text Selections</h2>
          <p>Recent text selections detected by the global monitor:</p>

          {textSelections.length > 0 ? (
            <div className="text-selections">
              {textSelections.map((selection, index) => (
                <div key={index} className="text-selection-item">
                  <div className="selection-header">
                    <span className="selection-source">{selection.source}</span>
                    <span className="selection-time">
                      {new Date(selection.timestamp).toLocaleTimeString()}
                    </span>
                  </div>
                  <div className="selection-content">
                    {selection.content.length > 100
                      ? selection.content.substring(0, 100) + "..."
                      : selection.content}
                  </div>
                  <button
                    onClick={() => writeToClipboard(selection.content)}
                    className="btn btn-sm btn-primary"
                  >
                    Copy
                  </button>
                </div>
              ))}
            </div>
          ) : (
            <p className="no-selections">
              No text selections detected yet. Try copying some text or using
              the global hotkey.
            </p>
          )}
        </div>

        {windowInfo && (
          <div className="window-info">
            <h3>Window Information</h3>
            <pre>{JSON.stringify(windowInfo, null, 2)}</pre>
          </div>
        )}
      </main>

      <footer className="app-footer">
        <p>Built with ❤️ using Electron, React, and TypeScript</p>
      </footer>
    </div>
  );
}

export default App;
