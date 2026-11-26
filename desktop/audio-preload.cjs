'use strict';
// Capture window bridge: microphone frames out, start/stop in. Nothing else is exposed.
const { contextBridge, ipcRenderer } = require('electron');
contextBridge.exposeInMainWorld('audioBridge', {
  frame: buffer => ipcRenderer.send('audio:frame', buffer),
  error: code => ipcRenderer.send('audio:error', String(code)),
  onCommand: callback => ipcRenderer.on('audio:cmd', (_e, command) => callback(command))
});
