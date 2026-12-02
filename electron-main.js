const { app, BrowserWindow, dialog, session } = require('electron');
const crypto = require('crypto');
const fs = require('fs');
const path = require('path');

if (!app.requestSingleInstanceLock()) {
  app.quit();
} else {
  let mainWindow;
  let apiServer;
  let apiBase;

  app.on('second-instance', () => {
    if (!mainWindow) return;
    if (mainWindow.isMinimized()) mainWindow.restore();
    mainWindow.focus();
  });

  function configureLocalPermissions() {
    session.defaultSession.setPermissionCheckHandler((webContents, permission) => {
      return permission === 'media' && Boolean((((webContents?.getURL().startsWith('file://') || webContents?.getURL().startsWith('https://seeta-university-permits.onrender.com')) || webContents?.getURL().startsWith('https://seeta-university-permits.onrender.com')) || webContents?.getURL().startsWith('https://seeta-university-permits.onrender.com')));
    });
    session.defaultSession.setPermissionRequestHandler((webContents, permission, callback) => {
      callback(permission === 'media' && (((webContents.getURL().startsWith('file://') || webContents.getURL().startsWith('https://seeta-university-permits.onrender.com')) || webContents.getURL().startsWith('https://seeta-university-permits.onrender.com')) || webContents.getURL().startsWith('https://seeta-university-permits.onrender.com')));
    });
  }

  function createWindow() {
    const indexPath = path.join(__dirname, 'frontend', 'dist', 'index.html');
    if (!require('fs').existsSync(indexPath)) {
      dialog.showErrorBox('Application files missing', 'Build the UI with npm run build-ui, then launch the app again.');
      app.quit();
      return;
    }

    const iconPath = path.join(__dirname, 'build', 'seeta-logo.ico');
    mainWindow = new BrowserWindow({
      width: 1280,
      height: 820,
      minWidth: 920,
      minHeight: 640,
      title: 'Seeta University - Exam Permit System',
      ...(fs.existsSync(iconPath) ? { icon: iconPath } : {}),
      autoHideMenuBar: true,
      webPreferences: {
        preload: path.join(__dirname, 'electron-preload.js'),
        additionalArguments: [`--seeta-api-base=${apiBase}`],
        nodeIntegration: false,
        contextIsolation: true,
        sandbox: true,
        webSecurity: true
      }
    });

    mainWindow.webContents.setWindowOpenHandler(({ url }) => ({
      action: url === 'about:blank' ? 'allow' : 'deny'
    }));
    mainWindow.loadURL('https://seeta-university-permits.onrender.com').catch(() => mainWindow.loadFile(indexPath));
    mainWindow.on('closed', () => { mainWindow = null; });
  }

  app.whenReady().then(async () => {
    const userDataPath = app.getPath('userData');
    const dataPath = path.join(userDataPath, 'data');
    const secretPath = path.join(userDataPath, 'jwt-secret');
    fs.mkdirSync(dataPath, { recursive: true });
    if (!fs.existsSync(secretPath)) fs.writeFileSync(secretPath, crypto.randomBytes(48).toString('hex'), { mode: 0o600 });
    process.env.SEETA_DATA_DIR = dataPath;
    process.env.QR_SECRET_KEY = fs.readFileSync(secretPath, 'utf8');
    process.env.PORT = '0';
    configureLocalPermissions();

    try {
      const { startServer } = require(path.join(__dirname, 'backend', 'server.js'));
      apiServer = await startServer();
      apiBase = `http://127.0.0.1:${apiServer.address().port}`;
      createWindow();
    } catch (error) {
      dialog.showErrorBox('Local Service Startup Failed', `${error.message}\n\nCheck that port 5000 is available and that the app data folder is writable.`);
      app.quit();
    }

    app.on('activate', () => {
      if (BrowserWindow.getAllWindows().length === 0 && apiBase) createWindow();
    });
  });

  app.on('before-quit', () => {
    if (apiServer) apiServer.close();
  });

  app.on('window-all-closed', () => {
    if (process.platform !== 'darwin') app.quit();
  });
}
