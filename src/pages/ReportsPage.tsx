import { useCallback, useEffect, useState } from 'react';
import { FileSpreadsheet } from 'lucide-react';
import type { FinancialReport } from '../shared/types';
import { Button, Card, Input, SourceBadge, StatCard } from '../components/ui';
import { formatPKR, todayIso } from '../utils/format';

export function ReportsPage({
  currencyPrefix,
  onNotifySuccess,
  onNotifyError
}: {
  currencyPrefix: string;
  onNotifySuccess: (msg: string) => void;
  onNotifyError: (msg: string) => void;
}) {
  const today = todayIso();
  const [startDate, setStartDate] = useState(`${today.slice(0, 7)}-01`);
  const [endDate, setEndDate] = useState(today);
  const [report, setReport] = useState<FinancialReport | null>(null);
  const [exporting, setExporting] = useState(false);

  const load = useCallback(async () => {
    try {
      setReport(await window.posApi.getFinancialReport({ startDate, endDate }));
    } catch (err) {
      onNotifyError(err instanceof Error ? err.message : 'Failed to load financial report.');
    }
  }, [startDate, endDate, onNotifyError]);

  useEffect(() => {
    void load();
  }, [load]);

  const applyPreset = (preset: 'today' | 'week' | 'month' | 'year') => {
    const t = todayIso();
    if (preset === 'today') {
      setStartDate(t);
      setEndDate(t);
    } else if (preset === 'week') {
      const d = new Date(`${t}T00:00:00`);
      d.setDate(d.getDate() - 6);
      setStartDate(d.toISOString().slice(0, 10));
      setEndDate(t);
    } else if (preset === 'month') {
      setStartDate(`${t.slice(0, 7)}-01`);
      setEndDate(t);
    } else {
      setStartDate(`${t.slice(0, 4)}-01-01`);
      setEndDate(t);
    }
  };

  const handleExportExcel = async () => {
    setExporting(true);
    try {
      const outPath = await window.posApi.exportAllExcel();
      if (outPath) {
        onNotifySuccess('Complete 13-sheet Excel workbook exported.');
      }
    } catch (err) {
      onNotifyError(err instanceof Error ? err.message : 'Excel export failed.');
    } finally {
      setExporting(false);
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div className="flex flex-wrap items-end gap-2.5">
          <div className="flex gap-1.5">
            <Button size="sm" variant="secondary" onClick={() => applyPreset('today')}>
              Today
            </Button>
            <Button size="sm" variant="secondary" onClick={() => applyPreset('week')}>
              This Week
            </Button>
            <Button size="sm" variant="secondary" onClick={() => applyPreset('month')}>
              This Month
            </Button>
            <Button size="sm" variant="secondary" onClick={() => applyPreset('year')}>
              This Year
            </Button>
          </div>
          <div className="w-36">
            <Input
              label="From"
              type="date"
              value={startDate}
              onChange={(e) => setStartDate(e.target.value)}
            />
          </div>
          <div className="w-36">
            <Input
              label="To"
              type="date"
              value={endDate}
              onChange={(e) => setEndDate(e.target.value)}
            />
          </div>
        </div>

        <Button onClick={handleExportExcel} disabled={exporting}>
          <FileSpreadsheet className="h-4 w-4" />
          {exporting ? 'Exporting...' : 'Export All Business Data'}
        </Button>
      </div>

      {report && (
        <>
          {/* Financial Snapshots */}
          <div className="grid grid-cols-2 gap-4 lg:grid-cols-4">
            <StatCard label="Daily Revenue" value={formatPKR(report.dailyRevenue, currencyPrefix)} />
            <StatCard label="Weekly Revenue (7d)" value={formatPKR(report.weeklyRevenue, currencyPrefix)} />
            <StatCard label="Monthly Revenue" value={formatPKR(report.monthlyRevenue, currencyPrefix)} />
            <StatCard label="Yearly Revenue" value={formatPKR(report.yearlyRevenue, currencyPrefix)} />
          </div>

          {/* Selected Date Range Financial Breakdown */}
          <Card className="p-5">
            <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
              <div>
                <h2 className="text-sm font-semibold">
                  Profit & Cash Summary ({report.startDate} to {report.endDate})
                </h2>
                <p className="text-xs" style={{ color: 'var(--text-muted)' }}>
                  Earned revenue and parts COGS are matched on Delivered repairs; collections reflect actual cash received.
                </p>
              </div>
              <div className="text-xs" style={{ color: 'var(--text-secondary)' }}>
                Delivered: <strong>{report.deliveredRepairsCount}</strong> • Pending:{' '}
                <strong>{report.pendingRepairsCount}</strong> • Avg Charge:{' '}
                <strong className="tabular-nums">{formatPKR(report.avgRepairCharge, currencyPrefix)}</strong>
              </div>
            </div>

            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
              <div style={{ borderColor: 'var(--border-color)' }} className="rounded-md border p-3.5">
                <div className="text-xs" style={{ color: 'var(--text-muted)' }}>Earned Repair Revenue</div>
                <div className="mt-1 text-lg font-semibold tabular-nums">
                  {formatPKR(report.repairRevenueInRange, currencyPrefix)}
                </div>
              </div>
              <div style={{ borderColor: 'var(--border-color)' }} className="rounded-md border p-3.5">
                <div className="text-xs" style={{ color: 'var(--text-muted)' }}>Collected Payments (Cash In)</div>
                <div className="mt-1 text-lg font-semibold tabular-nums" style={{ color: 'var(--accent-text)' }}>
                  {formatPKR(report.collectedPaymentsInRange, currencyPrefix)}
                </div>
              </div>
              <div style={{ borderColor: 'var(--border-color)' }} className="rounded-md border p-3.5">
                <div className="text-xs" style={{ color: 'var(--text-muted)' }}>Outstanding Khata (All-Time)</div>
                <div className="mt-1 text-lg font-semibold tabular-nums" style={{ color: 'var(--warning)' }}>
                  {formatPKR(report.totalOutstandingBalances, currencyPrefix)}
                </div>
              </div>
              <div style={{ borderColor: 'var(--border-color)' }} className="rounded-md border p-3.5">
                <div className="text-xs" style={{ color: 'var(--text-muted)' }}>Parts Consumed Cost (COGS)</div>
                <div className="mt-1 text-lg font-semibold tabular-nums">
                  {formatPKR(report.partsCostInRange, currencyPrefix)}
                </div>
              </div>
              <div style={{ borderColor: 'var(--border-color)' }} className="rounded-md border p-3.5">
                <div className="text-xs" style={{ color: 'var(--text-muted)' }}>Operating Expenses</div>
                <div className="mt-1 text-lg font-semibold tabular-nums">
                  {formatPKR(report.operatingExpensesInRange, currencyPrefix)}
                </div>
              </div>
              <div
                style={{
                  borderColor: report.estimatedNetProfitInRange >= 0 ? 'var(--success)' : 'var(--danger)',
                  backgroundColor:
                    report.estimatedNetProfitInRange >= 0 ? 'var(--success-soft)' : 'var(--danger-soft)'
                }}
                className="rounded-md border p-3.5"
              >
                <div className="text-xs font-medium" style={{ color: 'var(--text-secondary)' }}>
                  Estimated Net Profit
                </div>
                <div
                  className="mt-1 text-lg font-bold tabular-nums"
                  style={{
                    color: report.estimatedNetProfitInRange >= 0 ? 'var(--success)' : 'var(--danger)'
                  }}
                >
                  {formatPKR(report.estimatedNetProfitInRange, currencyPrefix)}
                </div>
              </div>
            </div>
          </Card>

          {/* Repair & Inventory Reports */}
          <div className="grid grid-cols-1 gap-5 lg:grid-cols-2">
            <Card className="overflow-hidden">
              <div style={{ borderColor: 'var(--border-color)' }} className="border-b px-4 py-3 text-sm font-semibold">
                Repairs by Status (Active & Completed)
              </div>
              <table className="w-full border-collapse text-left text-[13px]">
                <thead>
                  <tr
                    style={{ backgroundColor: 'var(--bg-surface-muted)', borderColor: 'var(--border-color)', color: 'var(--text-secondary)' }}
                    className="border-b text-xs font-semibold"
                  >
                    <th className="px-4 py-2">Status</th>
                    <th className="px-4 py-2 text-right">Count</th>
                    <th className="px-4 py-2 text-right">Total Charges</th>
                  </tr>
                </thead>
                <tbody className="divide-y" style={{ borderColor: 'var(--border-color)' }}>
                  {report.repairsByStatus.map((row) => (
                    <tr key={row.status} style={{ borderColor: 'var(--border-color)' }}>
                      <td className="px-4 py-2 font-medium">{row.status}</td>
                      <td className="px-4 py-2 text-right tabular-nums">{row.count}</td>
                      <td className="px-4 py-2 text-right tabular-nums">
                        {formatPKR(row.totalCharges, currencyPrefix)}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </Card>

            <Card className="p-5 space-y-4">
              <div className="text-sm font-semibold">Inventory Valuation by Source</div>
              <div className="grid grid-cols-2 gap-3">
                <div style={{ borderColor: 'var(--border-color)' }} className="rounded border p-3 space-y-1">
                  <SourceBadge source="purchased" />
                  <div className="pt-1 text-lg font-semibold tabular-nums">
                    {formatPKR(report.inventoryValuation.purchasedValue, currencyPrefix)}
                  </div>
                  <div className="text-xs" style={{ color: 'var(--text-muted)' }}>
                    {report.inventoryValuation.purchasedUnits} units in stock
                  </div>
                </div>
                <div style={{ borderColor: 'var(--border-color)' }} className="rounded border p-3 space-y-1">
                  <SourceBadge source="recovered" />
                  <div className="pt-1 text-lg font-semibold tabular-nums">
                    {formatPKR(report.inventoryValuation.recoveredValue, currencyPrefix)}
                  </div>
                  <div className="text-xs" style={{ color: 'var(--text-muted)' }}>
                    {report.inventoryValuation.recoveredUnits} usable units
                  </div>
                </div>
              </div>
              <div className="flex items-center justify-between border-t pt-3 text-xs" style={{ borderColor: 'var(--border-color)' }}>
                <span style={{ color: 'var(--text-secondary)' }}>Low-Stock Spare Parts</span>
                <strong style={{ color: report.inventoryValuation.lowStockCount > 0 ? 'var(--danger)' : 'var(--success)' }}>
                  {report.inventoryValuation.lowStockCount} items
                </strong>
              </div>
            </Card>
          </div>
        </>
      )}
    </div>
  );
}
