const { contextBridge, ipcRenderer } = require('electron');
contextBridge.exposeInMainWorld('story', {
  connect: (data) => ipcRenderer.invoke('story:connect', data),
  forget: () => ipcRenderer.invoke('story:forget'),
  plan: (data) => ipcRenderer.invoke('story:plan', data),
  save: (data) => ipcRenderer.invoke('story:save', data),
  load: () => ipcRenderer.invoke('story:load'),
  exportVideo: (ep) => ipcRenderer.invoke('story:export', ep),
  onProgress: (callback) => {
    const listener = (_event, value) => callback(value);
    ipcRenderer.on('story:progress', listener);
    return () => ipcRenderer.removeListener('story:progress', listener);
  },
});
