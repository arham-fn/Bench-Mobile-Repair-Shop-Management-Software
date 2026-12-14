import { useEffect, useState } from 'react';
import {
  Plus,
  Users,
  ShoppingBag,
  Smartphone,
  Banknote,
  Receipt,
  ArrowRight,
  Clock
} from 'lucide-react';
import { REPAIR_STATUSES, type DashboardData, type RepairStatus } from '../shared/types';
import {
  AnimatedNumber,
  Button,
  Card,
  Skeleton,
  SourceBadge,
  StatCard,
  StatusPill
} from '../components/ui';
import { formatPKR, formatDate } from '../utils/format';
import type { NavPage } from '../components/Layout/AppShell';

export function DashboardPage({
  currencyPrefix,
  onNavigate,
  onNewRepair,
  onFilterRepairsByStatus,
  onOpenInventoryDonors,
  onNotifyError
}: {
  currencyPrefix: string;
  onNavigate: (page: NavPage) => void;
  onNewRepair: () => void;
  onFilterRepairsByStatus: (status: RepairStatus) => void;
  onOpenInventoryDonors: () => void;
  onNotifyError: (msg: string) => void;
}) {
  const [data, setData] = useState<DashboardData | null>(null);
  const [loading, setLoading] = useState(true);
  const [trendMode, setTrendMode] = useState<'daily' | 'weekly' | 'monthly'>('daily');
  const [hoveredTrendIdx, setHoveredTrendIdx] = useState<number | null>(null);

  useEffect(() => {
    let active = true;
    window.posApi
      .getDashboard()
      .then((res) => {
        if (active) setData(res);
      })
      .catch((err) => onNotifyError(err instanceof Error ? err.message : 'Failed to load dashboard.'))
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [onNotifyError]);

  if (loading || !data) {
    return (
      <div className="space-y-5">
        <div className="grid grid-cols-1 gap-4 lg:grid-cols-3">
          <Skeleton className="h-28" />
          <Skeleton className="h-28" />
          <Skeleton className="h-28" />
        </div>
        <div className="grid grid-cols-3 gap-4">
          <Skeleton className="h-20" />
          <Skeleton className="h-20" />
          <Skeleton className="h-20" />
        </div>
        <Skeleton className="h-56" />
      </div>
    );
  }

  const trendPoints =
    trendMode === 'daily'
      ? data.trendDaily
      : trendMode === 'weekly'
        ? data.trendWeekly
        : data.trendMonthly;

  const maxTrendVal = Math.max(
    1,
    ...trendPoints.flatMap((p) => [p.revenueEarned, p.paymentsCollected])
  );

  return (
    <div className="space-y-5">
      {/* Compact Command Area */}
      <div
        style={{
          backgroundColor: 'var(--bg-surface)',
          borderColor: 'var(--border-color)'
        }}
        className="flex flex-wrap items-center justify-between gap-2 rounded-lg border px-4 py-2.5"
      >
        <span className="font-mono text-[11px] font-semibold uppercase tracking-wider" style={{ color: 'var(--text-muted)' }}>
          Quick Commands
        </span>
        <div className="flex flex-wrap items-center gap-2">
          <Button size="sm" onClick={onNewRepair}>
            <Plus className="h-3.5 w-3.5" />
            New Repair
          </Button>
          <Button size="sm" variant="secondary" onClick={() => onNavigate('customers')}>
            <Users className="h-3.5 w-3.5" />
            Add Customer
          </Button>
          <Button size="sm" variant="secondary" onClick={() => onNavigate('inventory')}>
            <ShoppingBag className="h-3.5 w-3.5" />
            Record Purchase
          </Button>
          <Button size="sm" variant="secondary" onClick={onOpenInventoryDonors}>
            <Smartphone className="h-3.5 w-3.5" />
            Recover Parts
          </Button>
          <Button size="sm" variant="secondary" onClick={() => onNavigate('khata')}>
            <Banknote className="h-3.5 w-3.5" />
            Record Payment
          </Button>
          <Button size="sm" variant="secondary" onClick={() => onNavigate('expenses')}>
            <Receipt className="h-3.5 w-3.5" />
            Add Expense
          </Button>
        </div>
      </div>

      {/* Primary Hierarchy: 3 Featured Financial Metrics + 3 Secondary Operational Metrics */}
      <div className="kl-stagger-1 grid grid-cols-1 gap-4 lg:grid-cols-3">
        <StatCard
          featured
          label="Collected Today"
          value={formatPKR(data.collectedToday, currencyPrefix)}
          subtext={`Earned today (Delivered): ${formatPKR(data.revenueToday, currencyPrefix)}`}
          tone="accent"
        />
        <StatCard
          featured
          label="Collected This Month"
          value={formatPKR(data.collectedThisMonth, currencyPrefix)}
          subtext={`Earned this month: ${formatPKR(data.revenueThisMonth, currencyPrefix)}`}
        />
        <StatCard
          featured
          label="Est. Net Profit (Month)"
          value={formatPKR(data.estimatedNetProfitThisMonth, currencyPrefix)}
          subtext="Delivered Revenue − Parts COGS − Expenses"
          tone={data.estimatedNetProfitThisMonth >= 0 ? 'success' : 'danger'}
        />
      </div>

      <div className="kl-stagger-2 grid grid-cols-1 gap-4 sm:grid-cols-3">
        <Card interactive onClick={() => onNavigate('repairs')} className="flex items-center justify-between px-4 py-3">
          <div>
            <div className="text-[11px] font-medium uppercase tracking-wider" style={{ color: 'var(--text-muted)' }}>
              Active Repairs
            </div>
            <div className="mt-0.5 text-lg font-semibold tabular-nums">
              <AnimatedNumber value={data.activeRepairsCount} formatter={(v) => String(Math.round(v))} />
            </div>
          </div>
          <span className="inline-flex items-center gap-1 text-xs font-medium" style={{ color: 'var(--accent-text)' }}>
            View <ArrowRight className="h-3.5 w-3.5" />
          </span>
        </Card>

        <Card interactive onClick={() => onNavigate('khata')} className="flex items-center justify-between px-4 py-3">
          <div>
            <div className="text-[11px] font-medium uppercase tracking-wider" style={{ color: 'var(--text-muted)' }}>
              Outstanding Khata
            </div>
            <div
              className="mt-0.5 text-lg font-semibold tabular-nums"
              style={{ color: data.outstandingCustomerBalances > 0 ? 'var(--warning)' : 'var(--success)' }}
            >
              {formatPKR(data.outstandingCustomerBalances, currencyPrefix)}
            </div>
          </div>
          <span className="inline-flex items-center gap-1 text-xs font-medium" style={{ color: 'var(--accent-text)' }}>
            Ledger <ArrowRight className="h-3.5 w-3.5" />
          </span>
        </Card>

        <Card interactive onClick={() => onNavigate('inventory')} className="flex items-center justify-between px-4 py-3">
          <div>
            <div className="text-[11px] font-medium uppercase tracking-wider" style={{ color: 'var(--text-muted)' }}>
              Low-Stock Parts
            </div>
            <div
              className="mt-0.5 text-lg font-semibold tabular-nums"
              style={{ color: data.lowStockPartsCount > 0 ? 'var(--danger)' : 'var(--success)' }}
            >
              <AnimatedNumber value={data.lowStockPartsCount} formatter={(v) => String(Math.round(v))} />
            </div>
          </div>
          <span className="inline-flex items-center gap-1 text-xs font-medium" style={{ color: 'var(--accent-text)' }}>
            Stock <ArrowRight className="h-3.5 w-3.5" />
          </span>
        </Card>
      </div>

      {/* Repair Pipeline Strip */}
      <Card className="kl-stagger-3 p-4">
        <div className="mb-3 flex items-center justify-between">
          <div className="text-xs font-semibold uppercase tracking-wider" style={{ color: 'var(--text-secondary)' }}>
            Workshop Repair Pipeline
          </div>
          <span className="text-[11px]" style={{ color: 'var(--text-muted)' }}>
            Click any stage to filter repairs
          </span>
        </div>
        <div className="grid grid-cols-2 gap-2 sm:grid-cols-3 lg:grid-cols-6">
          {REPAIR_STATUSES.map((status) => (
            <button
              key={status}
              type="button"
              onClick={() => onFilterRepairsByStatus(status)}
              style={{
                backgroundColor: 'var(--bg-surface-muted)',
                borderColor: 'var(--border-color)'
              }}
              className="kl-card-interactive flex flex-col items-start rounded-md border px-3 py-2.5 text-left hover:border-[var(--accent)]"
            >
              <span className="truncate text-[11px] font-medium" style={{ color: 'var(--text-secondary)' }}>
                {status}
              </span>
              <span className="mt-1 font-mono text-lg font-bold tabular-nums" style={{ color: 'var(--text-primary)' }}>
                {data.statusCounts[status] ?? 0}
              </span>
            </button>
          ))}
        </div>
      </Card>

      {/* Revenue vs Collections Chart + Operational Queues */}
      <div className="grid grid-cols-1 gap-5 lg:grid-cols-12">
        {/* Financial Trend Chart (7 cols) */}
        <Card className="p-4 lg:col-span-7">
          <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
            <div>
              <div className="text-sm font-semibold">Revenue Earned vs. Cash Collected</div>
              <div className="text-xs" style={{ color: 'var(--text-muted)' }}>
                Distinguishes delivered repair billing from actual payments received
              </div>
            </div>
            <div
              style={{ borderColor: 'var(--border-color)', backgroundColor: 'var(--bg-surface-muted)' }}
              className="flex rounded-md border p-0.5 text-xs"
            >
              {(['daily', 'weekly', 'monthly'] as const).map((m) => (
                <button
                  key={m}
                  type="button"
                  onClick={() => setTrendMode(m)}
                  style={{
                    backgroundColor: trendMode === m ? 'var(--accent)' : 'transparent',
                    color: trendMode === m ? 'var(--accent-contrast)' : 'var(--text-secondary)'
                  }}
                  className="rounded px-2.5 py-1 font-medium capitalize transition-colors"
                >
                  {m}
                </button>
              ))}
            </div>
          </div>

          <div className="relative flex h-44 items-end gap-2 pt-4">
            {trendPoints.map((pt, idx) => {
              const revH = Math.max(4, Math.round((pt.revenueEarned / maxTrendVal) * 124));
              const colH = Math.max(4, Math.round((pt.paymentsCollected / maxTrendVal) * 124));
              const isHovered = hoveredTrendIdx === idx;
              return (
                <div
                  key={pt.date + pt.label}
                  onMouseEnter={() => setHoveredTrendIdx(idx)}
                  onMouseLeave={() => setHoveredTrendIdx(null)}
                  style={{
                    backgroundColor: isHovered ? 'var(--bg-surface-muted)' : 'transparent'
                  }}
                  className="relative flex flex-1 flex-col items-center gap-1.5 rounded-md py-1 transition-colors"
                >
                  {isHovered && (
                    <div
                      style={{
                        backgroundColor: 'var(--bg-surface)',
                        borderColor: 'var(--border-strong)',
                        boxShadow: 'var(--shadow-md)'
                      }}
                      className="kl-modal-enter pointer-events-none absolute -top-2 z-20 w-44 -translate-y-full rounded-md border p-2.5 text-[11px]"
                    >
                      <div className="mb-1 font-mono font-semibold" style={{ color: 'var(--text-primary)' }}>
                        {pt.label}
                      </div>
                      <div className="flex justify-between gap-2">
                        <span style={{ color: 'var(--text-muted)' }}>Earned</span>
                        <span className="font-semibold tabular-nums" style={{ color: 'var(--accent-text)' }}>
                          {formatPKR(pt.revenueEarned, currencyPrefix)}
                        </span>
                      </div>
                      <div className="flex justify-between gap-2">
                        <span style={{ color: 'var(--text-muted)' }}>Collected</span>
                        <span className="font-semibold tabular-nums" style={{ color: 'var(--success)' }}>
                          {formatPKR(pt.paymentsCollected, currencyPrefix)}
                        </span>
                      </div>
                      <div className="mt-1 flex justify-between gap-2 border-t pt-1" style={{ borderColor: 'var(--border-color)' }}>
                        <span style={{ color: 'var(--text-muted)' }}>Net Profit</span>
                        <span
                          className="font-semibold tabular-nums"
                          style={{ color: pt.netProfit >= 0 ? 'var(--success)' : 'var(--danger)' }}
                        >
                          {formatPKR(pt.netProfit, currencyPrefix)}
                        </span>
                      </div>
                    </div>
                  )}

                  <div className="flex w-full items-end justify-center gap-1" style={{ height: '128px' }}>
                    <div
                      style={{
                        height: `${revH}px`,
                        backgroundColor: 'var(--accent)',
                        transition: 'height 240ms cubic-bezier(0.16, 1, 0.3, 1)'
                      }}
                      className="w-3.5 rounded-t-sm opacity-85"
                    />
                    <div
                      style={{
                        height: `${colH}px`,
                        backgroundColor: 'var(--success)',
                        transition: 'height 240ms cubic-bezier(0.16, 1, 0.3, 1)'
                      }}
                      className="w-3.5 rounded-t-sm"
                    />
                  </div>
                  <div className="truncate font-mono text-[10px]" style={{ color: 'var(--text-muted)' }}>
                    {pt.label}
                  </div>
                </div>
              );
            })}
          </div>

          <div className="mt-3 flex items-center gap-5 border-t pt-2.5 text-xs" style={{ borderColor: 'var(--border-color)' }}>
            <div className="flex items-center gap-1.5">
              <span className="h-2.5 w-2.5 rounded-sm" style={{ backgroundColor: 'var(--accent)' }} />
              <span style={{ color: 'var(--text-secondary)' }}>Revenue Earned</span>
            </div>
            <div className="flex items-center gap-1.5">
              <span className="h-2.5 w-2.5 rounded-sm" style={{ backgroundColor: 'var(--success)' }} />
              <span style={{ color: 'var(--text-secondary)' }}>Cash Collected</span>
            </div>
          </div>
        </Card>

        {/* Recent Inventory Movements (5 cols) */}
        <Card className="flex flex-col lg:col-span-5">
          <div
            style={{ borderColor: 'var(--border-color)' }}
            className="flex items-center justify-between border-b px-4 py-3"
          >
            <div className="text-sm font-semibold">Recent Stock Movements</div>
            <button
              type="button"
              onClick={() => onNavigate('inventory')}
              className="text-xs font-medium hover:underline"
              style={{ color: 'var(--accent-text)' }}
            >
              Stock Ledger
            </button>
          </div>
          {data.recentMovements.length === 0 ? (
            <div className="p-6 text-center text-xs" style={{ color: 'var(--text-muted)' }}>
              No stock movements recorded yet.
            </div>
          ) : (
            <div className="divide-y" style={{ borderColor: 'var(--border-color)' }}>
              {data.recentMovements.slice(0, 6).map((m) => (
                <div
                  key={m.id}
                  style={{ borderColor: 'var(--border-color)' }}
                  className="flex items-center justify-between gap-2 px-4 py-2 text-xs"
                >
                  <div className="min-w-0">
                    <div className="flex items-center gap-1.5">
                      <span className="truncate font-medium">{m.partName}</span>
                      {m.sourceType && <SourceBadge source={m.sourceType} />}
                    </div>
                    <div className="truncate text-[11px]" style={{ color: 'var(--text-muted)' }}>
                      {m.reference}
                    </div>
                  </div>
                  <span
                    className="shrink-0 font-mono font-semibold tabular-nums"
                    style={{ color: m.quantityDelta >= 0 ? 'var(--success)' : 'var(--danger)' }}
                  >
                    {m.quantityDelta > 0 ? `+${m.quantityDelta}` : m.quantityDelta}
                  </span>
                </div>
              ))}
            </div>
          )}
        </Card>
      </div>

      {/* Bottom Operational Lists */}
      <div className="grid grid-cols-1 gap-5 lg:grid-cols-2">
        <Card>
          <div
            style={{ borderColor: 'var(--border-color)' }}
            className="flex items-center justify-between border-b px-4 py-3"
          >
            <div className="text-sm font-semibold">Recent Repairs</div>
            <button
              type="button"
              onClick={() => onNavigate('repairs')}
              className="text-xs font-medium hover:underline"
              style={{ color: 'var(--accent-text)' }}
            >
              All Repairs
            </button>
          </div>
          {data.recentRepairs.length === 0 ? (
            <div className="p-6 text-center text-xs" style={{ color: 'var(--text-muted)' }}>
              No repairs recorded yet.
            </div>
          ) : (
            <div className="divide-y" style={{ borderColor: 'var(--border-color)' }}>
              {data.recentRepairs.map((r) => (
                <div
                  key={r.id}
                  style={{ borderColor: 'var(--border-color)' }}
                  className="flex items-center justify-between gap-3 px-4 py-2.5 text-sm"
                >
                  <div className="min-w-0">
                    <div className="truncate font-medium">
                      <span className="font-mono text-xs" style={{ color: 'var(--text-muted)' }}>
                        {r.repairCode}
                      </span>{' '}
                      {r.customerName} • {r.mobileBrand} {r.mobileModel}
                    </div>
                    <div className="truncate text-xs" style={{ color: 'var(--text-muted)' }}>
                      {r.reportedIssue}
                    </div>
                  </div>
                  <div className="flex shrink-0 items-center gap-2.5">
                    <StatusPill status={r.status} isCancelled={r.isCancelled} />
                    <span className="w-20 text-right font-medium tabular-nums">
                      {formatPKR(r.repairCharges, currencyPrefix)}
                    </span>
                  </div>
                </div>
              ))}
            </div>
          )}
        </Card>

        <div className="space-y-5">
          <Card>
            <div
              style={{ borderColor: 'var(--border-color)' }}
              className="flex items-center justify-between border-b px-4 py-3"
            >
              <div className="flex items-center gap-1.5 text-sm font-semibold">
                <Clock className="h-4 w-4" style={{ color: 'var(--accent)' }} />
                Upcoming Estimated Completions
              </div>
            </div>
            {data.upcomingDueRepairs.length === 0 ? (
              <div className="p-4 text-center text-xs" style={{ color: 'var(--text-muted)' }}>
                No active repairs with an estimated completion date.
              </div>
            ) : (
              <div className="divide-y" style={{ borderColor: 'var(--border-color)' }}>
                {data.upcomingDueRepairs.map((r) => (
                  <div
                    key={r.id}
                    style={{ borderColor: 'var(--border-color)' }}
                    className="flex items-center justify-between px-4 py-2 text-xs"
                  >
                    <div className="min-w-0">
                      <span className="font-mono font-semibold">{r.repairCode}</span> •{' '}
                      {r.customerName} ({r.mobileBrand} {r.mobileModel})
                    </div>
                    <span className="shrink-0 font-mono" style={{ color: 'var(--warning)' }}>
                      Due {formatDate(r.estimatedCompletionDate)}
                    </span>
                  </div>
                ))}
              </div>
            )}
          </Card>

          <Card>
            <div
              style={{ borderColor: 'var(--border-color)' }}
              className="flex items-center justify-between border-b px-4 py-3"
            >
              <div className="text-sm font-semibold">Significant Outstanding Balances</div>
              <button
                type="button"
                onClick={() => onNavigate('khata')}
                className="text-xs font-medium hover:underline"
                style={{ color: 'var(--accent-text)' }}
              >
                Open Khata
              </button>
            </div>
            {data.topOutstandingCustomers.length === 0 ? (
              <div className="p-4 text-center text-xs" style={{ color: 'var(--text-muted)' }}>
                All customer accounts are settled.
              </div>
            ) : (
              <div className="divide-y" style={{ borderColor: 'var(--border-color)' }}>
                {data.topOutstandingCustomers.map((c) => (
                  <div
                    key={c.id}
                    style={{ borderColor: 'var(--border-color)' }}
                    className="flex items-center justify-between px-4 py-2 text-sm"
                  >
                    <span className="truncate font-medium">{c.name}</span>
                    <span className="shrink-0 font-semibold tabular-nums" style={{ color: 'var(--danger)' }}>
                      {formatPKR(c.outstandingBalance, currencyPrefix)}
                    </span>
                  </div>
                ))}
              </div>
            )}
          </Card>
        </div>
      </div>
    </div>
  );
}
