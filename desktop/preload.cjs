'use strict';
// Main window bridge: the app's voice calls go to the desktop voice engine (same API as the Android plugin).
const { contextBridge, ipcRenderer } = require('electron');
const EVENTS = new Set(['level', 'partial', 'wake', 'wakeStatus']);
contextBridge.exposeInMainWorld('svaraDesktop', {
  platform: 'desktop',
  invoke: (method, options) => ipcRenderer.invoke('svara:invoke', String(method), options ?? {}),
  on: (event, callback) => {
    if (!EVENTS.has(event) || typeof callback !== 'function') return () => {};
    const handler = (_e, name, data) => { if (name === event) callback(data); };
    ipcRenderer.on('svara:event', handler);
    return () => ipcRenderer.removeListener('svara:event', handler);
  }
});
