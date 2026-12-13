import { useCallback, useEffect, useState } from 'react';
import { Eye, FileText, Pencil, Plus, Search } from 'lucide-react';
import { REPAIR_STATUSES, type Repair, type RepairStatus } from '../shared/types';
import { Button, Card, EmptyState, StatusPill } from '../components/ui';
import { RepairFormModal } from '../components/repairs/RepairFormModal';
import { RepairDetailModal } from '../components/repairs/RepairDetailModal';
import { formatPKR, formatDate } from '../utils/format';

export function RepairsPage({
  currencyPrefix,
  openNewModalSignal,
  onNotifySuccess,
  onNotifyError
}: {
  currencyPrefix: string;
  openNewModalSignal: number;
  onNotifySuccess: (msg: string) => void;
  onNotifyError: (msg: string) => void;
}) {
  const [repairs, setRepairs] = useState<Repair[]>([]);
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState('All');
  const [includeCancelled, setIncludeCancelled] = useState(false);

  const [formOpen, setFormOpen] = useState(false);
  const [editingRepair, setEditingRepair] = useState<Repair | null>(null);
  const [detailRepairId, setDetailRepairId] = useState<number | null>(null);

  const load = useCallback(async () => {
    try {
      const list = await window.posApi.listRepairs({
        search,
        status: statusFilter,
        includeCancelled
      });
      setRepairs(list);
    } catch (err) {
      onNotifyError(err instanceof Error ? err.message : 'Failed to load repairs.');
    }
  }, [search, statusFilter, includeCancelled, onNotifyError]);

  useEffect(() => {
    void load();
  }, [load]);

  useEffect(() => {
    if (openNewModalSignal > 0) {
      setEditingRepair(null);
      setFormOpen(true);
    }
  }, [openNewModalSignal]);

  const handleQuickStatus = async (repairId: number, status: RepairStatus) => {
    try {
      await window.posApi.updateRepairStatus(repairId, status);
      await load();
    } catch (err) {
      onNotifyError(err instanceof Error ? err.message : 'Failed to update status.');
    }
  };

  const handleEdit = async (id: number) => {
    try {
      const full = await window.posApi.getRepair(id);
      if (full) {
        setEditingRepair(full);
        setFormOpen(true);
      }
    } catch (err) {
      onNotifyError(err instanceof Error ? err.message : 'Failed to load repair.');
    }
  };

  const handlePdf = async (id: number) => {
    try {
      const res = await window.posApi.generateInvoicePdf(id);
      if (res) {
        onNotifySuccess(`Invoice ${res.record.invoiceNumber} saved.`);
      }
    } catch (err) {
      onNotifyError(err instanceof Error ? err.message : 'Failed to generate invoice.');
    }
  };

  return (
    <div className="space-y-4">
      {/* Toolbar */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-2.5">
          <div className="relative w-72">
            <Search
              className="pointer-events-none absolute left-3 top-2.5 h-4 w-4"
              style={{ color: 'var(--text-muted)' }}
            />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search customer, phone, brand, model..."
              style={{
                backgroundColor: 'var(--bg-surface)',
                color: 'var(--text-primary)',
                borderColor: 'var(--border-strong)'
              }}
              className="h-9 w-full rounded-md border pl-9 pr-3 text-sm outline-none"
            />
          </div>

          <select
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value)}
            style={{
              backgroundColor: 'var(--bg-surface)',
              color: 'var(--text-primary)',
              borderColor: 'var(--border-strong)'
            }}
            className="h-9 rounded-md border px-2.5 text-sm outline-none"
          >
            <option value="All">All Statuses</option>
            {REPAIR_STATUSES.map((s) => (
              <option key={s} value={s}>
                {s}
              </option>
            ))}
          </select>

          <label className="flex items-center gap-1.5 text-xs" style={{ color: 'var(--text-secondary)' }}>
            <input
              type="checkbox"
              checked={includeCancelled}
              onChange={(e) => setIncludeCancelled(e.target.checked)}
            />
            Show Cancelled
          </label>
        </div>

        <Button
          onClick={() => {
            setEditingRepair(null);
            setFormOpen(true);
          }}
        >
          <Plus className="h-4 w-4" />
          New Repair
        </Button>
      </div>

      {/* Table */}
      <Card className="overflow-hidden">
        {repairs.length === 0 ? (
          <EmptyState
            title="No repairs found"
            description="Create a new repair record or adjust your search filters."
            action={
              <Button
                onClick={() => {
                  setEditingRepair(null);
                  setFormOpen(true);
                }}
              >
                <Plus className="h-4 w-4" />
                New Repair
              </Button>
            }
          />
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full border-collapse text-left text-[13px]">
              <thead>
                <tr
                  style={{
                    backgroundColor: 'var(--bg-surface-muted)',
                    borderColor: 'var(--border-color)',
                    color: 'var(--text-secondary)'
                  }}
                  className="border-b text-xs font-semibold"
                >
                  <th className="px-3.5 py-2.5">Code</th>
                  <th className="px-3.5 py-2.5">Customer</th>
                  <th className="px-3.5 py-2.5">Device</th>
                  <th className="px-3.5 py-2.5">Issue</th>
                  <th className="px-3.5 py-2.5">Status</th>
                  <th className="px-3.5 py-2.5 text-right">Charges</th>
                  <th className="px-3.5 py-2.5 text-right">Balance</th>
                  <th className="px-3.5 py-2.5 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y" style={{ borderColor: 'var(--border-color)' }}>
                {repairs.map((r) => (
                  <tr
                    key={r.id}
                    style={{ borderColor: 'var(--border-color)' }}
                    className="hover:bg-black/[0.02]"
                  >
                    <td className="px-3.5 py-2.5 font-medium whitespace-nowrap">
                      <div>{r.repairCode}</div>
                      <div className="text-[11px]" style={{ color: 'var(--text-muted)' }}>
                        {formatDate(r.createdAt)}
                      </div>
                    </td>
                    <td className="px-3.5 py-2.5">
                      <div className="font-medium">{r.customerName}</div>
                      <div className="text-xs" style={{ color: 'var(--text-muted)' }}>
                        {r.customerPhone || '—'}
                      </div>
                    </td>
                    <td className="px-3.5 py-2.5 whitespace-nowrap">
                      {r.mobileBrand} {r.mobileModel}
                    </td>
                    <td className="max-w-[200px] truncate px-3.5 py-2.5" title={r.reportedIssue}>
                      {r.reportedIssue}
                    </td>
                    <td className="px-3.5 py-2.5">
                      {r.isCancelled ? (
                        <StatusPill status={r.status} isCancelled />
                      ) : (
                        <select
                          value={r.status}
                          onChange={(e) => handleQuickStatus(r.id, e.target.value as RepairStatus)}
                          style={{
                            backgroundColor: 'var(--bg-surface)',
                            color: 'var(--text-primary)',
                            borderColor: 'var(--border-strong)'
                          }}
                          className="h-7 rounded border px-1.5 text-xs outline-none"
                        >
                          {REPAIR_STATUSES.map((s) => (
                            <option key={s} value={s}>
                              {s}
                            </option>
                          ))}
                        </select>
                      )}
                    </td>
                    <td className="px-3.5 py-2.5 text-right font-medium tabular-nums whitespace-nowrap">
                      {formatPKR(r.repairCharges, currencyPrefix)}
                    </td>
                    <td
                      className="px-3.5 py-2.5 text-right font-medium tabular-nums whitespace-nowrap"
                      style={{ color: r.outstandingBalance > 0 ? 'var(--danger)' : 'var(--success)' }}
                    >
                      {formatPKR(r.outstandingBalance, currencyPrefix)}
                    </td>
                    <td className="px-3.5 py-2.5 text-right whitespace-nowrap">
                      <div className="inline-flex items-center gap-1">
                        <Button
                          size="sm"
                          variant="ghost"
                          onClick={() => setDetailRepairId(r.id)}
                          title="View Details & Payment"
                        >
                          <Eye className="h-3.5 w-3.5" />
                        </Button>
                        {!r.isCancelled && (
                          <Button
                            size="sm"
                            variant="ghost"
                            onClick={() => handleEdit(r.id)}
                            title="Edit Repair"
                          >
                            <Pencil className="h-3.5 w-3.5" />
                          </Button>
                        )}
                        <Button
                          size="sm"
                          variant="ghost"
                          onClick={() => handlePdf(r.id)}
                          title="Download PDF Invoice"
                        >
                          <FileText className="h-3.5 w-3.5" />
                        </Button>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </Card>

      <RepairFormModal
        open={formOpen}
        repair={editingRepair}
        currencyPrefix={currencyPrefix}
        onClose={() => setFormOpen(false)}
        onSaved={() => {
          onNotifySuccess(editingRepair ? 'Repair updated.' : 'Repair created.');
          void load();
        }}
        onNotifyError={onNotifyError}
      />

      <RepairDetailModal
        repairId={detailRepairId}
        currencyPrefix={currencyPrefix}
        onClose={() => setDetailRepairId(null)}
        onChanged={() => void load()}
        onNotifySuccess={onNotifySuccess}
        onNotifyError={onNotifyError}
      />
    </div>
  );
}
