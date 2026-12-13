import { describe, expect, it } from 'vitest';
import Database from 'better-sqlite3';
import { runMigrations } from '../../electron/main/db/migrations';

describe('SQLite schema migrations', () => {
  it('creates all 11 core tables, enables foreign keys, and seeds default settings', () => {
    const db = new Database(':memory:');
    db.pragma('foreign_keys = ON');

    runMigrations(db, { defaultBackupDir: 'C:\\Users\\Test\\Documents\\Kaarvan Labs Backups' });

    const tables = db
      .prepare("SELECT name FROM sqlite_master WHERE type = 'table' AND name NOT LIKE 'sqlite_%'")
      .all()
      .map((r: unknown) => (r as { name: string }).name);

    const expectedTables = [
      'schema_migrations',
      'customers',
      'spare_parts',
      'part_purchases',
      'repairs',
      'repair_parts',
      'part_consumption',
      'stock_adjustments',
      'customer_payments',
      'expenses',
      'invoice_records',
      'settings'
    ];

    for (const table of expectedTables) {
      expect(tables).toContain(table);
    }

    const fkStatus = db.pragma('foreign_keys', { simple: true });
    expect(fkStatus).toBe(1);

    const themeRow = db
      .prepare("SELECT value FROM settings WHERE key = 'theme'")
      .get() as { value: string } | undefined;
    expect(themeRow?.value).toBe('blue');

    const appearanceRow = db
      .prepare("SELECT value FROM settings WHERE key = 'appearance'")
      .get() as { value: string } | undefined;
    expect(appearanceRow?.value).toBe('light');

    // Idempotency: running migrations again should not fail or overwrite settings
    db.prepare("UPDATE settings SET value = 'green' WHERE key = 'theme'").run();
    runMigrations(db, { defaultBackupDir: 'C:\\Users\\Test\\Documents\\Kaarvan Labs Backups' });
    const updatedTheme = db
      .prepare("SELECT value FROM settings WHERE key = 'theme'")
      .get() as { value: string };
    expect(updatedTheme.value).toBe('green');

    db.close();
  });
});
