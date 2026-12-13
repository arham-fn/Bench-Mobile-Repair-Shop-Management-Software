import { app, BrowserWindow, dialog } from 'electron';
import path from 'node:path';
import { closeDatabase, openDatabase } from './db/connection';
import { registerIpcHandlers } from './ipc/registerHandlers';
import { runDailyBackupIfNeeded } from './services/backupService';
import { getSettings } from './services/settingsService';
import { runVisualQa } from './qaRunner';

let mainWindow: BrowserWindow | null = null;

function createWindow(): void {
  mainWindow = new BrowserWindow({
    width: 1366,
    height: 768,
    minWidth: 1180,
    minHeight: 700,
    backgroundColor: '#f8fafc',
    title: 'Kaarvan Labs Mobile Repairing POS System',
    icon: path.join(__dirname, '../build/icon.png'),
    autoHideMenuBar: true,
    webPreferences: {
      preload: path.join(__dirname, 'preload.cjs'),
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: false
    }
  });

  if (process.env.VITE_DEV_SERVER_URL) {
    void mainWindow.loadURL(process.env.VITE_DEV_SERVER_URL);
  } else {
    void mainWindow.loadFile(path.join(__dirname, '../dist/index.html'));
  }

  mainWindow.on('closed', () => {
    mainWindow = null;
  });
}

app.whenReady().then(async () => {
  try {
    const qaDir = process.env.KAARVAN_QA_DIR;
    const db = qaDir ? openDatabase(path.join(qaDir, 'qa.db')) : openDatabase();
    registerIpcHandlers();
    createWindow();

    if (qaDir && mainWindow) {
      mainWindow.webContents.once('did-finish-load', () => {
        runVisualQa(mainWindow!, db, qaDir)
          .then(() => {
            closeDatabase();
            app.quit();
          })
          .catch((err) => {
            console.error('Visual QA failed:', err);
            closeDatabase();
            app.exit(1);
          });
      });
      return;
    }

    // Run daily auto-backup non-blockingly, surfacing errors visibly if backup fails
    const settings = getSettings(db);
    runDailyBackupIfNeeded(db, settings.backupDir).catch((err) => {
      const msg = err instanceof Error ? err.message : String(err);
      dialog.showErrorBox(
        'Automatic Backup Failed',
        `Could not create daily backup in "${settings.backupDir}":\n\n${msg}`
      );
    });
  } catch (err) {
    const msg = err instanceof Error ? err.message : String(err);
    dialog.showErrorBox('Database Startup Error', msg);
    app.quit();
  }

  app.on('activate', () => {
    if (BrowserWindow.getAllWindows().length === 0) createWindow();
  });
});

app.on('window-all-closed', () => {
  closeDatabase();
  if (process.platform !== 'darwin') app.quit();
});
