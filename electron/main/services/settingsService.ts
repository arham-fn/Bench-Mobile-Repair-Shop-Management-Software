import type Database from 'better-sqlite3';
import type { AppSettings, AppearanceMode, ThemeName } from '../../../src/shared/types';
import { getDefaultBackupDir } from '../db/connection';

export function getSettings(db: Database.Database): AppSettings {
  const rows = db.prepare(`SELECT key, value FROM settings`).all() as Array<{
    key: string;
    value: string;
  }>;
  const map = new Map(rows.map((r) => [r.key, r.value]));

  return {
    shopName: map.get('shopName') || 'Mobile Repairing Shop',
    shopPhone: map.get('shopPhone') || '',
    shopAddress: map.get('shopAddress') || '',
    currencyDisplay: map.get('currencyDisplay') || 'Rs.',
    theme: (map.get('theme') as ThemeName) || 'blue',
    appearance: (map.get('appearance') as AppearanceMode) || 'light',
    reducedMotion: map.get('reducedMotion') === 'true',
    backupDir: map.get('backupDir') || getDefaultBackupDir(),
    lastBackupAt: map.get('lastBackupAt') || null
  };
}

export function updateSettings(
  db: Database.Database,
  patch: Partial<AppSettings>
): AppSettings {
  const upsert = db.prepare(
    `INSERT INTO settings (key, value) VALUES (?, ?)
     ON CONFLICT(key) DO UPDATE SET value = excluded.value`
  );

  const tx = db.transaction(() => {
    for (const [k, v] of Object.entries(patch)) {
      if (v !== undefined) {
        upsert.run(k, v === null ? '' : String(v));
      }
    }
    return getSettings(db);
  });

  return tx();
}
