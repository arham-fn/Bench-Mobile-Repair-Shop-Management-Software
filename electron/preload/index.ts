import { contextBridge, ipcRenderer } from 'electron';
import type {
  AppSettings,
  BackupInfo,
  Customer,
  CustomerPayment,
  CustomerSummary,
  DashboardData,
  Expense,
  ExpenseCategory,
  FinancialReport,
  InvoiceRecord,
  KhataCustomerDetail,
  PartConsumption,
  PartPurchase,
  Repair,
  RepairStatus,
  SparePart,
  StockAdjustment
} from '../../src/shared/types';
import type { IpcResponse } from '../main/ipc/registerHandlers';

async function invoke<T>(channel: string, ...args: unknown[]): Promise<T> {
  const res = (await ipcRenderer.invoke(channel, ...args)) as IpcResponse<T>;
  if (!res.ok) {
    throw new Error(res.error);
  }
  return res.data;
}

const posApi = {
  getDashboard: () => invoke<DashboardData>('dashboard:get'),
  getFinancialReport: (range: { startDate: string; endDate: string }) =>
    invoke<FinancialReport>('reports:financial', range),

  listCustomers: (search?: string) => invoke<CustomerSummary[]>('customers:list', search),
  createCustomer: (data: { name: string; phone?: string | null }) =>
    invoke<Customer>('customers:create', data),
  updateCustomer: (id: number, data: { name: string; phone?: string | null }) =>
    invoke<Customer>('customers:update', { id, data }),

  listRepairs: (filters?: {
    search?: string;
    status?: string;
    includeCancelled?: boolean;
    customerId?: number;
  }) => invoke<Repair[]>('repairs:list', filters),
  getRepair: (id: number) => invoke<Repair | null>('repairs:get', id),
  createRepair: (data: {
    customerId: number;
    mobileBrand: string;
    mobileModel: string;
    reportedIssue: string;
    diagnosisNotes?: string | null;
    status: RepairStatus;
    repairCharges: number;
    initialPayment?: number;
    parts?: Array<{ partId: number; quantityRequired: number; quantityUsed: number }>;
  }) => invoke<Repair>('repairs:create', data),
  updateRepair: (
    id: number,
    data: {
      customerId: number;
      mobileBrand: string;
      mobileModel: string;
      reportedIssue: string;
      diagnosisNotes?: string | null;
      status: RepairStatus;
      repairCharges: number;
      parts?: Array<{ partId: number; quantityRequired: number; quantityUsed: number }>;
    }
  ) => invoke<Repair>('repairs:update', { id, data }),
  updateRepairStatus: (id: number, status: RepairStatus) =>
    invoke<Repair>('repairs:updateStatus', { id, status }),
  cancelRepair: (
    id: number,
    data: { reason: string; refundAmount: number; returnPartsToStock: boolean }
  ) => invoke<Repair>('repairs:cancel', { id, ...data }),

  listInvoices: (repairId?: number) => invoke<InvoiceRecord[]>('invoices:list', repairId),
  generateInvoicePdf: (repairId: number) =>
    invoke<{ record: InvoiceRecord; outputPath: string } | null>(
      'invoices:generatePdf',
      repairId
    ),

  listSpareParts: (search?: string) => invoke<SparePart[]>('inventory:listParts', search),
  createSparePart: (data: {
    name: string;
    category: string;
    compatibleModel?: string | null;
    minStockThreshold?: number;
    initialQuantity?: number;
    initialUnitCost?: number;
  }) => invoke<SparePart>('inventory:createPart', data),
  updateSparePart: (
    id: number,
    data: {
      name: string;
      category: string;
      compatibleModel?: string | null;
      minStockThreshold?: number;
    }
  ) => invoke<SparePart>('inventory:updatePart', { id, data }),
  recordPartPurchase: (data: {
    partId: number;
    quantity: number;
    unitCost: number;
    supplier?: string | null;
    purchaseDate: string;
    notes?: string | null;
  }) => invoke<PartPurchase>('inventory:recordPurchase', data),
  adjustStock: (data: { partId: number; quantityDelta: number; reason: string }) =>
    invoke<SparePart>('inventory:adjustStock', data),
  listPartPurchases: () => invoke<PartPurchase[]>('inventory:listPurchases'),
  listPartConsumption: () => invoke<PartConsumption[]>('inventory:listConsumption'),
  listStockAdjustments: () => invoke<StockAdjustment[]>('inventory:listAdjustments'),

  listKhataCustomers: (search?: string) =>
    invoke<CustomerSummary[]>('khata:listCustomers', search),
  getKhataDetail: (customerId: number) =>
    invoke<KhataCustomerDetail>('khata:getDetail', customerId),
  recordKhataPayment: (data: {
    customerId: number;
    repairId: number | null;
    amount: number;
    paymentDate: string;
    notes?: string | null;
  }) => invoke<CustomerPayment>('khata:recordPayment', data),

  listExpenses: (filters?: { category?: string; startDate?: string; endDate?: string }) =>
    invoke<Expense[]>('expenses:list', filters),
  createExpense: (data: {
    description: string;
    category: ExpenseCategory;
    amount: number;
    expenseDate: string;
    notes?: string | null;
  }) => invoke<Expense>('expenses:create', data),
  updateExpense: (
    id: number,
    data: {
      description: string;
      category: ExpenseCategory;
      amount: number;
      expenseDate: string;
      notes?: string | null;
    }
  ) => invoke<Expense>('expenses:update', { id, data }),
  deleteExpense: (id: number) => invoke<boolean>('expenses:delete', id),

  getSettings: () => invoke<AppSettings>('settings:get'),
  updateSettings: (patch: Partial<AppSettings>) =>
    invoke<AppSettings>('settings:update', patch),
  chooseBackupDir: () => invoke<AppSettings | null>('settings:chooseBackupDir'),

  exportAllExcel: () => invoke<string | null>('export:allExcel'),
  listBackups: () => invoke<BackupInfo[]>('backup:list'),
  createBackupNow: () => invoke<BackupInfo>('backup:createNow'),
  restoreBackup: (filePath: string) => invoke<boolean>('backup:restore', filePath),
  pickAndRestoreBackup: () => invoke<string | null>('backup:pickAndRestore')
};

export type PosApi = typeof posApi;

contextBridge.exposeInMainWorld('posApi', posApi);
