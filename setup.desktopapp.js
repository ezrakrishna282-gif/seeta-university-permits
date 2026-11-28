const fs = require('fs');
const path = require('path');

// 1. Create root package.json for Electron Desktop App
const rootPkg = {
  name: 'seeta-university-exam-permit-system',
  version: '2.0.0',
  description: 'Seeta University Examination Permit Verification System (Desktop Edition)',
  main: 'electron-main.js',
  scripts: {
    'build-ui': 'cd frontend && npm.cmd run build',
    'desktop:dev': 'electron .',
    'desktop:build': 'cd frontend && npm.cmd run build && cd .. && electron-builder --win'
  },
  build: {
    appId: 'ug.ac.seeta.exampermits',
    productName: 'Seeta University Exam Permits',
    icon: 'build/seeta-logo.ico',
    win: {
      target: 'nsis',
      icon: 'build/seeta-logo.ico'
    },
    nsis: {
      oneClick: false,
      allowToChangeInstallationDirectory: true,
      createDesktopShortcut: true,
      createStartMenuShortcut: true
    },
    files: [
      'electron-main.js',
      'backend/**/*',
      'frontend/dist/**/*',
      'database/**/*',
      '!backend/node_modules/.cache'
    ]
  },
  devDependencies: {
    electron: '^31.0.0',
    'electron-builder': '^24.13.3'
  }
};

fs.writeFileSync(path.join(__dirname, 'package.json'), JSON.stringify(rootPkg, null, 2), 'utf8');
console.log('✅ Created root desktop package.json');

// 2. Create electron-main.js (Automatically starts the Node.js backend + opens Desktop Window)
const electronMain = `const { app, BrowserWindow, dialog } = require('electron');
const path = require('path');

// Start the Express Backend Server automatically inside the Desktop App
try {
  require(path.join(__dirname, 'backend', 'server.js'));
} catch (err) {
  console.error('Backend startup error:', err);
}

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
`;

fs.writeFileSync(path.join(__dirname, 'electron-main.js'), electronMain, 'utf8');
console.log('✅ Created electron-main.js');

// 3. Update Vite config so built assets load properly inside a Desktop .exe file
const viteConfig = `import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

export default defineConfig({
  plugins: [react()],
  base: './',
  server: { port: 3000 }
});
`;

fs.writeFileSync(path.join(__dirname, 'frontend', 'vite.config.js'), viteConfig, 'utf8');
console.log('✅ Updated frontend/vite.config.js for Desktop packaging');

// 4. Copy Seeta logo to build directory for packaging
const buildDir = path.join(__dirname, 'build');
if (!fs.existsSync(buildDir)) fs.mkdirSync(buildDir, { recursive: true });
const desktopLogoSource = path.join(__dirname, 'seeta.logo.png');
if (fs.existsSync(desktopLogoSource)) {
  fs.copyFileSync(desktopLogoSource, path.join(buildDir, 'seeta-logo.png'));
  console.log('✅ Added Seeta University logo to desktop build assets');
}
