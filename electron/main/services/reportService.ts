import type Database from 'better-sqlite3';
import type { DashboardData, FinancialReport } from '../../../src/shared/types';
import { listSpareParts } from './inventoryService';
import { listKhataCustomers } from './khataService';
import { listRepairs } from './repairService';

function getRevenueAndPartsInRange(
  db: Database.Database,
  startDate: string,
  endDate: string
): { revenue: number; partsCost: number; count: number } {
  const row = db
    .prepare(
      `SELECT
        COALESCE(SUM(repair_charges), 0) AS revenue,
        COALESCE(SUM(parts_cost), 0) AS partsCost,
        COUNT(*) AS count
       FROM repairs
       WHERE is_cancelled = 0
         AND status = 'Delivered'
         AND date(delivered_at) >= date(?)
         AND date(delivered_at) <= date(?)`
    )
    .get(startDate, endDate) as { revenue: number; partsCost: number; count: number };
  return row;
}

function getExpensesInRange(db: Database.Database, startDate: string, endDate: string): number {
  const row = db
    .prepare(
      `SELECT COALESCE(SUM(amount), 0) AS total
       FROM expenses
       WHERE is_deleted = 0
         AND date(expense_date) >= date(?)
         AND date(expense_date) <= date(?)`
    )
    .get(startDate, endDate) as { total: number };
  return row.total;
}

function getCollectedPaymentsInRange(
  db: Database.Database,
  startDate: string,
  endDate: string
): number {
  const row = db
    .prepare(
      `SELECT COALESCE(SUM(
        CASE WHEN payment_type = 'payment' THEN amount ELSE -amount END
       ), 0) AS total
       FROM customer_payments
       WHERE date(payment_date) >= date(?)
         AND date(payment_date) <= date(?)`
    )
    .get(startDate, endDate) as { total: number };
  return row.total;
}

function getTotalOutstandingBalances(db: Database.Database): number {
  const row = db
    .prepare(
      `SELECT COALESCE(SUM(MAX(0, repair_charges - paid_amount)), 0) AS total
       FROM repairs
       WHERE is_cancelled = 0`
    )
    .get() as { total: number };
  return row.total;
}

export function getDashboardData(db: Database.Database, todayIso?: string): DashboardData {
  const today = todayIso || new Date().toISOString().slice(0, 10);
  const monthStart = `${today.slice(0, 7)}-01`;

  const todayStats = getRevenueAndPartsInRange(db, today, today);
  const monthStats = getRevenueAndPartsInRange(db, monthStart, today);
  const monthExpenses = getExpensesInRange(db, monthStart, today);

  const allRepairs = listRepairs(db);
  const activeRepairs = allRepairs.filter((r) => r.status !== 'Delivered');
  const waitingForParts = allRepairs.filter((r) => r.status === 'Waiting for Parts');

  const allParts = listSpareParts(db);
  const lowStockParts = allParts.filter((p) => p.quantityAvailable <= p.minStockThreshold);

  const khataCustomers = listKhataCustomers(db).filter((c) => c.outstandingBalance > 0);

  return {
    revenueToday: todayStats.revenue,
    revenueThisMonth: monthStats.revenue,
    estimatedNetProfitThisMonth: monthStats.revenue - monthStats.partsCost - monthExpenses,
    activeRepairsCount: activeRepairs.length,
    outstandingCustomerBalances: getTotalOutstandingBalances(db),
    lowStockPartsCount: lowStockParts.length,
    recentRepairs: allRepairs.slice(0, 6),
    repairsAwaitingParts: waitingForParts.slice(0, 5),
    topOutstandingCustomers: khataCustomers.slice(0, 5),
    lowStockParts: lowStockParts.slice(0, 5)
  };
}

export function getFinancialReport(
  db: Database.Database,
  range: { startDate: string; endDate: string; referenceToday?: string }
): FinancialReport {
  const today = range.referenceToday || new Date().toISOString().slice(0, 10);
  const refDate = new Date(`${today}T00:00:00`);

  const weekStartDate = new Date(refDate);
  weekStartDate.setDate(refDate.getDate() - 6);
  const weekStart = weekStartDate.toISOString().slice(0, 10);

  const monthStart = `${today.slice(0, 7)}-01`;
  const yearStart = `${today.slice(0, 4)}-01-01`;

  const daily = getRevenueAndPartsInRange(db, today, today);
  const weekly = getRevenueAndPartsInRange(db, weekStart, today);
  const monthly = getRevenueAndPartsInRange(db, monthStart, today);
  const yearly = getRevenueAndPartsInRange(db, yearStart, today);

  const rangeStats = getRevenueAndPartsInRange(db, range.startDate, range.endDate);
  const collected = getCollectedPaymentsInRange(db, range.startDate, range.endDate);
  const expenses = getExpensesInRange(db, range.startDate, range.endDate);

  return {
    startDate: range.startDate,
    endDate: range.endDate,
    dailyRevenue: daily.revenue,
    weeklyRevenue: weekly.revenue,
    monthlyRevenue: monthly.revenue,
    yearlyRevenue: yearly.revenue,
    repairRevenueInRange: rangeStats.revenue,
    collectedPaymentsInRange: collected,
    partsCostInRange: rangeStats.partsCost,
    operatingExpensesInRange: expenses,
    estimatedNetProfitInRange: rangeStats.revenue - rangeStats.partsCost - expenses,
    totalOutstandingBalances: getTotalOutstandingBalances(db),
    deliveredRepairsCount: rangeStats.count
  };
}
