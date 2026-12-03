const { app, BrowserWindow, session } = require('electron');
const fs = require('fs');
const path = require('path');

if (!app.requestSingleInstanceLock()) {
  app.quit();
} else {
  let mainWindow;
  app.on('second-instance', () => {
    if (!mainWindow) return;
    if (mainWindow.isMinimized()) mainWindow.restore();
    mainWindow.focus();
  });

  function createWindow() {
    const indexPath = path.join(__dirname, 'frontend', 'dist', 'index.html');
    const iconPath = path.join(__dirname, 'build', 'seeta-logo.png');
    mainWindow = new BrowserWindow({
      width: 1280,
      height: 820,
      minWidth: 920,
      minHeight: 640,
      title: 'Seeta University - Exam Permit System',
      ...(fs.existsSync(iconPath) ? { icon: iconPath } : {}),
      autoHideMenuBar: true,
      webPreferences: {
        nodeIntegration: false,
        contextIsolation: true,
        webSecurity: true
      }
    });
    mainWindow.loadURL('https://seeta-university-permits.onrender.com').catch(() => {
      if (fs.existsSync(indexPath)) mainWindow.loadFile(indexPath);
    });
    mainWindow.on('closed', () => { mainWindow = null; });
  }

  app.whenReady().then(() => {
    session.defaultSession.setPermissionCheckHandler((_wc, perm) => perm === 'media');
    session.defaultSession.setPermissionRequestHandler((_wc, perm, cb) => cb(perm === 'media'));
    createWindow();
    app.on('activate', () => { if (BrowserWindow.getAllWindows().length === 0) createWindow(); });
  });

  app.on('window-all-closed', () => { if (process.platform !== 'darwin') app.quit(); });
}
