import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import Database from 'better-sqlite3';
import { runMigrations } from '../../electron/main/db/migrations';
import { createCustomer } from '../../electron/main/services/customerService';
import {
  createDonorPhone,
  createSparePart,
  listDonorPhones,
  listPartBatches,
  listSpareParts,
  listStockMovements,
  recordPartPurchase,
  recoverComponentFromDonor
} from '../../electron/main/services/inventoryService';
import { createRepair, getRepairById } from '../../electron/main/services/repairService';
import {
  createManualCashbookEntry,
  getCashbookSummary
} from '../../electron/main/services/cashbookService';
import { createExpense } from '../../electron/main/services/expenseService';

describe('Two-Source Inventory (Purchased vs Recovered) & Cashbook', () => {
  let db: Database.Database;

  beforeEach(() => {
    db = new Database(':memory:');
    db.pragma('foreign_keys = ON');
    runMigrations(db, { defaultBackupDir: 'C:\\Backups' });
  });

  afterEach(() => {
    db.close();
  });

  it('tracks Purchased vs Recovered stock separately, excludes Faulty parts, and consumes exact source costs in Repairs', () => {
    const part = createSparePart(db, {
      name: 'Samsung A52 Display Assembly',
      category: 'Display',
      compatibleModel: 'Galaxy A52',
      minStockThreshold: 2
    });

    // Source A: Purchased 8 @ Rs. 3,000
    const purchase = recordPartPurchase(db, {
      partId: part.id,
      quantity: 8,
      unitCost: 3000,
      supplier: 'Hall Road Spares',
      purchaseReference: 'INV-901',
      purchaseDate: '2026-12-10'
    });

    // Source B: Donor Phone acquired for Rs. 5,000
    const donor = createDonorPhone(db, {
      mobileBrand: 'Samsung',
      mobileModel: 'Galaxy A52',
      imeiOrSerial: '351234567890123',
      acquisitionDate: '2026-12-11',
      acquisitionSource: 'Walk-in seller',
      acquisitionCost: 5000
    });

    // Recover 3 Tested displays @ Rs. 1,500 each + 1 Faulty display (should NOT enter usable stock)
    const recGood = recoverComponentFromDonor(db, {
      donorPhoneId: donor.id,
      partId: part.id,
      quantityRecovered: 3,
      conditionStatus: 'Tested',
      assignedUnitCost: 1500,
      dateRecovered: '2026-12-11'
    });

    recoverComponentFromDonor(db, {
      donorPhoneId: donor.id,
      partId: part.id,
      quantityRecovered: 1,
      conditionStatus: 'Faulty',
      assignedUnitCost: 0,
      dateRecovered: '2026-12-11',
      notes: 'Dead touch'
    });

    const sp = listSpareParts(db)[0];
    expect(sp.purchasedQuantity).toBe(8);
    expect(sp.recoveredQuantity).toBe(3);
    expect(sp.quantityAvailable).toBe(11);
    expect(sp.purchasedAvgCost).toBe(3000);
    expect(sp.recoveredAvgCost).toBe(1500);

    const donorUpdated = listDonorPhones(db)[0];
    expect(donorUpdated.allocatedCost).toBe(4500);
    expect(donorUpdated.recoveredCount).toBe(4);

    // Use 1 Purchased (Rs. 3,000) + 1 Recovered (Rs. 1,500) in the SAME repair -> total COGS = Rs. 4,500
    const cust = createCustomer(db, { name: 'Salman', phone: '0300-1122334' });
    const repair = createRepair(db, {
      customerId: cust.id,
      mobileBrand: 'Samsung',
      mobileModel: 'Galaxy A52',
      reportedIssue: 'Screen replacement',
      status: 'Delivered',
      repairCharges: 8000,
      initialPayment: 8000,
      parts: [
        {
          partId: part.id,
          sourceType: 'purchased',
          sourceBatchId: purchase.id,
          quantityRequired: 1,
          quantityUsed: 1
        },
        {
          partId: part.id,
          sourceType: 'recovered',
          sourceBatchId: recGood.id,
          quantityRequired: 1,
          quantityUsed: 1
        }
      ]
    });

    const fullRepair = getRepairById(db, repair.id)!;
    expect(fullRepair.parts).toHaveLength(2);
    expect(fullRepair.partsCost).toBe(4500);

    const afterSp = listSpareParts(db)[0];
    expect(afterSp.purchasedQuantity).toBe(7);
    expect(afterSp.recoveredQuantity).toBe(2);
    expect(afterSp.quantityAvailable).toBe(9);
    expect(listPartBatches(db, part.id)).toHaveLength(2);
    expect(listStockMovements(db).length).toBeGreaterThanOrEqual(4);
  });

  it('aggregates Cashbook inflows, outflows, manual entries, and outstanding receivable', () => {
    const cust = createCustomer(db, { name: 'Kashif', phone: '0321-0009988' });
    createRepair(db, {
      customerId: cust.id,
      mobileBrand: 'Tecno',
      mobileModel: 'Camon 20',
      reportedIssue: 'Charging port',
      status: 'Delivered',
      repairCharges: 3000,
      initialPayment: 2000,
      parts: []
    });
    createExpense(db, {
      description: 'Tea & Refreshments',
      category: 'Miscellaneous',
      amount: 500,
      expenseDate: '2026-12-14'
    });
    createManualCashbookEntry(db, {
      entryDate: '2026-12-14',
      direction: 'in',
      description: 'Owner Petty Cash Top-up',
      category: 'Owner Cash',
      amount: 1000
    });

    const cb = getCashbookSummary(db);
    expect(cb.totalIn).toBe(3000);
    expect(cb.totalOut).toBe(500);
    expect(cb.netCashFlow).toBe(2500);
    expect(cb.outstandingReceivable).toBe(1000);
  });
});
