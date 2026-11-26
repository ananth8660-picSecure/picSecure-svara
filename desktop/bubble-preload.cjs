'use strict';
// Floating bubble: two messages only — open Svara (listening) or hide the bubble.
const { contextBridge, ipcRenderer } = require('electron');
contextBridge.exposeInMainWorld('bubble', { open: () => ipcRenderer.send('bubble:open'), hide: () => ipcRenderer.send('bubble:hide') });
