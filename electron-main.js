const { app, BrowserWindow, dialog } = require('electron');
const path = require('path');

// Start the Express Backend Server automatically inside the Desktop App
require(path.join(__dirname, 'backend', 'server.js'));

function createWindow() {
  const mainWindow = new BrowserWindow({
    width: 1280,
    height: 820,
    title: 'Seeta University — Examination Permit Verification System',
    icon: path.join(__dirname, 'build', 'seeta-logo.ico'),
    autoHideMenuBar: true,
    webPreferences: {
      nodeIntegration: false,
      contextIsolation: true
    }
  });

  // Load the compiled production React app
  const indexPath = path.join(__dirname, 'frontend', 'dist', 'index.html');
  mainWindow.loadFile(indexPath).catch((err) => {
    dialog.showErrorBox('App Load Error', 'Please run "npm.cmd run build-ui" first. Error: ' + err.message);
  });
}

app.whenReady().then(() => {
  createWindow();

  app.on('activate', () => {
    if (BrowserWindow.getAllWindows().length === 0) createWindow();
  });
});

app.on('window-all-closed', () => {
  if (process.platform !== 'darwin') app.quit();
});
