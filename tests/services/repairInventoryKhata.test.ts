import { beforeEach, afterEach, describe, expect, it } from 'vitest';
import Database from 'better-sqlite3';
import { runMigrations } from '../../electron/main/db/migrations';
import { createCustomer, listCustomers } from '../../electron/main/services/customerService';
import {
  createSparePart,
  recordPartPurchase,
  adjustSparePartStock,
  listSpareParts
} from '../../electron/main/services/inventoryService';
import {
  createRepair,
  updateRepair,
  updateRepairStatus,
  cancelRepair,
  getRepairById,
  listRepairs
} from '../../electron/main/services/repairService';
import {
  recordKhataPayment,
  getKhataCustomerDetail,
  listKhataCustomers
} from '../../electron/main/services/khataService';
import { createExpense } from '../../electron/main/services/expenseService';
import { getDashboardData, getFinancialReport } from '../../electron/main/services/reportService';

describe('Core POS Business Logic (Scenarios A, B, C, D)', () => {
  let db: Database.Database;

  beforeEach(() => {
    db = new Database(':memory:');
    db.pragma('foreign_keys = ON');
    runMigrations(db, { defaultBackupDir: 'C:\\Backups' });
  });

  afterEach(() => {
    db.close();
  });

  it('Scenario A: creates customer & repair, updates status, and searches by name/phone/brand/model', () => {
    const customer = createCustomer(db, { name: 'Bilal Ahmed', phone: '0300-1234567' });
    const repair = createRepair(db, {
      customerId: customer.id,
      mobileBrand: 'Samsung',
      mobileModel: 'Galaxy A54',
      reportedIssue: 'Broken screen',
      diagnosisNotes: 'Needs OLED replacement',
      status: 'Received',
      repairCharges: 12000,
      initialPayment: 0,
      parts: []
    });

    expect(repair.repairCode).toMatch(/^REP-/);
    expect(repair.status).toBe('Received');

    const updated = updateRepairStatus(db, repair.id, 'Diagnosing');
    expect(updated.status).toBe('Diagnosing');

    expect(listRepairs(db, { search: 'Bilal' })).toHaveLength(1);
    expect(listRepairs(db, { search: '0300-1234567' })).toHaveLength(1);
    expect(listRepairs(db, { search: 'Samsung' })).toHaveLength(1);
    expect(listRepairs(db, { search: 'A54' })).toHaveLength(1);
  });

  it('Scenario B: tracks spare parts, weighted avg cost on purchase, delta-only deduction on repair edit, and blocks negative stock', () => {
    const part = createSparePart(db, {
      name: 'iPhone 13 OLED Screen',
      category: 'Display',
      compatibleModel: 'iPhone 13',
      minStockThreshold: 2
    });

    // Purchase 4 units @ Rs. 10,000
    recordPartPurchase(db, {
      partId: part.id,
      quantity: 4,
      unitCost: 10000,
      supplier: 'Lahore Parts Hub',
      purchaseDate: '2026-12-10'
    });

    // Purchase 2 units @ Rs. 13,000 -> weighted avg = (4*10000 + 2*13000)/6 = 11,000
    recordPartPurchase(db, {
      partId: part.id,
      quantity: 2,
      unitCost: 13000,
      supplier: 'Lahore Parts Hub',
      purchaseDate: '2026-12-11'
    });

    let parts = listSpareParts(db);
    expect(parts[0].quantityAvailable).toBe(6);
    expect(Math.round(parts[0].avgUnitCost)).toBe(11000);

    const customer = createCustomer(db, { name: 'Usman Tariq', phone: '0321-9876543' });
    const repair = createRepair(db, {
      customerId: customer.id,
      mobileBrand: 'Apple',
      mobileModel: 'iPhone 13',
      reportedIssue: 'Cracked display',
      status: 'Repairing',
      repairCharges: 18000,
      initialPayment: 0,
      parts: [{ partId: part.id, quantityRequired: 1, quantityUsed: 1 }]
    });

    parts = listSpareParts(db);
    expect(parts[0].quantityAvailable).toBe(5);
    expect(repair.partsCost).toBe(10000);

    // Edit repair without changing quantityUsed -> should NOT deduct again
    updateRepair(db, repair.id, {
      customerId: customer.id,
      mobileBrand: 'Apple',
      mobileModel: 'iPhone 13',
      reportedIssue: 'Cracked display + frame',
      status: 'Repairing',
      repairCharges: 18500,
      parts: [{ partId: part.id, quantityRequired: 1, quantityUsed: 1 }]
    });
    expect(listSpareParts(db)[0].quantityAvailable).toBe(5);

    // Edit repair to use 2 units -> only 1 more deducted (remaining = 4)
    updateRepair(db, repair.id, {
      customerId: customer.id,
      mobileBrand: 'Apple',
      mobileModel: 'iPhone 13',
      reportedIssue: 'Cracked display + frame',
      status: 'Repairing',
      repairCharges: 18500,
      parts: [{ partId: part.id, quantityRequired: 2, quantityUsed: 2 }]
    });
    expect(listSpareParts(db)[0].quantityAvailable).toBe(4);

    // Trying to use 10 units (> 4 available) should throw
    expect(() =>
      updateRepair(db, repair.id, {
        customerId: customer.id,
        mobileBrand: 'Apple',
        mobileModel: 'iPhone 13',
        reportedIssue: 'Cracked display',
        status: 'Repairing',
        repairCharges: 18500,
        parts: [{ partId: part.id, quantityRequired: 10, quantityUsed: 10 }]
      })
    ).toThrow(/insufficient.*stock/i);

    // Stock adjustment cannot go negative
    expect(() => adjustSparePartStock(db, part.id, -10, 'Damaged')).toThrow(/negative/i);
  });

  it('Scenario C: Khata tracks Rs. 5,000 repair -> Rs. 2,000 paid -> Rs. 3,000 due -> Rs. 1,000 paid -> Rs. 2,000 due, plus FIFO lump-sum', () => {
    const ali = createCustomer(db, { name: 'Ali Khan', phone: '0333-5551122' });
    const repair1 = createRepair(db, {
      customerId: ali.id,
      mobileBrand: 'Xiaomi',
      mobileModel: 'Redmi Note 12',
      reportedIssue: 'Charging port',
      status: 'Delivered',
      repairCharges: 5000,
      initialPayment: 2000,
      parts: []
    });

    expect(repair1.paidAmount).toBe(2000);
    expect(repair1.outstandingBalance).toBe(3000);

    recordKhataPayment(db, {
      customerId: ali.id,
      repairId: repair1.id,
      amount: 1000,
      paymentDate: '2026-12-14',
      notes: 'Second installment'
    });

    const refreshed = getRepairById(db, repair1.id)!;
    expect(refreshed.paidAmount).toBe(3000);
    expect(refreshed.outstandingBalance).toBe(2000);

    const detail = getKhataCustomerDetail(db, ali.id);
    expect(detail.customer.outstandingBalance).toBe(2000);
    expect(detail.payments).toHaveLength(2);

    // Second repair Rs. 1,500 (unpaid) -> total balance Rs. 3,500
    const repair2 = createRepair(db, {
      customerId: ali.id,
      mobileBrand: 'Xiaomi',
      mobileModel: 'Redmi Note 12',
      reportedIssue: 'Speaker',
      status: 'Delivered',
      repairCharges: 1500,
      initialPayment: 0,
      parts: []
    });

    // Lump-sum Rs. 2,500 -> FIFO allocates Rs. 2,000 to repair1 (settled) and Rs. 500 to repair2
    recordKhataPayment(db, {
      customerId: ali.id,
      repairId: null,
      amount: 2500,
      paymentDate: '2026-12-14',
      notes: 'Lump-sum settlement'
    });

    expect(getRepairById(db, repair1.id)!.outstandingBalance).toBe(0);
    expect(getRepairById(db, repair2.id)!.outstandingBalance).toBe(1000);
    expect(listKhataCustomers(db).find((c) => c.id === ali.id)?.outstandingBalance).toBe(1000);

    // Overpayment beyond Rs. 1,000 should throw
    expect(() =>
      recordKhataPayment(db, {
        customerId: ali.id,
        repairId: null,
        amount: 1500,
        paymentDate: '2026-12-14'
      })
    ).toThrow(/exceeds/i);
  });

  it('Scenario D: calculates revenue, parts COGS, expenses, net profit, and cancel/refund reversals accurately', () => {
    const part = createSparePart(db, {
      name: 'Battery 5000mAh',
      category: 'Battery',
      minStockThreshold: 2
    });
    recordPartPurchase(db, {
      partId: part.id,
      quantity: 5,
      unitCost: 1500,
      purchaseDate: '2026-12-01'
    });

    const cust = createCustomer(db, { name: 'Zain Raza', phone: '0345-1112233' });
    const repair = createRepair(db, {
      customerId: cust.id,
      mobileBrand: 'Vivo',
      mobileModel: 'Y21',
      reportedIssue: 'Battery drain',
      status: 'Delivered',
      repairCharges: 4000,
      initialPayment: 2500,
      parts: [{ partId: part.id, quantityRequired: 1, quantityUsed: 1 }]
    });

    createExpense(db, {
      description: 'Shop Electricity Bill',
      category: 'Electricity',
      amount: 1000,
      expenseDate: '2026-12-14'
    });

    const today = new Date().toISOString().slice(0, 10);
    const report = getFinancialReport(db, { startDate: '2026-12-01', endDate: '2026-12-31' });
    // Revenue = 4,000; Parts Cost = 1,500; Expenses = 1,000; Net Profit = 1,500
    expect(report.repairRevenueInRange).toBe(4000);
    expect(report.partsCostInRange).toBe(1500);
    expect(report.operatingExpensesInRange).toBe(1000);
    expect(report.estimatedNetProfitInRange).toBe(1500);
    expect(report.collectedPaymentsInRange).toBe(2500);
    expect(report.totalOutstandingBalances).toBe(1500);

    // Cancel & refund Rs. 2,500 + return part to stock
    cancelRepair(db, repair.id, {
      reason: 'Customer returned device',
      refundAmount: 2500,
      returnPartsToStock: true
    });

    const afterCancelReport = getFinancialReport(db, {
      startDate: '2026-12-01',
      endDate: '2026-12-31'
    });
    expect(afterCancelReport.repairRevenueInRange).toBe(0);
    expect(afterCancelReport.partsCostInRange).toBe(0);
    expect(afterCancelReport.collectedPaymentsInRange).toBe(0);
    expect(afterCancelReport.totalOutstandingBalances).toBe(0);
    expect(listSpareParts(db)[0].quantityAvailable).toBe(5);
    expect(listCustomers(db)).toHaveLength(1);

    const dash = getDashboardData(db, today);
    expect(dash.activeRepairsCount).toBe(0);
  });
});
