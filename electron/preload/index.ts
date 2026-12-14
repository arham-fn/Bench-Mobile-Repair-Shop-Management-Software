import { contextBridge, ipcRenderer } from 'electron';
import type {
  AppSettings,
  BackupInfo,
  CashbookSummary,
  Customer,
  CustomerDetail,
  CustomerPayment,
  CustomerSummary,
  DashboardData,
  DonorPhone,
  Expense,
  ExpenseCategory,
  FinancialReport,
  GlobalSearchResult,
  InventorySourceType,
  InvoiceRecord,
  KhataCustomerDetail,
  PartBatch,
  PartConsumption,
  PartPurchase,
  RecoveredCondition,
  RecoveredPart,
  Repair,
  RepairStatus,
  SparePart,
  StockAdjustment,
  StockMovement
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
  globalSearch: (query: string) => invoke<GlobalSearchResult>('search:global', query),

  getDashboard: () => invoke<DashboardData>('dashboard:get'),
  getFinancialReport: (range: { startDate: string; endDate: string }) =>
    invoke<FinancialReport>('reports:financial', range),

  listCustomers: (search?: string) => invoke<CustomerSummary[]>('customers:list', search),
  getCustomerDetail: (id: number) => invoke<CustomerDetail>('customers:getDetail', id),
  createCustomer: (data: { name: string; phone?: string | null; notes?: string | null }) =>
    invoke<Customer>('customers:create', data),
  updateCustomer: (
    id: number,
    data: { name: string; phone?: string | null; notes?: string | null }
  ) => invoke<Customer>('customers:update', { id, data }),
  deleteCustomer: (id: number) => invoke<boolean>('customers:delete', id),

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
    imei?: string | null;
    reportedIssue: string;
    diagnosisNotes?: string | null;
    status: RepairStatus;
    estimatedCharges?: number;
    repairCharges: number;
    initialPayment?: number;
    estimatedCompletionDate?: string | null;
    warrantyDays?: number;
    parts?: Array<{
      partId: number;
      sourceType?: InventorySourceType;
      sourceBatchId?: number | null;
      quantityRequired: number;
      quantityUsed: number;
    }>;
  }) => invoke<Repair>('repairs:create', data),
  updateRepair: (
    id: number,
    data: {
      customerId: number;
      mobileBrand: string;
      mobileModel: string;
      imei?: string | null;
      reportedIssue: string;
      diagnosisNotes?: string | null;
      status: RepairStatus;
      estimatedCharges?: number;
      repairCharges: number;
      estimatedCompletionDate?: string | null;
      warrantyDays?: number;
      parts?: Array<{
        partId: number;
        sourceType?: InventorySourceType;
        sourceBatchId?: number | null;
        quantityRequired: number;
        quantityUsed: number;
      }>;
    }
  ) => invoke<Repair>('repairs:update', { id, data }),
  updateRepairStatus: (id: number, status: RepairStatus) =>
    invoke<Repair>('repairs:updateStatus', { id, status }),
  cancelRepair: (
    id: number,
    data: { reason: string; refundAmount: number; returnPartsToStock: boolean }
  ) => invoke<Repair>('repairs:cancel', { id, ...data }),
  deleteRepair: (id: number) => invoke<boolean>('repairs:delete', id),

  listInvoices: (repairId?: number) => invoke<InvoiceRecord[]>('invoices:list', repairId),
  generateInvoicePdf: (repairId: number) =>
    invoke<{ record: InvoiceRecord; outputPath: string } | null>(
      'invoices:generatePdf',
      repairId
    ),

  listSpareParts: (search?: string) => invoke<SparePart[]>('inventory:listParts', search),
  listPartBatches: (partId: number) => invoke<PartBatch[]>('inventory:listBatches', partId),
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
  deleteSparePart: (id: number) => invoke<boolean>('inventory:deletePart', id),
  recordPartPurchase: (data: {
    partId: number;
    quantity: number;
    unitCost: number;
    supplier?: string | null;
    purchaseReference?: string | null;
    purchaseDate: string;
    notes?: string | null;
  }) => invoke<PartPurchase>('inventory:recordPurchase', data),
  listDonorPhones: () => invoke<DonorPhone[]>('inventory:listDonors'),
  createDonorPhone: (data: {
    mobileBrand: string;
    mobileModel: string;
    imeiOrSerial?: string | null;
    acquisitionDate: string;
    acquisitionSource?: string | null;
    acquisitionCost: number;
    notes?: string | null;
  }) => invoke<DonorPhone>('inventory:createDonor', data),
  deleteDonorPhone: (id: number) => invoke<boolean>('inventory:deleteDonor', id),
  listRecoveredParts: (donorPhoneId?: number) =>
    invoke<RecoveredPart[]>('inventory:listRecovered', donorPhoneId),
  recoverPartFromDonor: (data: {
    donorPhoneId: number;
    partId: number;
    quantityRecovered: number;
    conditionStatus: RecoveredCondition;
    assignedUnitCost: number;
    dateRecovered: string;
    notes?: string | null;
  }) => invoke<RecoveredPart>('inventory:recoverPart', data),
  adjustStock: (data: { partId: number; quantityDelta: number; reason: string }) =>
    invoke<SparePart>('inventory:adjustStock', data),
  listPartPurchases: () => invoke<PartPurchase[]>('inventory:listPurchases'),
  listPartConsumption: () => invoke<PartConsumption[]>('inventory:listConsumption'),
  listStockAdjustments: () => invoke<StockAdjustment[]>('inventory:listAdjustments'),
  listStockMovements: () => invoke<StockMovement[]>('inventory:listMovements'),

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

  getCashbookSummary: (filters?: {
    startDate?: string;
    endDate?: string;
    direction?: 'all' | 'in' | 'out';
  }) => invoke<CashbookSummary>('cashbook:summary', filters),
  createManualCashbookEntry: (data: {
    entryDate: string;
    direction: 'in' | 'out';
    description: string;
    category: string;
    amount: number;
    notes?: string | null;
  }) => invoke<boolean>('cashbook:createManual', data),
  deleteManualCashbookEntry: (id: number) => invoke<boolean>('cashbook:deleteManual', id),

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
