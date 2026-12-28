const { contextBridge, ipcRenderer } = require('electron');
contextBridge.exposeInMainWorld('story', {
  connect: (data) => ipcRenderer.invoke('story:connect', data),
  assistants: () => ipcRenderer.invoke('story:assistants'),
  forget: () => ipcRenderer.invoke('story:forget'),
  plan: (data) => ipcRenderer.invoke('story:plan', data),
  save: (data) => ipcRenderer.invoke('story:save', data),
  load: () => ipcRenderer.invoke('story:load'),
  prepare: (ep) => ipcRenderer.invoke('story:prepare', ep),
  onStage: (callback) => {
    const listener = (_event, value) => callback(value);
    ipcRenderer.on('story:stage', listener);
    return () => ipcRenderer.removeListener('story:stage', listener);
  },
  exportVideo: (ep) => ipcRenderer.invoke('story:export', ep),
  onProgress: (callback) => {
    const listener = (_event, value) => callback(value);
    ipcRenderer.on('story:progress', listener);
    return () => ipcRenderer.removeListener('story:progress', listener);
  },
});
