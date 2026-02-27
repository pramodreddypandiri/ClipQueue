# ClipQueue

> FIFO clipboard queue for multi-screen workflows on macOS.

Copy multiple items on one screen → paste them in order on another.
No more switching back and forth.

---

## Current Status

**Working:**
- Clipboard is monitored and all copied items are queued automatically
- Queue is displayed correctly in the menu bar panel (FIFO order)
- History tab with full searchable clipboard history
- Queue count badge on tray icon updates in real time
- Pause/resume capturing
- Remove or reorder individual queue items
- `Cmd+Shift+X` to clear queue, `Cmd+Shift+Q` to toggle panel

**Known Issues / In Progress:**
- `Cmd+Shift+V` (paste next) is unreliable — the simulated `Cmd+V` keystroke via AppleScript sometimes goes to the wrong app or fails silently, depending on which app has focus at the time
- After a successful paste, keyboard input (e.g. `Cmd+C`) occasionally stops working in the target app until focus is manually clicked back
- Root cause: macOS focus management when sending keystrokes cross-process via `System Events` is inconsistent; no clean Electron-native API exists for this

---

## Setup

### Prerequisites
- **Node.js** v18+ — [Download here](https://nodejs.org/)
- **macOS** 10.15+

### Install & Run

```bash
# Navigate to the project
cd clipqueue

# Install dependencies
npm install

# Run the app
npm start
```

The ClipQueue icon will appear in your **menu bar** (top-right of your screen).

---

## How It Works

### The FIFO Queue Workflow

1. **Copy items on Screen A** — Every `Cmd+C` is captured into the queue
2. **Switch to Screen B** — Press `Ctrl+Shift+V` to paste items **in the order you copied them**
3. **Lost track?** — Press `Ctrl+Shift+Q` to open the panel and see your queue

### Keyboard Shortcuts

| Shortcut | Action |
|---|---|
| `Cmd+C` | Normal copy (auto-captured into queue) |
| `Cmd+Shift+V` | **Paste next** item from queue (copies it to clipboard + simulates paste) |
| `Cmd+Shift+Q` | Toggle the ClipQueue panel |
| `Cmd+Shift+X` | Clear the entire queue |

### Menu Bar

- **Left-click** the tray icon → opens the queue panel
- **Right-click** → context menu (clear queue, quit)
- **Badge number** shows how many items are in the queue

### The Panel

- **Queue tab** — See all queued items in FIFO order. The top item (marked "NEXT") will be pasted on the next `Cmd+Shift+V`.
- **History tab** — Full searchable clipboard history. Click `+` on any item to re-add it to the queue.
- **Pause/Resume** — Click the green dot `●` in the header to pause clipboard capturing (useful when copying sensitive data).

---

## Permissions

On first run, macOS may ask for:
- **Accessibility permissions** — Required for the global paste shortcut (`Cmd+Shift+V`) to simulate `Cmd+V` in other apps.

  Go to: **System Settings → Privacy & Security → Accessibility** → add and enable the **Electron** app (found at `node_modules/electron/dist/Electron.app`) or **Visual Studio Code** if running via VS Code's terminal.

---

## Building a Standalone App

```bash
# Build a distributable .app
npm run build

# Output will be in the /dist folder
```

---

## Project Structure

```
clipqueue/
├── package.json          # Dependencies & scripts
├── main.js               # Electron main process (tray, clipboard, shortcuts)
├── preload.js            # Secure IPC bridge
├── index.html            # Panel UI (queue + history)
├── assets/
│   └── icon.png          # Tray icon (add your own 512x512 png)
└── README.md
```

---

## Customization

### Change shortcuts
Edit the `registerShortcuts()` function in `main.js`:

```js
globalShortcut.register('CommandOrControl+Shift+V', () => { ... });
```

### Change history limit
Edit `maxHistory` in `main.js`:

```js
const store = new Store({
  defaults: {
    maxHistory: 200  // Change this
  }
});
```

### Change polling interval
Edit the clipboard watcher interval in `main.js`:

```js
clipboardWatcher = setInterval(() => { ... }, 500); // ms
```

---

## Troubleshooting

| Issue | Fix |
|---|---|
| Paste shortcut doesn't work | Grant Accessibility permissions in System Settings |
| Queue captures unwanted items | Pause capturing with the `●` button or shortcut |
| App doesn't appear in menu bar | Check if it's running — try `npm start` again |
| Duplicate items in queue | The watcher deduplicates consecutive copies automatically |

---

Built for the copy-paste grind. 🔥
