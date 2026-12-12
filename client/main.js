// Electron ana süreci: Mekan penceresini açar, genel kısayolları yönetir
'use strict';

const path = require('path');
const { app, BrowserWindow, Menu, session, shell, globalShortcut, ipcMain, desktopCapturer } = require('electron');

let win = null;
// Arayüzdeki seçiciden seçilen ekran/pencere: bir sonraki getDisplayMedia isteğinde kullanılır
let chosenSource = null;

function createWindow() {
  win = new BrowserWindow({
    width: 1280,
    height: 800,
    minWidth: 960,
    minHeight: 600,
    title: 'Mekan',
    backgroundColor: '#141319',
    icon: path.join(__dirname, 'build', 'icon.png'),
    webPreferences: {
      preload: path.join(__dirname, 'preload.js'),
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: true,
    },
  });

  // Mesajlardaki bağlantılar varsayılan tarayıcıda açılsın
  win.webContents.setWindowOpenHandler(({ url }) => {
    if (/^https?:\/\//.test(url)) shell.openExternal(url);
    return { action: 'deny' };
  });
  win.webContents.on('will-navigate', (e) => e.preventDefault());
  win.on('closed', () => { win = null; });

  win.loadFile(path.join(__dirname, 'index.html'));
}

// Mikrofonu aç/kapat ve sesi aç/kapat kısayolları: uygulama arka plandayken (ör. oyundayken) de çalışır
ipcMain.handle('set-shortcuts', (_e, map) => {
  globalShortcut.unregisterAll();
  const failed = [];
  for (const [action, accel] of Object.entries(map || {})) {
    if (!accel || typeof accel !== 'string') continue;
    try {
      const ok = globalShortcut.register(accel, () => { if (win) win.webContents.send('shortcut', action); });
      if (!ok) failed.push(accel);
    } catch {
      failed.push(accel);
    }
  }
  return failed;
});

// Ekran paylaşımı: paylaşılabilecek ekranları ve pencereleri küçük resimleriyle listele
ipcMain.handle('screen-sources', async () => {
  const sources = await desktopCapturer.getSources({
    types: ['screen', 'window'],
    thumbnailSize: { width: 320, height: 180 },
    fetchWindowIcons: true,
  });
  return sources
    .filter((s) => s.name && !s.thumbnail.isEmpty())
    .map((s) => ({
      id: s.id,
      name: s.name,
      screen: s.id.startsWith('screen:'),
      thumb: s.thumbnail.toDataURL(),
      icon: s.appIcon && !s.appIcon.isEmpty() ? s.appIcon.toDataURL() : null,
    }));
});
ipcMain.handle('screen-choose', (_e, source) => {
  chosenSource = source && typeof source.id === 'string' ? { id: source.id, name: String(source.name || '') } : null;
});

// Tek pencere: uygulama ikinci kez açılırsa mevcut pencereyi öne getir
if (!app.requestSingleInstanceLock()) {
  app.quit();
} else {
  app.on('second-instance', () => {
    if (win) { if (win.isMinimized()) win.restore(); win.focus(); }
  });

  app.whenReady().then(() => {
    // Mikrofon, bildirim ve pano izinlerine izin ver, gerisini reddet
    const allowed = new Set(['media', 'notifications', 'clipboard-sanitized-write']);
    session.defaultSession.setPermissionRequestHandler((_wc, permission, cb) => cb(allowed.has(permission)));
    // getDisplayMedia çağrıldığında arayüzde seçilen kaynağı ver; seçim yoksa isteği reddet
    session.defaultSession.setDisplayMediaRequestHandler((_req, cb) => {
      const src = chosenSource;
      chosenSource = null;
      if (src) cb({ video: src }); else cb({});
    });
    Menu.setApplicationMenu(null);
    createWindow();
    app.on('activate', () => { if (BrowserWindow.getAllWindows().length === 0) createWindow(); });
  });
}

app.on('will-quit', () => globalShortcut.unregisterAll());
app.on('window-all-closed', () => {
  if (process.platform !== 'darwin') app.quit();
});
