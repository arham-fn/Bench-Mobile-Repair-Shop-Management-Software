import Database from 'better-sqlite3';
import fs from 'node:fs';
import path from 'node:path';
import type { BackupInfo } from '../../../src/shared/types';
import { getSettings, updateSettings } from './settingsService';

const BACKUP_PREFIX = 'kaarvan-pos-backup-';
const MAX_BACKUPS = 30;
const REQUIRED_TABLES = [
  'customers',
  'repairs',
  'repair_parts',
  'spare_parts',
  'part_purchases',
  'part_consumption',
  'customer_payments',
  'expenses',
  'settings'
];

function formatTimestampForFile(date = new Date()): string {
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}_${pad(date.getHours())}-${pad(date.getMinutes())}-${pad(date.getSeconds())}`;
}

export function listBackups(backupDir: string): BackupInfo[] {
  if (!fs.existsSync(backupDir)) return [];
  const entries = fs.readdirSync(backupDir, { withFileTypes: true });
  return entries
    .filter((e) => e.isFile() && e.name.endsWith('.db'))
    .map((e) => {
      const fullPath = path.join(backupDir, e.name);
      const stat = fs.statSync(fullPath);
      return {
        fileName: e.name,
        filePath: fullPath,
        sizeBytes: stat.size,
        createdAt: stat.mtime.toISOString()
      };
    })
    .sort((a, b) => b.createdAt.localeCompare(a.createdAt));
}

function pruneOldBackups(backupDir: string, keep = MAX_BACKUPS): void {
  const all = listBackups(backupDir);
  for (const old of all.slice(keep)) {
    try {
      fs.unlinkSync(old.filePath);
    } catch {
      // Ignore individual cleanup failure
    }
  }
}

export async function createBackupNow(
  db: Database.Database,
  backupDir: string
): Promise<BackupInfo> {
  fs.mkdirSync(backupDir, { recursive: true });
  const fileName = `${BACKUP_PREFIX}${formatTimestampForFile()}.db`;
  const destPath = path.join(backupDir, fileName);

  await db.backup(destPath);
  validateBackupFile(destPath);

  const nowIso = new Date().toISOString();
  updateSettings(db, { lastBackupAt: nowIso });
  pruneOldBackups(backupDir, MAX_BACKUPS);

  const stat = fs.statSync(destPath);
  return {
    fileName,
    filePath: destPath,
    sizeBytes: stat.size,
    createdAt: stat.mtime.toISOString()
  };
}

export async function runDailyBackupIfNeeded(
  db: Database.Database,
  backupDir: string
): Promise<BackupInfo | null> {
  const settings = getSettings(db);
  const today = new Date().toISOString().slice(0, 10);
  if (settings.lastBackupAt && settings.lastBackupAt.slice(0, 10) === today) {
    return null;
  }
  return createBackupNow(db, backupDir);
}

export function validateBackupFile(filePath: string): void {
  if (!fs.existsSync(filePath)) {
    throw new Error('Selected backup file does not exist.');
  }
  let testDb: Database.Database | null = null;
  try {
    testDb = new Database(filePath, { readonly: true, fileMustExist: true });
    const integrity = testDb.pragma('integrity_check', { simple: true }) as string;
    if (integrity !== 'ok') {
      throw new Error(`Backup integrity check failed: ${integrity}`);
    }
    const existingTables = new Set(
      testDb
        .prepare(`SELECT name FROM sqlite_master WHERE type = 'table'`)
        .all()
        .map((r: unknown) => (r as { name: string }).name)
    );
    for (const req of REQUIRED_TABLES) {
      if (!existingTables.has(req)) {
        throw new Error(`Invalid POS backup: missing required table "${req}".`);
      }
    }
  } finally {
    testDb?.close();
  }
}

export function restoreBackupFile(backupFilePath: string, activeDbPath: string): void {
  validateBackupFile(backupFilePath);

  // Remove WAL/SHM sidecars if present before replacing main db file
  for (const suffix of ['-wal', '-shm']) {
    const sidecar = `${activeDbPath}${suffix}`;
    if (fs.existsSync(sidecar)) {
      fs.unlinkSync(sidecar);
    }
  }

  fs.mkdirSync(path.dirname(activeDbPath), { recursive: true });
  fs.copyFileSync(backupFilePath, activeDbPath);
}
