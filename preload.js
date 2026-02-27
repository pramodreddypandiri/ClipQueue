// ClipQueue — Preload Script
// Secure bridge between main process and renderer

const { contextBridge, ipcRenderer } = require('electron');

contextBridge.exposeInMainWorld('clipqueue', {
  // State
  getState: () => ipcRenderer.invoke('get-state'),

  // Queue actions
  pasteNext: () => ipcRenderer.invoke('paste-next'),
  clearQueue: () => ipcRenderer.invoke('clear-queue'),
  removeFromQueue: (id) => ipcRenderer.invoke('remove-from-queue', id),
  reorderQueue: (from, to) => ipcRenderer.invoke('reorder-queue', from, to),

  // History actions
  clearHistory: () => ipcRenderer.invoke('clear-history'),
  copyFromHistory: (text) => ipcRenderer.invoke('copy-from-history', text),
  searchHistory: (query) => ipcRenderer.invoke('search-history', query),

  // Clipboard
  copyToClipboard: (text) => ipcRenderer.invoke('copy-to-clipboard', text),

  // Settings
  toggleActive: () => ipcRenderer.invoke('toggle-active'),

  // Events
  onStateUpdated: (callback) => {
    ipcRenderer.on('state-updated', (event, data) => callback(data));
  },
  onNotification: (callback) => {
    ipcRenderer.on('notification', (event, message) => callback(message));
  }
});
