import { describe, expect, it } from 'vitest';
import Database from 'better-sqlite3';

describe('Environment & SQLite smoke check', () => {
  it('opens an in-memory SQLite database and runs a query', () => {
    const db = new Database(':memory:');
    db.pragma('foreign_keys = ON');
    const row = db.prepare('SELECT 1 + 1 AS sum').get() as { sum: number };
    expect(row.sum).toBe(2);
    db.close();
  });
});
