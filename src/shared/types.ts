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
export type InventorySourceType = 'purchased' | 'recovered';
export type RecoveredCondition = 'Tested' | 'Untested' | 'Faulty';

export interface AppSettings {
  shopName: string;
  shopPhone: string;
  shopAddress: string;
  currencyDisplay: string;
  theme: ThemeName;
  appearance: AppearanceMode;
  reducedMotion: boolean;
  backupDir: string;
  lastBackupAt: string | null;
}

export interface Customer {
  id: number;
  name: string;
  phone: string | null;
  notes: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface CustomerSummary extends Customer {
  repairCount: number;
  totalBilled: number;
  totalPaid: number;
  outstandingBalance: number;
  lastActivityAt: string | null;
}

export interface CustomerDetail {
  customer: CustomerSummary;
  repairs: Repair[];
  payments: CustomerPayment[];
  invoices: InvoiceRecord[];
}

export interface SparePart {
  id: number;
  name: string;
  category: string;
  compatibleModel: string | null;
  quantityAvailable: number;
  purchasedQuantity: number;
  recoveredQuantity: number;
  minStockThreshold: number;
  lastPurchaseCost: number;
  avgUnitCost: number;
  purchasedAvgCost: number;
  recoveredAvgCost: number;
  createdAt: string;
  updatedAt: string;
}

export interface PartBatch {
  sourceType: InventorySourceType;
  batchId: number;
  label: string;
  quantityRemaining: number;
  unitCost: number;
  date: string;
  conditionStatus?: RecoveredCondition;
  donorCode?: string;
}

export interface PartPurchase {
  id: number;
  partId: number;
  partName?: string;
  quantity: number;
  quantityRemaining: number;
  unitCost: number;
  totalCost: number;
  supplier: string | null;
  purchaseReference: string | null;
  purchaseDate: string;
  notes: string | null;
  createdAt: string;
}

export interface DonorPhone {
  id: number;
  donorCode: string;
  mobileBrand: string;
  mobileModel: string;
  imeiOrSerial: string | null;
  acquisitionDate: string;
  acquisitionSource: string | null;
  acquisitionCost: number;
  allocatedCost: number;
  recoveredCount: number;
  notes: string | null;
  createdAt: string;
}

export interface RecoveredPart {
  id: number;
  donorPhoneId: number;
  donorCode?: string;
  donorDevice?: string;
  partId: number;
  partName?: string;
  quantityRecovered: number;
  quantityRemaining: number;
  conditionStatus: RecoveredCondition;
  assignedUnitCost: number;
  totalAllocatedCost: number;
  dateRecovered: string;
  notes: string | null;
  createdAt: string;
}

export interface PartConsumption {
  id: number;
  repairId: number;
  repairCode?: string;
  partId: number;
  partName?: string;
  sourceType: InventorySourceType;
  sourceBatchId: number | null;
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

export interface StockMovement {
  id: string;
  movementType: 'purchase' | 'recovery' | 'consumption' | 'adjustment';
  sourceType: InventorySourceType | null;
  partId: number;
  partName: string;
  quantityDelta: number;
  unitCost: number;
  reference: string;
  notes: string | null;
  createdAt: string;
}

export interface RepairPartItem {
  id?: number;
  partId: number;
  partName?: string;
  sourceType: InventorySourceType;
  sourceBatchId: number | null;
  quantityRequired: number;
  quantityUsed: number;
  unitCostAtUse: number;
  totalCost: number;
  availableStock?: number;
}

export interface RepairStatusHistoryEntry {
  id: number;
  repairId: number;
  fromStatus: string | null;
  toStatus: string;
  notes: string | null;
  changedAt: string;
}

export interface Repair {
  id: number;
  repairCode: string;
  customerId: number;
  customerName: string;
  customerPhone: string | null;
  mobileBrand: string;
  mobileModel: string;
  imei: string | null;
  reportedIssue: string;
  diagnosisNotes: string | null;
  status: RepairStatus;
  estimatedCharges: number;
  repairCharges: number;
  partsCost: number;
  paidAmount: number;
  outstandingBalance: number;
  estimatedCompletionDate: string | null;
  warrantyDays: number;
  isCancelled: boolean;
  cancelledAt: string | null;
  cancelReason: string | null;
  deliveredAt: string | null;
  createdAt: string;
  updatedAt: string;
  parts?: RepairPartItem[];
  statusHistory?: RepairStatusHistoryEntry[];
  payments?: CustomerPayment[];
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

export interface CashbookEntry {
  id: string;
  entryDate: string;
  direction: 'in' | 'out';
  source: 'repair_payment' | 'refund' | 'expense' | 'part_purchase' | 'donor_acquisition' | 'manual';
  description: string;
  category: string;
  amount: number;
  notes: string | null;
  manualId?: number;
  createdAt: string;
}

export interface CashbookSummary {
  totalIn: number;
  totalOut: number;
  netCashFlow: number;
  outstandingReceivable: number;
  entries: CashbookEntry[];
}

export interface TrendPoint {
  label: string;
  date: string;
  revenueEarned: number;
  paymentsCollected: number;
  netProfit: number;
}

export interface DashboardData {
  revenueToday: number;
  revenueThisMonth: number;
  collectedToday: number;
  collectedThisMonth: number;
  estimatedNetProfitThisMonth: number;
  activeRepairsCount: number;
  outstandingCustomerBalances: number;
  lowStockPartsCount: number;
  statusCounts: Record<RepairStatus, number>;
  trendDaily: TrendPoint[];
  trendWeekly: TrendPoint[];
  trendMonthly: TrendPoint[];
  recentRepairs: Repair[];
  upcomingDueRepairs: Repair[];
  repairsAwaitingParts: Repair[];
  topOutstandingCustomers: CustomerSummary[];
  lowStockParts: SparePart[];
  recentMovements: StockMovement[];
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
  pendingRepairsCount: number;
  avgRepairCharge: number;
  repairsByStatus: Array<{ status: RepairStatus; count: number; totalCharges: number }>;
  inventoryValuation: {
    purchasedUnits: number;
    purchasedValue: number;
    recoveredUnits: number;
    recoveredValue: number;
    lowStockCount: number;
  };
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

export interface GlobalSearchResult {
  repairs: Array<{ id: number; repairCode: string; title: string; subtitle: string }>;
  customers: Array<{ id: number; name: string; phone: string | null; outstandingBalance: number }>;
  parts: Array<{ id: number; name: string; category: string; quantityAvailable: number }>;
  donors: Array<{ id: number; donorCode: string; device: string; imeiOrSerial: string | null }>;
}
