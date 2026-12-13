export type RepairStatus =
  | 'Received'
  | 'Diagnosing'
  | 'Waiting for Parts'
  | 'Repairing'
  | 'Ready for Delivery'
  | 'Delivered';

export const REPAIR_STATUSES: RepairStatus[] = [
  'Received',
  'Diagnosing',
  'Waiting for Parts',
  'Repairing',
  'Ready for Delivery',
  'Delivered'
];

export type ExpenseCategory =
  | 'Rent'
  | 'Electricity'
  | 'Salaries'
  | 'Transportation'
  | 'Shop Supplies'
  | 'Miscellaneous';

export const EXPENSE_CATEGORIES: ExpenseCategory[] = [
  'Rent',
  'Electricity',
  'Salaries',
  'Transportation',
  'Shop Supplies',
  'Miscellaneous'
];

export type ThemeName = 'blue' | 'red' | 'green' | 'monochrome';
export type AppearanceMode = 'light' | 'dark';

export interface AppSettings {
  shopName: string;
  shopPhone: string;
  shopAddress: string;
  currencyDisplay: string;
  theme: ThemeName;
  appearance: AppearanceMode;
  backupDir: string;
  lastBackupAt: string | null;
}

export interface Customer {
  id: number;
  name: string;
  phone: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface CustomerSummary extends Customer {
  repairCount: number;
  totalBilled: number;
  totalPaid: number;
  outstandingBalance: number;
}

export interface SparePart {
  id: number;
  name: string;
  category: string;
  compatibleModel: string | null;
  quantityAvailable: number;
  minStockThreshold: number;
  lastPurchaseCost: number;
  avgUnitCost: number;
  createdAt: string;
  updatedAt: string;
}

export interface PartPurchase {
  id: number;
  partId: number;
  partName?: string;
  quantity: number;
  unitCost: number;
  totalCost: number;
  supplier: string | null;
  purchaseDate: string;
  notes: string | null;
  createdAt: string;
}

export interface PartConsumption {
  id: number;
  repairId: number;
  repairCode?: string;
  partId: number;
  partName?: string;
  quantityDelta: number;
  unitCost: number;
  totalCost: number;
  reason: string;
  createdAt: string;
}

export interface StockAdjustment {
  id: number;
  partId: number;
  partName?: string;
  quantityDelta: number;
  reason: string;
  createdAt: string;
}

export interface RepairPartItem {
  id?: number;
  partId: number;
  partName?: string;
  quantityRequired: number;
  quantityUsed: number;
  unitCostAtUse: number;
  totalCost: number;
  availableStock?: number;
}

export interface Repair {
  id: number;
  repairCode: string;
  customerId: number;
  customerName: string;
  customerPhone: string | null;
  mobileBrand: string;
  mobileModel: string;
  reportedIssue: string;
  diagnosisNotes: string | null;
  status: RepairStatus;
  repairCharges: number;
  partsCost: number;
  paidAmount: number;
  outstandingBalance: number;
  isCancelled: boolean;
  cancelledAt: string | null;
  cancelReason: string | null;
  deliveredAt: string | null;
  createdAt: string;
  updatedAt: string;
  parts?: RepairPartItem[];
}

export interface CustomerPayment {
  id: number;
  customerId: number;
  customerName?: string;
  repairId: number | null;
  repairCode?: string | null;
  amount: number;
  paymentType: 'payment' | 'refund_reversal';
  paymentDate: string;
  notes: string | null;
  createdAt: string;
}

export interface KhataCustomerDetail {
  customer: CustomerSummary;
  repairs: Repair[];
  payments: CustomerPayment[];
}

export interface Expense {
  id: number;
  description: string;
  category: ExpenseCategory;
  amount: number;
  expenseDate: string;
  notes: string | null;
  isDeleted: boolean;
  createdAt: string;
  updatedAt: string;
}

export interface DashboardData {
  revenueToday: number;
  revenueThisMonth: number;
  estimatedNetProfitThisMonth: number;
  activeRepairsCount: number;
  outstandingCustomerBalances: number;
  lowStockPartsCount: number;
  recentRepairs: Repair[];
  repairsAwaitingParts: Repair[];
  topOutstandingCustomers: CustomerSummary[];
  lowStockParts: SparePart[];
}

export interface FinancialReport {
  startDate: string;
  endDate: string;
  dailyRevenue: number;
  weeklyRevenue: number;
  monthlyRevenue: number;
  yearlyRevenue: number;
  repairRevenueInRange: number;
  collectedPaymentsInRange: number;
  partsCostInRange: number;
  operatingExpensesInRange: number;
  estimatedNetProfitInRange: number;
  totalOutstandingBalances: number;
  deliveredRepairsCount: number;
}

export interface InvoiceRecord {
  id: number;
  invoiceNumber: string;
  repairId: number;
  customerName: string;
  customerPhone: string | null;
  totalAmount: number;
  paidAmount: number;
  balanceDue: number;
  generatedAt: string;
}

export interface BackupInfo {
  fileName: string;
  filePath: string;
  sizeBytes: number;
  createdAt: string;
}
