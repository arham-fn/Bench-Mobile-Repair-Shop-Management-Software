import { BrowserWindow, dialog, ipcMain } from 'electron';
import path from 'node:path';
import { z } from 'zod';
import { closeDatabase, getActiveDbPath, getDb, openDatabase } from '../db/connection';
import {
  createBackupNow,
  listBackups,
  restoreBackupFile
} from '../services/backupService';
import {
  createManualCashbookEntry,
  deleteManualCashbookEntry,
  getCashbookSummary
} from '../services/cashbookService';
import {
  createCustomer,
  deleteCustomer,
  getCustomerDetail,
  listCustomers,
  updateCustomer
} from '../services/customerService';
import {
  createExpense,
  deleteExpense,
  listExpenses,
  updateExpense
} from '../services/expenseService';
import { exportAllBusinessData } from '../services/exportService';
import {
  adjustSparePartStock,
  createDonorPhone,
  createSparePart,
  deleteDonorPhone,
  deleteSparePart,
  listDonorPhones,
  listPartBatches,
  listPartConsumption,
  listPartPurchases,
  listRecoveredParts,
  listSpareParts,
  listStockAdjustments,
  listStockMovements,
  recordPartPurchase,
  recoverComponentFromDonor,
  updateSparePart
} from '../services/inventoryService';
import { generateRepairInvoicePdf, listInvoiceRecords } from '../services/invoiceService';
import {
  getKhataCustomerDetail,
  listKhataCustomers,
  recordKhataPayment
} from '../services/khataService';
import {
  cancelRepair,
  createRepair,
  deleteRepair,
  getRepairById,
  listRepairs,
  updateRepair,
  updateRepairStatus
} from '../services/repairService';
import { getDashboardData, getFinancialReport } from '../services/reportService';
import { globalSearch } from '../services/searchService';
import { getSettings, updateSettings } from '../services/settingsService';
import {
  cancelRepairSchema,
  createDonorPhoneSchema,
  createRepairInputSchema,
  customerInputSchema,
  expenseInputSchema,
  idSchema,
  khataPaymentSchema,
  manualCashbookSchema,
  partPurchaseInputSchema,
  recoverPartSchema,
  repairStatusSchema,
  settingsPatchSchema,
  sparePartInputSchema,
  stockAdjustSchema,
  updateRepairInputSchema
} from './schemas';

export type IpcResponse<T> =
  | { ok: true; data: T }
  | { ok: false; error: string };

function handle<T>(
  channel: string,
  fn: (event: Electron.IpcMainInvokeEvent, ...args: unknown[]) => T | Promise<T>
): void {
  ipcMain.handle(channel, async (event, ...args): Promise<IpcResponse<T>> => {
    try {
      const data = await fn(event, ...args);
      return { ok: true, data };
    } catch (err) {
      if (err instanceof z.ZodError) {
        return { ok: false, error: err.errors[0]?.message || 'Invalid input.' };
      }
      const message = err instanceof Error ? err.message : 'Unexpected error occurred.';
      return { ok: false, error: message };
    }
  });
}

export function registerIpcHandlers(): void {
  // Global Search
  handle('search:global', (_e, rawQuery) => {
    const query = z.string().parse(rawQuery);
    return globalSearch(getDb(), query);
  });

  // Dashboard & Reports
  handle('dashboard:get', () => getDashboardData(getDb()));
  handle('reports:financial', (_e, rawRange) => {
    const range = z
      .object({ startDate: z.string(), endDate: z.string() })
      .parse(rawRange);
    return getFinancialReport(getDb(), range);
  });

  // Customers
  handle('customers:list', (_e, search) => {
    const term = z.string().optional().parse(search);
    return listCustomers(getDb(), term);
  });
  handle('customers:getDetail', (_e, rawId) =>
    getCustomerDetail(getDb(), idSchema.parse(rawId))
  );
  handle('customers:create', (_e, raw) => {
    const input = customerInputSchema.parse(raw);
    return createCustomer(getDb(), input);
  });
  handle('customers:update', (_e, raw) => {
    const parsed = z.object({ id: idSchema, data: customerInputSchema }).parse(raw);
    return updateCustomer(getDb(), parsed.id, parsed.data);
  });
  handle('customers:delete', (_e, rawId) => {
    deleteCustomer(getDb(), idSchema.parse(rawId));
    return true;
  });

  // Repairs
  handle('repairs:list', (_e, rawFilters) => {
    const filters = z
      .object({
        search: z.string().optional(),
        status: z.string().optional(),
        includeCancelled: z.boolean().optional(),
        customerId: idSchema.optional()
      })
      .optional()
      .parse(rawFilters);
    return listRepairs(getDb(), filters);
  });
  handle('repairs:get', (_e, rawId) => getRepairById(getDb(), idSchema.parse(rawId)));
  handle('repairs:create', (_e, raw) => {
    const input = createRepairInputSchema.parse(raw);
    return createRepair(getDb(), input);
  });
  handle('repairs:update', (_e, raw) => {
    const parsed = updateRepairInputSchema.parse(raw);
    return updateRepair(getDb(), parsed.id, parsed.data);
  });
  handle('repairs:updateStatus', (_e, raw) => {
    const parsed = z.object({ id: idSchema, status: repairStatusSchema }).parse(raw);
    return updateRepairStatus(getDb(), parsed.id, parsed.status);
  });
  handle('repairs:cancel', (_e, raw) => {
    const parsed = cancelRepairSchema.parse(raw);
    return cancelRepair(getDb(), parsed.id, {
      reason: parsed.reason,
      refundAmount: parsed.refundAmount,
      returnPartsToStock: parsed.returnPartsToStock
    });
  });
  handle('repairs:delete', (_e, rawId) => {
    deleteRepair(getDb(), idSchema.parse(rawId));
    return true;
  });

  // Invoices
  handle('invoices:list', (_e, rawRepairId) => {
    const repairId = idSchema.optional().parse(rawRepairId);
    return listInvoiceRecords(getDb(), repairId);
  });
  handle('invoices:generatePdf', async (event, rawRepairId) => {
    const repairId = idSchema.parse(rawRepairId);
    const db = getDb();
    const repair = getRepairById(db, repairId);
    if (!repair) throw new Error('Repair not found.');

    const win = BrowserWindow.fromWebContents(event.sender);
    const { canceled, filePath } = await dialog.showSaveDialog(win ?? undefined!, {
      title: 'Save Repair Invoice PDF',
      defaultPath: `Invoice-${repair.repairCode}-${repair.customerName.replace(/[^a-zA-Z0-9_-]/g, '_')}.pdf`,
      filters: [{ name: 'PDF Document', extensions: ['pdf'] }]
    });

    if (canceled || !filePath) {
      return null;
    }
    return generateRepairInvoicePdf(db, repairId, filePath);
  });

  // Inventory (Two-Source)
  handle('inventory:listParts', (_e, rawSearch) => {
    const search = z.string().optional().parse(rawSearch);
    return listSpareParts(getDb(), search);
  });
  handle('inventory:listBatches', (_e, rawPartId) =>
    listPartBatches(getDb(), idSchema.parse(rawPartId))
  );
  handle('inventory:createPart', (_e, raw) => {
    const input = sparePartInputSchema.parse(raw);
    return createSparePart(getDb(), input);
  });
  handle('inventory:updatePart', (_e, raw) => {
    const parsed = z.object({ id: idSchema, data: sparePartInputSchema }).parse(raw);
    return updateSparePart(getDb(), parsed.id, parsed.data);
  });
  handle('inventory:deletePart', (_e, rawId) => {
    deleteSparePart(getDb(), idSchema.parse(rawId));
    return true;
  });
  handle('inventory:recordPurchase', (_e, raw) => {
    const input = partPurchaseInputSchema.parse(raw);
    return recordPartPurchase(getDb(), input);
  });
  handle('inventory:listDonors', () => listDonorPhones(getDb()));
  handle('inventory:createDonor', (_e, raw) => {
    const input = createDonorPhoneSchema.parse(raw);
    return createDonorPhone(getDb(), input);
  });
  handle('inventory:deleteDonor', (_e, rawId) => {
    deleteDonorPhone(getDb(), idSchema.parse(rawId));
    return true;
  });
  handle('inventory:listRecovered', (_e, rawDonorId) => {
    const donorId = idSchema.optional().parse(rawDonorId);
    return listRecoveredParts(getDb(), donorId);
  });
  handle('inventory:recoverPart', (_e, raw) => {
    const input = recoverPartSchema.parse(raw);
    return recoverComponentFromDonor(getDb(), input);
  });
  handle('inventory:adjustStock', (_e, raw) => {
    const parsed = stockAdjustSchema.parse(raw);
    return adjustSparePartStock(getDb(), parsed.partId, parsed.quantityDelta, parsed.reason);
  });
  handle('inventory:listPurchases', () => listPartPurchases(getDb()));
  handle('inventory:listConsumption', () => listPartConsumption(getDb()));
  handle('inventory:listAdjustments', () => listStockAdjustments(getDb()));
  handle('inventory:listMovements', () => listStockMovements(getDb()));

  // Khata
  handle('khata:listCustomers', (_e, rawSearch) => {
    const search = z.string().optional().parse(rawSearch);
    return listKhataCustomers(getDb(), search);
  });
  handle('khata:getDetail', (_e, rawCustomerId) =>
    getKhataCustomerDetail(getDb(), idSchema.parse(rawCustomerId))
  );
  handle('khata:recordPayment', (_e, raw) => {
    const input = khataPaymentSchema.parse(raw);
    return recordKhataPayment(getDb(), input);
  });

  // Cashbook
  handle('cashbook:summary', (_e, rawFilters) => {
    const filters = z
      .object({
        startDate: z.string().optional(),
        endDate: z.string().optional(),
        direction: z.enum(['all', 'in', 'out']).optional()
      })
      .optional()
      .parse(rawFilters);
    return getCashbookSummary(getDb(), filters);
  });
  handle('cashbook:createManual', (_e, raw) => {
    const input = manualCashbookSchema.parse(raw);
    createManualCashbookEntry(getDb(), input);
    return true;
  });
  handle('cashbook:deleteManual', (_e, rawId) => {
    deleteManualCashbookEntry(getDb(), idSchema.parse(rawId));
    return true;
  });

  // Expenses
  handle('expenses:list', (_e, rawFilters) => {
    const filters = z
      .object({
        category: z.string().optional(),
        startDate: z.string().optional(),
        endDate: z.string().optional()
      })
      .optional()
      .parse(rawFilters);
    return listExpenses(getDb(), filters);
  });
  handle('expenses:create', (_e, raw) => {
    const input = expenseInputSchema.parse(raw);
    return createExpense(getDb(), input);
  });
  handle('expenses:update', (_e, raw) => {
    const parsed = z.object({ id: idSchema, data: expenseInputSchema }).parse(raw);
    return updateExpense(getDb(), parsed.id, parsed.data);
  });
  handle('expenses:delete', (_e, rawId) => {
    deleteExpense(getDb(), idSchema.parse(rawId));
    return true;
  });

  // Settings, Export & Backup
  handle('settings:get', () => getSettings(getDb()));
  handle('settings:update', (_e, raw) => {
    const patch = settingsPatchSchema.parse(raw);
    return updateSettings(getDb(), patch);
  });
  handle('settings:chooseBackupDir', async (event) => {
    const win = BrowserWindow.fromWebContents(event.sender);
    const res = await dialog.showOpenDialog(win ?? undefined!, {
      title: 'Select Backup Folder',
      properties: ['openDirectory', 'createDirectory']
    });
    if (res.canceled || res.filePaths.length === 0) return null;
    return updateSettings(getDb(), { backupDir: res.filePaths[0] });
  });

  handle('export:allExcel', async (event) => {
    const win = BrowserWindow.fromWebContents(event.sender);
    const today = new Date().toISOString().slice(0, 10);
    const { canceled, filePath } = await dialog.showSaveDialog(win ?? undefined!, {
      title: 'Export All Business Data',
      defaultPath: `BENCH-Export-${today}.xlsx`,
      filters: [{ name: 'Excel Workbook', extensions: ['xlsx'] }]
    });
    if (canceled || !filePath) return null;
    return exportAllBusinessData(getDb(), filePath);
  });

  handle('backup:list', () => {
    const settings = getSettings(getDb());
    return listBackups(settings.backupDir);
  });
  handle('backup:createNow', async () => {
    const db = getDb();
    const settings = getSettings(db);
    return createBackupNow(db, settings.backupDir);
  });
  handle('backup:restore', async (_e, rawFilePath) => {
    const filePath = z.string().min(1).parse(rawFilePath);
    const dbPath = getActiveDbPath();
    closeDatabase();
    try {
      restoreBackupFile(filePath, dbPath);
    } finally {
      openDatabase(dbPath);
    }
    return true;
  });
  handle('backup:pickAndRestore', async (event) => {
    const win = BrowserWindow.fromWebContents(event.sender);
    const settings = getSettings(getDb());
    const res = await dialog.showOpenDialog(win ?? undefined!, {
      title: 'Select Backup File to Restore',
      defaultPath: settings.backupDir || path.dirname(getActiveDbPath()),
      filters: [{ name: 'SQLite Backup', extensions: ['db'] }],
      properties: ['openFile']
    });
    if (res.canceled || res.filePaths.length === 0) return null;
    const filePath = res.filePaths[0];
    const dbPath = getActiveDbPath();
    closeDatabase();
    try {
      restoreBackupFile(filePath, dbPath);
    } finally {
      openDatabase(dbPath);
    }
    return filePath;
  });
}
