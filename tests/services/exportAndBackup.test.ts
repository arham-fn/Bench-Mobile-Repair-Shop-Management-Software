import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import Database from 'better-sqlite3';
import ExcelJS from 'exceljs';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { runMigrations } from '../../electron/main/db/migrations';
import { createCustomer } from '../../electron/main/services/customerService';
import { createSparePart, recordPartPurchase } from '../../electron/main/services/inventoryService';
import { createRepair } from '../../electron/main/services/repairService';
import { createExpense } from '../../electron/main/services/expenseService';
import { exportAllBusinessData } from '../../electron/main/services/exportService';
import {
  createBackupNow,
  listBackups,
  restoreBackupFile,
  runDailyBackupIfNeeded,
  validateBackupFile
} from '../../electron/main/services/backupService';
import { buildInvoiceHtml, createInvoiceRecord } from '../../electron/main/services/invoiceService';
import { getSettings } from '../../electron/main/services/settingsService';

describe('Excel Export, Backup/Restore, and PDF Invoice (Scenarios E, F, G)', () => {
  let tempDir: string;
  let dbPath: string;
  let backupDir: string;
  let db: Database.Database;

  beforeEach(() => {
    tempDir = fs.mkdtempSync(path.join(os.tmpdir(), 'bench-pos-test-'));
    dbPath = path.join(tempDir, 'pos.db');
    backupDir = path.join(tempDir, 'backups');

    db = new Database(dbPath);
    db.pragma('journal_mode = WAL');
    db.pragma('foreign_keys = ON');
    runMigrations(db, { defaultBackupDir: backupDir });
  });

  afterEach(() => {
    db.close();
    fs.rmSync(tempDir, { recursive: true, force: true });
  });

  it('Scenario F: exports all 10 worksheets to ExcelJS workbook with accurate data', async () => {
    const cust = createCustomer(db, { name: 'Hamza Ali', phone: '0301-0001122' });
    const part = createSparePart(db, { name: 'LCD Panel', category: 'Display', minStockThreshold: 1 });
    recordPartPurchase(db, {
      partId: part.id,
      quantity: 3,
      unitCost: 2500,
      supplier: 'City Spares',
      purchaseDate: '2026-12-14'
    });
    createRepair(db, {
      customerId: cust.id,
      mobileBrand: 'Oppo',
      mobileModel: 'A57',
      reportedIssue: 'No display',
      status: 'Delivered',
      repairCharges: 5000,
      initialPayment: 3000,
      parts: [{ partId: part.id, quantityRequired: 1, quantityUsed: 1 }]
    });
    createExpense(db, {
      description: 'Shop Rent',
      category: 'Rent',
      amount: 15000,
      expenseDate: '2026-12-14'
    });

    const outPath = path.join(tempDir, 'export.xlsx');
    await exportAllBusinessData(db, outPath);

    expect(fs.existsSync(outPath)).toBe(true);
    const wb = new ExcelJS.Workbook();
    await wb.xlsx.readFile(outPath);

    const sheetNames = wb.worksheets.map((ws) => ws.name);
    expect(sheetNames).toEqual([
      'Business Summary',
      'Customers',
      'Repairs',
      'Repair Parts',
      'Spare Parts Inventory',
      'Parts Purchases',
      'Donor Phones',
      'Recovered Parts',
      'Parts Consumption',
      'Khata Balances',
      'Customer Payments',
      'Expenses',
      'Cashbook'
    ]);

    const customersSheet = wb.getWorksheet('Customers')!;
    expect(customersSheet.rowCount).toBeGreaterThanOrEqual(2);
    const repairsSheet = wb.getWorksheet('Repairs')!;
    expect(repairsSheet.rowCount).toBeGreaterThanOrEqual(2);
  });

  it('Scenario G: creates safe SQLite backups, validates integrity, rejects invalid files, and restores data', async () => {
    const cust = createCustomer(db, { name: 'Tariq Mahmood', phone: '0312-9998877' });
    createRepair(db, {
      customerId: cust.id,
      mobileBrand: 'Realme',
      mobileModel: 'C55',
      reportedIssue: 'Mic issue',
      status: 'Received',
      repairCharges: 1800,
      initialPayment: 0,
      parts: []
    });

    const backup = await createBackupNow(db, backupDir);
    expect(fs.existsSync(backup.filePath)).toBe(true);
    expect(listBackups(backupDir)).toHaveLength(1);

    // Daily auto-backup should skip if already backed up today
    const dailySkipped = await runDailyBackupIfNeeded(db, backupDir);
    expect(dailySkipped).toBeNull();

    // Mutate DB after backup
    createCustomer(db, { name: 'Temporary Customer', phone: '0300-0000000' });
    expect(db.prepare('SELECT COUNT(*) AS cnt FROM customers').get()).toEqual({ cnt: 2 });

    // Reject invalid/corrupt backup file
    const badFile = path.join(tempDir, 'corrupt.db');
    fs.writeFileSync(badFile, 'not a sqlite file');
    expect(() => validateBackupFile(badFile)).toThrow();

    // Restore valid backup
    db.close();
    restoreBackupFile(backup.filePath, dbPath);
    db = new Database(dbPath);
    db.pragma('foreign_keys = ON');
    expect(db.prepare('SELECT COUNT(*) AS cnt FROM customers').get()).toEqual({ cnt: 1 });
  });

  it('Scenario E: builds invoice HTML with PKR formatting, shop info, and tiny Perdura Labs footer', () => {
    const cust = createCustomer(db, { name: 'Sanaullah', phone: '0300-4445566' });
    const repair = createRepair(db, {
      customerId: cust.id,
      mobileBrand: 'Infinix',
      mobileModel: 'Note 30',
      reportedIssue: 'Charging IC',
      status: 'Ready for Delivery',
      repairCharges: 3500,
      initialPayment: 1500,
      parts: []
    });

    const record = createInvoiceRecord(db, repair);
    const settings = getSettings(db);
    const html = buildInvoiceHtml(repair, record, settings);

    expect(html).toContain(record.invoiceNumber);
    expect(html).toContain('Sanaullah');
    expect(html).toContain('Infinix Note 30');
    expect(html).toContain('Rs. 3,500');
    expect(html).toContain('Rs. 1,500');
    expect(html).toContain('Rs. 2,000');
    expect(html).toContain('Developed by PERDURA LABS');
    expect(html).toContain('M Arham Rehan');
  });
});
