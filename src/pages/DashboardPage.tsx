import { useEffect, useState } from 'react';
import { Plus, Wrench, Users, Package, Receipt } from 'lucide-react';
import type { DashboardData } from '../shared/types';
import { Card, EmptyState, StatCard, StatusPill, Button } from '../components/ui';
import { formatPKR, formatDate } from '../utils/format';
import type { NavPage } from '../components/Layout/AppShell';

export function DashboardPage({
  currencyPrefix,
  onNavigate,
  onNewRepair,
  onNotifyError
}: {
  currencyPrefix: string;
  onNavigate: (page: NavPage) => void;
  onNewRepair: () => void;
  onNotifyError: (msg: string) => void;
}) {
  const [data, setData] = useState<DashboardData | null>(null);
  const [loading, setLoading] = useState(true);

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
      <div className="text-sm" style={{ color: 'var(--text-muted)' }}>
        Loading dashboard...
      </div>
    );
  }

  return (
    <div className="space-y-6">
      {/* Quick Actions */}
      <div className="flex flex-wrap items-center gap-2">
        <Button onClick={onNewRepair}>
          <Plus className="h-4 w-4" />
          New Repair
        </Button>
        <Button variant="secondary" onClick={() => onNavigate('customers')}>
          <Users className="h-4 w-4" />
          Customers
        </Button>
        <Button variant="secondary" onClick={() => onNavigate('inventory')}>
          <Package className="h-4 w-4" />
          Record Part Purchase
        </Button>
        <Button variant="secondary" onClick={() => onNavigate('expenses')}>
          <Receipt className="h-4 w-4" />
          Add Expense
        </Button>
      </div>

      {/* 6 Core Metrics */}
      <div className="grid grid-cols-2 gap-4 lg:grid-cols-3">
        <StatCard
          label="Revenue Today (Delivered)"
          value={formatPKR(data.revenueToday, currencyPrefix)}
          tone="accent"
        />
        <StatCard
          label="Revenue This Month (Delivered)"
          value={formatPKR(data.revenueThisMonth, currencyPrefix)}
        />
        <StatCard
          label="Est. Net Profit This Month"
          value={formatPKR(data.estimatedNetProfitThisMonth, currencyPrefix)}
          tone={data.estimatedNetProfitThisMonth >= 0 ? 'success' : 'danger'}
          subtext="Revenue − Parts Cost − Expenses"
        />
        <StatCard
          label="Active Repairs"
          value={String(data.activeRepairsCount)}
          subtext="Not yet delivered"
        />
        <StatCard
          label="Outstanding Customer Balances"
          value={formatPKR(data.outstandingCustomerBalances, currencyPrefix)}
          tone={data.outstandingCustomerBalances > 0 ? 'warning' : 'default'}
          subtext="Khata receivable"
        />
        <StatCard
          label="Low-Stock Spare Parts"
          value={String(data.lowStockPartsCount)}
          tone={data.lowStockPartsCount > 0 ? 'danger' : 'default'}
          subtext="At or below threshold"
        />
      </div>

      {/* Two-Column Activity */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
        {/* Recent Repairs */}
        <Card>
          <div
            style={{ borderColor: 'var(--border-color)' }}
            className="flex items-center justify-between border-b px-4 py-3"
          >
            <div className="flex items-center gap-2 text-sm font-semibold">
              <Wrench className="h-4 w-4" style={{ color: 'var(--accent)' }} />
              Recent Repairs
            </div>
            <button
              type="button"
              onClick={() => onNavigate('repairs')}
              className="text-xs font-medium hover:underline"
              style={{ color: 'var(--accent-text)' }}
            >
              View all
            </button>
          </div>
          {data.recentRepairs.length === 0 ? (
            <EmptyState
              title="No repairs yet"
              description="Create your first mobile repair job to see activity here."
            />
          ) : (
            <div className="divide-y" style={{ borderColor: 'var(--border-color)' }}>
              {data.recentRepairs.map((r) => (
                <div
                  key={r.id}
                  style={{ borderColor: 'var(--border-color)' }}
                  className="flex items-center justify-between gap-3 px-4 py-2.5 text-sm"
                >
                  <div className="min-w-0">
                    <div className="truncate font-medium" style={{ color: 'var(--text-primary)' }}>
                      {r.customerName}{' '}
                      <span className="font-normal" style={{ color: 'var(--text-muted)' }}>
                        • {r.mobileBrand} {r.mobileModel}
                      </span>
                    </div>
                    <div className="truncate text-xs" style={{ color: 'var(--text-muted)' }}>
                      {r.repairCode} • {formatDate(r.createdAt)}
                    </div>
                  </div>
                  <div className="flex shrink-0 items-center gap-3">
                    <StatusPill status={r.status} isCancelled={r.isCancelled} />
                    <span className="w-24 text-right font-medium tabular-nums">
                      {formatPKR(r.repairCharges, currencyPrefix)}
                    </span>
                  </div>
                </div>
              ))}
            </div>
          )}
        </Card>

        {/* Right Column: Waiting for Parts & Important Outstanding Payments */}
        <div className="space-y-6">
          <Card>
            <div
              style={{ borderColor: 'var(--border-color)' }}
              className="flex items-center justify-between border-b px-4 py-3"
            >
              <div className="text-sm font-semibold">Repairs Waiting for Parts</div>
              <button
                type="button"
                onClick={() => onNavigate('repairs')}
                className="text-xs font-medium hover:underline"
                style={{ color: 'var(--accent-text)' }}
              >
                Manage
              </button>
            </div>
            {data.repairsAwaitingParts.length === 0 ? (
              <div className="px-4 py-6 text-center text-xs" style={{ color: 'var(--text-muted)' }}>
                No repairs currently waiting for spare parts.
              </div>
            ) : (
              <div className="divide-y" style={{ borderColor: 'var(--border-color)' }}>
                {data.repairsAwaitingParts.map((r) => (
                  <div
                    key={r.id}
                    style={{ borderColor: 'var(--border-color)' }}
                    className="flex items-center justify-between px-4 py-2.5 text-sm"
                  >
                    <div className="min-w-0">
                      <div className="truncate font-medium">
                        {r.mobileBrand} {r.mobileModel}
                      </div>
                      <div className="truncate text-xs" style={{ color: 'var(--text-muted)' }}>
                        {r.customerName} • {r.reportedIssue}
                      </div>
                    </div>
                    <span className="shrink-0 text-xs font-medium" style={{ color: 'var(--warning)' }}>
                      {r.repairCode}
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
              <div className="text-sm font-semibold">Important Outstanding Balances</div>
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
              <div className="px-4 py-6 text-center text-xs" style={{ color: 'var(--text-muted)' }}>
                All customer accounts are settled.
              </div>
            ) : (
              <div className="divide-y" style={{ borderColor: 'var(--border-color)' }}>
                {data.topOutstandingCustomers.map((c) => (
                  <div
                    key={c.id}
                    style={{ borderColor: 'var(--border-color)' }}
                    className="flex items-center justify-between px-4 py-2.5 text-sm"
                  >
                    <div className="min-w-0">
                      <div className="truncate font-medium">{c.name}</div>
                      <div className="text-xs" style={{ color: 'var(--text-muted)' }}>
                        {c.phone || 'No phone'}
                      </div>
                    </div>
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
