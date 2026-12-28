const { contextBridge, ipcRenderer } = require('electron');

// Создаем мостик
contextBridge.exposeInMainWorld('electronAPI', {
  sendToSheet: (data) => ipcRenderer.invoke('send-to-sheet', data),
  reserveRow: (data) => ipcRenderer.invoke('reserve-row', data),
  saveTxt: (data) => ipcRenderer.invoke('save-txt', data),
  loadConfigSheet: () => ipcRenderer.invoke('load-config-sheet'),
  saveConfigSheet: (data) => ipcRenderer.invoke('save-config-sheet', data),
  loadCardStats: () => ipcRenderer.invoke('load-card-stats'),
  recordCardStat: (data) => ipcRenderer.invoke('record-card-stat', data),
  loadClientStore: () => ipcRenderer.invoke('load-client-store'),
  saveClientEntry: (data) => ipcRenderer.invoke('save-client-entry', data),
  loadPresetStore: () => ipcRenderer.invoke('load-preset-store'),
  savePresetEntry: (data) => ipcRenderer.invoke('save-preset-entry', data),
  deletePresetEntry: (data) => ipcRenderer.invoke('delete-preset-entry', data),
  loadMonitoredOrders: (data) => ipcRenderer.invoke('load-monitored-orders', data),
  cancelOrder: (data) => ipcRenderer.invoke('cancel-order', data),
  loadOrderData: (data) => ipcRenderer.invoke('load-order-data', data),
  updateOrder: (data) => ipcRenderer.invoke('update-order', data),
  loadLegacyOrderText: (data) => ipcRenderer.invoke('load-legacy-order-text', data),
  saveLegacyOrderText: (data) => ipcRenderer.invoke('save-legacy-order-text', data),
  downloadUpdate: () => ipcRenderer.invoke('download-update'),
  installUpdate: () => ipcRenderer.invoke('install-update'),
  onUpdateStatus: (callback) => {
    const handler = (_event, payload) => callback(payload);
    ipcRenderer.on('update-status', handler);
    return () => ipcRenderer.removeListener('update-status', handler);
  },
});
