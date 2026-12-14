import Database from 'better-sqlite3';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { runMigrations } from './migrations';

let activeDb: Database.Database | null = null;
let activeDbPath: string | null = null;

export function getDefaultDbDir(): string {
  const localAppData = process.env.LOCALAPPDATA || path.join(os.homedir(), 'AppData', 'Local');
  return path.join(localAppData, 'PerduraLabs', 'Bench');
}

export function getDefaultDbPath(): string {
  const newPath = path.join(getDefaultDbDir(), 'pos.db');
  if (!fs.existsSync(newPath)) {
    const localAppData = process.env.LOCALAPPDATA || path.join(os.homedir(), 'AppData', 'Local');
    const legacyDir = path.join(localAppData, 'KaarvanLabs', 'MobileRepairPOS');
    const legacyPath = path.join(legacyDir, 'pos.db');
    if (fs.existsSync(legacyPath)) {
      fs.mkdirSync(path.dirname(newPath), { recursive: true });
      fs.copyFileSync(legacyPath, newPath);
    }
  }
  return newPath;
}

export function getDefaultBackupDir(): string {
  return path.join(os.homedir(), 'Documents', 'Bench Backups');
}

export function openDatabase(dbPath: string = getDefaultDbPath()): Database.Database {
  const dir = path.dirname(dbPath);
  fs.mkdirSync(dir, { recursive: true });

  const db = new Database(dbPath);
  db.pragma('journal_mode = WAL');
  db.pragma('foreign_keys = ON');
  db.pragma('busy_timeout = 5000');

  runMigrations(db, { defaultBackupDir: getDefaultBackupDir() });

  activeDb = db;
  activeDbPath = dbPath;
  return db;
}

export function getDb(): Database.Database {
  if (!activeDb) {
    throw new Error('Database has not been initialized.');
  }
  return activeDb;
}

export function getActiveDbPath(): string {
  if (!activeDbPath) {
    throw new Error('Database path has not been initialized.');
  }
  return activeDbPath;
}

export function closeDatabase(): void {
  if (activeDb) {
    activeDb.close();
    activeDb = null;
    activeDbPath = null;
  }
}
