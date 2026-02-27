// ClipQueue — Main Process
// Menu bar tray app with clipboard monitoring and global shortcuts

const {
  app,
  BrowserWindow,
  Tray,
  nativeImage,
  globalShortcut,
  clipboard,
  ipcMain,
  screen,
  Menu
} = require('electron');
const path = require('path');
const Store = require('electron-store');

// ─── Persistent Storage ────────────────────────────────
const store = new Store({
  defaults: {
    history: [],
    maxHistory: 200,
    queueActive: true
  }
});

// ─── App State ─────────────────────────────────────────
let tray = null;
let mainWindow = null;
let queue = [];
let lastClipboardText = '';
let clipboardWatcher = null;
let isPasting = false;
let lastTargetApp = null;

// Prevent multiple instances
const gotLock = app.requestSingleInstanceLock();
if (!gotLock) {
  app.quit();
}

// Hide dock icon (menu bar only)
app.dock?.hide();

// ─── App Ready ─────────────────────────────────────────
app.whenReady().then(() => {
  createTray();
  createWindow();
  registerShortcuts();
  startClipboardWatcher();

  // Initialize with current clipboard content
  lastClipboardText = clipboard.readText();
});

// ─── Tray Icon ─────────────────────────────────────────
function createTray() {
  // Create a simple tray icon (clipboard symbol)
  const iconSize = 18;
  const canvas = `
    <svg width="${iconSize}" height="${iconSize}" viewBox="0 0 18 18" xmlns="http://www.w3.org/2000/svg">
      <rect x="3" y="1" width="12" height="3" rx="1" fill="white" opacity="0.9"/>
      <rect x="2" y="3" width="14" height="14" rx="2" stroke="white" stroke-width="1.5" fill="none" opacity="0.9"/>
      <line x1="5" y1="8" x2="13" y2="8" stroke="white" stroke-width="1" opacity="0.5"/>
      <line x1="5" y1="11" x2="13" y2="11" stroke="white" stroke-width="1" opacity="0.5"/>
      <line x1="5" y1="14" x2="10" y2="14" stroke="white" stroke-width="1" opacity="0.5"/>
    </svg>
  `;

  // Use a template image for macOS menu bar
  const icon = nativeImage.createFromBuffer(
    Buffer.from(`<svg xmlns="http://www.w3.org/2000/svg" width="18" height="18" viewBox="0 0 18 18">
      <rect x="3" y="1" width="12" height="3" rx="1" fill="black"/>
      <rect x="2" y="3" width="14" height="14" rx="2" stroke="black" stroke-width="1.5" fill="none"/>
      <line x1="5" y1="8" x2="13" y2="8" stroke="black" stroke-width="1.2"/>
      <line x1="5" y1="11" x2="13" y2="11" stroke="black" stroke-width="1.2"/>
      <line x1="5" y1="14" x2="10" y2="14" stroke="black" stroke-width="1.2"/>
    </svg>`)
  );
  icon.setTemplateImage(true);

  tray = new Tray(icon);
  tray.setToolTip('ClipQueue');

  tray.on('click', (event, bounds) => {
    toggleWindow(bounds);
  });

  tray.on('right-click', () => {
    const contextMenu = Menu.buildFromTemplate([
      {
        label: `Queue: ${queue.length} items`,
        enabled: false
      },
      { type: 'separator' },
      {
        label: queue.length > 0 ? 'Clear Queue' : 'Queue Empty',
        enabled: queue.length > 0,
        click: () => clearQueue()
      },
      {
        label: 'Clear History',
        click: () => clearHistory()
      },
      { type: 'separator' },
      {
        label: 'Quit ClipQueue',
        click: () => app.quit()
      }
    ]);
    tray.popUpContextMenu(contextMenu);
  });

  updateTrayTitle();
}

// ─── Main Window (Popup Panel) ─────────────────────────
function createWindow() {
  mainWindow = new BrowserWindow({
    width: 380,
    height: 520,
    show: false,
    frame: false,
    resizable: false,
    movable: false,
    minimizable: false,
    maximizable: false,
    fullscreenable: false,
    skipTaskbar: true,
    alwaysOnTop: true,
    transparent: true,
    vibrancy: 'under-window',
    visualEffectState: 'active',
    webPreferences: {
      preload: path.join(__dirname, 'preload.js'),
      nodeIntegration: false,
      contextIsolation: true
    }
  });

  mainWindow.loadFile(path.join(__dirname, 'index.html'));

  mainWindow.on('blur', () => {
    if (mainWindow.isVisible()) {
      mainWindow.hide();
    }
  });
}

function toggleWindow(trayBounds) {
  if (mainWindow.isVisible()) {
    mainWindow.hide();
    return;
  }

  // Position window below the tray icon
  const { x, y } = getTrayWindowPosition(trayBounds);
  mainWindow.setPosition(x, y, false);
  mainWindow.show();
  mainWindow.focus();
  sendStateToRenderer();
}

function getTrayWindowPosition(trayBounds) {
  const windowBounds = mainWindow.getBounds();
  const display = screen.getDisplayMatching(trayBounds);

  const x = Math.round(
    trayBounds.x + trayBounds.width / 2 - windowBounds.width / 2
  );
  const y = Math.round(trayBounds.y + trayBounds.height + 4);

  return {
    x: Math.max(display.workArea.x, Math.min(x, display.workArea.x + display.workArea.width - windowBounds.width)),
    y
  };
}

// ─── Clipboard Watcher ─────────────────────────────────
function startClipboardWatcher() {
  clipboardWatcher = setInterval(() => {
    const currentText = clipboard.readText();
    if (currentText && currentText !== lastClipboardText && currentText.trim()) {
      lastClipboardText = currentText;

      if (store.get('queueActive')) {
        addToQueue(currentText.trim());
      }
    }
  }, 500); // Poll every 500ms
}

// ─── Queue Operations ──────────────────────────────────
function addToQueue(text) {
  const item = {
    text,
    timestamp: Date.now(),
    id: `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`
  };

  queue.push(item);

  // Also add to history
  addToHistory(item);

  updateTrayTitle();
  sendStateToRenderer();
}

function pasteNext() {
  if (queue.length === 0) {
    sendNotification('Queue is empty');
    return null;
  }

  const item = queue.shift();

  // Write to system clipboard
  clipboard.writeText(item.text);
  lastClipboardText = item.text; // Prevent re-capture

  updateTrayTitle();
  sendStateToRenderer();

  return item;
}

function removeFromQueue(id) {
  queue = queue.filter(item => item.id !== id);
  updateTrayTitle();
  sendStateToRenderer();
}

function clearQueue() {
  queue = [];
  updateTrayTitle();
  sendStateToRenderer();
}

function reorderQueue(fromIndex, toIndex) {
  const [item] = queue.splice(fromIndex, 1);
  queue.splice(toIndex, 0, item);
  sendStateToRenderer();
}

// ─── History Operations ────────────────────────────────
function addToHistory(item) {
  const history = store.get('history') || [];

  // Avoid consecutive duplicates
  if (history.length > 0 && history[0].text === item.text) return;

  history.unshift(item);
  if (history.length > store.get('maxHistory')) {
    history.pop();
  }
  store.set('history', history);
}

function clearHistory() {
  store.set('history', []);
  sendStateToRenderer();
}

function copyFromHistory(text) {
  addToQueue(text);
}

// ─── Global Shortcuts ──────────────────────────────────
function registerShortcuts() {
  // Paste next from queue
  globalShortcut.register('CommandOrControl+Shift+V', () => {
    if (isPasting) return;
    isPasting = true;

    const { execSync } = require('child_process');

    // Capture the target app RIGHT NOW before any focus changes.
    // When the popup is closed the user is already in their target app — capture it.
    // When the popup is open we fall back to the last known target.
    if (!mainWindow.isVisible()) {
      try {
        const name = execSync(
          `osascript -e 'tell application "System Events" to get name of first application process whose frontmost is true'`,
          { encoding: 'utf8', timeout: 500 }
        ).trim();
        if (name && name !== 'Electron' && name !== 'ClipQueue') {
          lastTargetApp = name;
        }
      } catch (e) {}
    }
    const targetApp = lastTargetApp;

    const item = pasteNext();
    if (item) {
      if (mainWindow && mainWindow.isVisible()) mainWindow.hide();

      setTimeout(() => {
        clipboard.writeText(item.text);
        lastClipboardText = item.text;

        try {
          if (targetApp) {
            // Send Cmd+V directly to the target process — no activate, no focus change
            execSync(
              `osascript -e 'tell application "System Events" to tell process "${targetApp}" to keystroke "v" using command down'`,
              { timeout: 1000 }
            );
          } else {
            execSync(
              `osascript -e 'tell application "System Events" to keystroke "v" using command down'`,
              { timeout: 1000 }
            );
          }
        } catch (e) {
          sendNotification(`Ready to paste: "${item.text.slice(0, 30)}..."`);
        }

        setTimeout(() => { isPasting = false; }, 400);
      }, 150);
    } else {
      isPasting = false;
    }
  });

  // Toggle window
  globalShortcut.register('CommandOrControl+Shift+Q', () => {
    if (mainWindow.isVisible()) {
      mainWindow.hide();
    } else {
      const trayBounds = tray.getBounds();
      toggleWindow(trayBounds);
    }
  });

  // Clear queue
  globalShortcut.register('CommandOrControl+Shift+X', () => {
    clearQueue();
    sendNotification('Queue cleared');
  });
}

// ─── IPC Handlers ──────────────────────────────────────
ipcMain.handle('get-state', () => ({
  queue,
  history: store.get('history') || [],
  queueActive: store.get('queueActive')
}));

ipcMain.handle('paste-next', () => {
  const item = pasteNext();
  return { success: !!item, item };
});

ipcMain.handle('clear-queue', () => {
  clearQueue();
  return { success: true };
});

ipcMain.handle('clear-history', () => {
  clearHistory();
  return { success: true };
});

ipcMain.handle('remove-from-queue', (event, id) => {
  removeFromQueue(id);
  return { success: true };
});

ipcMain.handle('copy-from-history', (event, text) => {
  copyFromHistory(text);
  return { success: true };
});

ipcMain.handle('copy-to-clipboard', (event, text) => {
  clipboard.writeText(text);
  lastClipboardText = text;
  return { success: true };
});

ipcMain.handle('toggle-active', () => {
  const current = store.get('queueActive');
  store.set('queueActive', !current);
  sendStateToRenderer();
  return { queueActive: !current };
});

ipcMain.handle('reorder-queue', (event, fromIndex, toIndex) => {
  reorderQueue(fromIndex, toIndex);
  return { success: true };
});

ipcMain.handle('search-history', (event, query) => {
  const history = store.get('history') || [];
  if (!query) return history;
  const lower = query.toLowerCase();
  return history.filter(item => item.text.toLowerCase().includes(lower));
});

// ─── Helpers ───────────────────────────────────────────
function updateTrayTitle() {
  if (tray) {
    tray.setTitle(queue.length > 0 ? ` ${queue.length}` : '');
  }
}

function sendStateToRenderer() {
  if (mainWindow && !mainWindow.isDestroyed()) {
    mainWindow.webContents.send('state-updated', {
      queue,
      history: store.get('history') || [],
      queueActive: store.get('queueActive')
    });
  }
}

function sendNotification(message) {
  if (mainWindow && !mainWindow.isDestroyed()) {
    mainWindow.webContents.send('notification', message);
  }
}

// ─── Cleanup ───────────────────────────────────────────
app.on('will-quit', () => {
  globalShortcut.unregisterAll();
  if (clipboardWatcher) clearInterval(clipboardWatcher);
});

app.on('window-all-closed', (e) => {
  e.preventDefault(); // Keep running in tray
});
