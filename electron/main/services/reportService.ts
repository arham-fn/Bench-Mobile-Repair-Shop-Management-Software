import type Database from 'better-sqlite3';
import {
  REPAIR_STATUSES,
  type DashboardData,
  type FinancialReport,
  type RepairStatus,
  type TrendPoint
} from '../../../src/shared/types';
import { listSpareParts, listStockMovements } from './inventoryService';
import { listKhataCustomers } from './khataService';
import { listRepairs } from './repairService';

function getRevenueAndPartsInRange(
  db: Database.Database,
  startDate: string,
  endDate: string
): { revenue: number; partsCost: number; count: number } {
  return db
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

function localTodayIso(): string {
  const d = new Date();
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

function addDays(iso: string, delta: number): string {
  const d = new Date(`${iso}T00:00:00`);
  d.setDate(d.getDate() + delta);
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

function buildDailyTrend(db: Database.Database, today: string): TrendPoint[] {
  const points: TrendPoint[] = [];
  for (let i = 6; i >= 0; i--) {
    const d = addDays(today, -i);
    const rev = getRevenueAndPartsInRange(db, d, d);
    const col = getCollectedPaymentsInRange(db, d, d);
    const exp = getExpensesInRange(db, d, d);
    points.push({
      label: d.slice(5),
      date: d,
      revenueEarned: rev.revenue,
      paymentsCollected: col,
      netProfit: rev.revenue - rev.partsCost - exp
    });
  }
  return points;
}

function buildWeeklyTrend(db: Database.Database, today: string): TrendPoint[] {
  const points: TrendPoint[] = [];
  for (let w = 3; w >= 0; w--) {
    const end = addDays(today, -w * 7);
    const start = addDays(end, -6);
    const rev = getRevenueAndPartsInRange(db, start, end);
    const col = getCollectedPaymentsInRange(db, start, end);
    const exp = getExpensesInRange(db, start, end);
    points.push({
      label: `${start.slice(5)}–${end.slice(5)}`,
      date: end,
      revenueEarned: rev.revenue,
      paymentsCollected: col,
      netProfit: rev.revenue - rev.partsCost - exp
    });
  }
  return points;
}

function buildMonthlyTrend(db: Database.Database, today: string): TrendPoint[] {
  const points: TrendPoint[] = [];
  const base = new Date(`${today}T00:00:00`);
  for (let m = 5; m >= 0; m--) {
    const dt = new Date(base.getFullYear(), base.getMonth() - m, 1);
    const y = dt.getFullYear();
    const mo = String(dt.getMonth() + 1).padStart(2, '0');
    const start = `${y}-${mo}-01`;
    const lastDay = new Date(y, dt.getMonth() + 1, 0).getDate();
    const end = `${y}-${mo}-${String(lastDay).padStart(2, '0')}`;
    const rev = getRevenueAndPartsInRange(db, start, end);
    const col = getCollectedPaymentsInRange(db, start, end);
    const exp = getExpensesInRange(db, start, end);
    points.push({
      label: dt.toLocaleString('en-US', { month: 'short' }),
      date: start,
      revenueEarned: rev.revenue,
      paymentsCollected: col,
      netProfit: rev.revenue - rev.partsCost - exp
    });
  }
  return points;
}

export function getDashboardData(db: Database.Database, todayIso?: string): DashboardData {
  const today = todayIso || localTodayIso();
  const monthStart = `${today.slice(0, 7)}-01`;

  const monthStats = getRevenueAndPartsInRange(db, monthStart, today);
  const monthExpenses = getExpensesInRange(db, monthStart, today);
  const todayStats = getRevenueAndPartsInRange(db, today, today);

  const collectedToday = getCollectedPaymentsInRange(db, today, today);
  const collectedThisMonth = getCollectedPaymentsInRange(db, monthStart, today);

  const allRepairs = listRepairs(db);
  const activeRepairs = allRepairs.filter((r) => r.status !== 'Delivered');
  const waitingForParts = allRepairs.filter((r) => r.status === 'Waiting for Parts');

  const statusCounts = Object.fromEntries(REPAIR_STATUSES.map((s) => [s, 0])) as Record<
    RepairStatus,
    number
  >;
  for (const r of allRepairs) {
    statusCounts[r.status] = (statusCounts[r.status] || 0) + 1;
  }

  const upcomingDueRepairs = activeRepairs
    .filter((r) => Boolean(r.estimatedCompletionDate))
    .sort((a, b) => (a.estimatedCompletionDate || '').localeCompare(b.estimatedCompletionDate || ''))
    .slice(0, 5);

  const allParts = listSpareParts(db);
  const lowStockParts = allParts.filter((p) => p.quantityAvailable <= p.minStockThreshold);
  const khataCustomers = listKhataCustomers(db).filter((c) => c.outstandingBalance > 0);
  const recentMovements = listStockMovements(db, 8);

  return {
    revenueToday: todayStats.revenue,
    revenueThisMonth: monthStats.revenue,
    collectedToday,
    collectedThisMonth,
    estimatedNetProfitThisMonth: monthStats.revenue - monthStats.partsCost - monthExpenses,
    activeRepairsCount: activeRepairs.length,
    outstandingCustomerBalances: getTotalOutstandingBalances(db),
    lowStockPartsCount: lowStockParts.length,
    statusCounts,
    trendDaily: buildDailyTrend(db, today),
    trendWeekly: buildWeeklyTrend(db, today),
    trendMonthly: buildMonthlyTrend(db, today),
    recentRepairs: allRepairs.slice(0, 6),
    upcomingDueRepairs,
    repairsAwaitingParts: waitingForParts.slice(0, 5),
    topOutstandingCustomers: khataCustomers.slice(0, 5),
    lowStockParts: lowStockParts.slice(0, 5),
    recentMovements
  };
}

export function getFinancialReport(
  db: Database.Database,
  range: { startDate: string; endDate: string; referenceToday?: string }
): FinancialReport {
  const today = range.referenceToday || localTodayIso();
  const weekStart = addDays(today, -6);
  const monthStart = `${today.slice(0, 7)}-01`;
  const yearStart = `${today.slice(0, 4)}-01-01`;

  const daily = getRevenueAndPartsInRange(db, today, today);
  const weekly = getRevenueAndPartsInRange(db, weekStart, today);
  const monthly = getRevenueAndPartsInRange(db, monthStart, today);
  const yearly = getRevenueAndPartsInRange(db, yearStart, today);

  const rangeStats = getRevenueAndPartsInRange(db, range.startDate, range.endDate);
  const collected = getCollectedPaymentsInRange(db, range.startDate, range.endDate);
  const expenses = getExpensesInRange(db, range.startDate, range.endDate);

  const pendingRow = db
    .prepare(
      `SELECT COUNT(*) AS cnt FROM repairs WHERE is_cancelled = 0 AND status != 'Delivered'`
    )
    .get() as { cnt: number };

  const statusRows = db
    .prepare(
      `SELECT status, COUNT(*) AS count, COALESCE(SUM(repair_charges), 0) AS totalCharges
       FROM repairs
       WHERE is_cancelled = 0
       GROUP BY status`
    )
    .all() as Array<{ status: RepairStatus; count: number; totalCharges: number }>;
  const statusMap = new Map(statusRows.map((r) => [r.status, r]));
  const repairsByStatus = REPAIR_STATUSES.map((s) => ({
    status: s,
    count: statusMap.get(s)?.count ?? 0,
    totalCharges: statusMap.get(s)?.totalCharges ?? 0
  }));

  const purVal = db
    .prepare(
      `SELECT COALESCE(SUM(quantity_remaining), 0) AS units,
              COALESCE(SUM(quantity_remaining * unit_cost), 0) AS val
       FROM part_purchases WHERE quantity_remaining > 0`
    )
    .get() as { units: number; val: number };

  const recVal = db
    .prepare(
      `SELECT COALESCE(SUM(quantity_remaining), 0) AS units,
              COALESCE(SUM(quantity_remaining * assigned_unit_cost), 0) AS val
       FROM recovered_parts WHERE quantity_remaining > 0 AND condition_status != 'Faulty'`
    )
    .get() as { units: number; val: number };

  const lowStockRow = db
    .prepare(
      `SELECT COUNT(*) AS cnt FROM spare_parts WHERE quantity_available <= min_stock_threshold`
    )
    .get() as { cnt: number };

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
    deliveredRepairsCount: rangeStats.count,
    pendingRepairsCount: pendingRow.cnt,
    avgRepairCharge: rangeStats.count > 0 ? rangeStats.revenue / rangeStats.count : 0,
    repairsByStatus,
    inventoryValuation: {
      purchasedUnits: purVal.units,
      purchasedValue: purVal.val,
      recoveredUnits: recVal.units,
      recoveredValue: recVal.val,
      lowStockCount: lowStockRow.cnt
    }
  };
}
