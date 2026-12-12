// Arayüze yalnızca kısayol ayarlama ve ekran paylaşımı için kaynak seçme yetkisi veren küçük köprü
'use strict';
const { contextBridge, ipcRenderer } = require('electron');

contextBridge.exposeInMainWorld('mekanDesktop', {
  setShortcuts: (map) => ipcRenderer.invoke('set-shortcuts', map),
  onShortcut: (cb) => ipcRenderer.on('shortcut', (_e, action) => cb(action)),
  screenSources: () => ipcRenderer.invoke('screen-sources'),
  chooseScreen: (source) => ipcRenderer.invoke('screen-choose', source),
});
