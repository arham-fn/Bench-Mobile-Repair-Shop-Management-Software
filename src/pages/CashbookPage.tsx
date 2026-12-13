import React, { useCallback, useEffect, useState } from 'react';
import { ArrowDownLeft, ArrowUpRight, Plus, Trash2 } from 'lucide-react';
import type { CashbookSummary } from '../shared/types';
import { Button, Card, ConfirmDialog, EmptyState, Input, Modal, Select, StatCard } from '../components/ui';
import { formatPKR, todayIso } from '../utils/format';

export function CashbookPage({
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
  const [direction, setDirection] = useState<'all' | 'in' | 'out'>('all');
  const [summary, setSummary] = useState<CashbookSummary | null>(null);

  const [modalOpen, setModalOpen] = useState(false);
  const [entryDate, setEntryDate] = useState(today);
  const [entryDir, setEntryDir] = useState<'in' | 'out'>('in');
  const [entryDesc, setEntryDesc] = useState('');
  const [entryCat, setEntryCat] = useState('Owner Cash');
  const [entryAmt, setEntryAmt] = useState('');
  const [entryNotes, setEntryNotes] = useState('');
  const [deleteId, setDeleteId] = useState<number | null>(null);

  const load = useCallback(async () => {
    try {
      setSummary(
        await window.posApi.getCashbookSummary({
          startDate,
          endDate,
          direction
        })
      );
    } catch (err) {
      onNotifyError(err instanceof Error ? err.message : 'Failed to load cashbook.');
    }
  }, [startDate, endDate, direction, onNotifyError]);

  useEffect(() => {
    void load();
  }, [load]);

  const handleSaveManual = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      await window.posApi.createManualCashbookEntry({
        entryDate,
        direction: entryDir,
        description: entryDesc,
        category: entryCat,
        amount: Number(entryAmt),
        notes: entryNotes || null
      });
      onNotifySuccess('Cashbook entry recorded.');
      setModalOpen(false);
      setEntryDesc('');
      setEntryAmt('');
      setEntryNotes('');
      await load();
    } catch (err) {
      onNotifyError(err instanceof Error ? err.message : 'Failed to save entry.');
    }
  };

  const handleDeleteManual = async () => {
    if (deleteId === null) return;
    try {
      await window.posApi.deleteManualCashbookEntry(deleteId);
      onNotifySuccess('Manual entry removed.');
      setDeleteId(null);
      await load();
    } catch (err) {
      onNotifyError(err instanceof Error ? err.message : 'Failed to delete entry.');
    }
  };

  return (
    <div className="space-y-5">
      {summary && (
        <div className="grid grid-cols-2 gap-4 lg:grid-cols-4">
          <StatCard
            label="Cash In (Collections)"
            value={formatPKR(summary.totalIn, currencyPrefix)}
            tone="success"
          />
          <StatCard
            label="Cash Out (Expenses & Purchases)"
            value={formatPKR(summary.totalOut, currencyPrefix)}
            tone="danger"
          />
          <StatCard
            label="Net Cash Flow"
            value={formatPKR(summary.netCashFlow, currencyPrefix)}
            tone={summary.netCashFlow >= 0 ? 'accent' : 'danger'}
          />
          <StatCard
            label="Money Still Owed (Khata)"
            value={formatPKR(summary.outstandingReceivable, currencyPrefix)}
            tone="warning"
            subtext="Not yet collected as cash"
          />
        </div>
      )}

      <div className="flex flex-wrap items-end justify-between gap-3">
        <div className="flex flex-wrap items-end gap-2.5">
          <div className="w-36">
            <Input label="From" type="date" value={startDate} onChange={(e) => setStartDate(e.target.value)} />
          </div>
          <div className="w-36">
            <Input label="To" type="date" value={endDate} onChange={(e) => setEndDate(e.target.value)} />
          </div>
          <div className="w-36">
            <Select
              label="Flow"
              value={direction}
              onChange={(e) => setDirection(e.target.value as 'all' | 'in' | 'out')}
            >
              <option value="all">All Entries</option>
              <option value="in">Cash In Only</option>
              <option value="out">Cash Out Only</option>
            </Select>
          </div>
        </div>

        <Button onClick={() => setModalOpen(true)}>
          <Plus className="h-4 w-4" />
          Record Cash Entry
        </Button>
      </div>

      <Card className="overflow-hidden">
        {!summary || summary.entries.length === 0 ? (
          <EmptyState
            title="No cashbook transactions in this period"
            description="Customer payments, refunds, operating expenses, part purchases, and manual cash entries appear here."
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
                  <th className="px-4 py-2.5">Date</th>
                  <th className="px-4 py-2.5">Flow</th>
                  <th className="px-4 py-2.5">Category</th>
                  <th className="px-4 py-2.5">Description</th>
                  <th className="px-4 py-2.5 text-right">Amount</th>
                  <th className="px-4 py-2.5 text-right">Action</th>
                </tr>
              </thead>
              <tbody className="divide-y" style={{ borderColor: 'var(--border-color)' }}>
                {summary.entries.map((e) => (
                  <tr key={e.id} style={{ borderColor: 'var(--border-color)' }}>
                    <td className="px-4 py-2.5 whitespace-nowrap">{e.entryDate}</td>
                    <td className="px-4 py-2.5 whitespace-nowrap">
                      {e.direction === 'in' ? (
                        <span className="inline-flex items-center gap-1 text-xs font-medium" style={{ color: 'var(--success)' }}>
                          <ArrowDownLeft className="h-3.5 w-3.5" /> Cash In
                        </span>
                      ) : (
                        <span className="inline-flex items-center gap-1 text-xs font-medium" style={{ color: 'var(--danger)' }}>
                          <ArrowUpRight className="h-3.5 w-3.5" /> Cash Out
                        </span>
                      )}
                    </td>
                    <td className="px-4 py-2.5 text-xs">{e.category}</td>
                    <td className="px-4 py-2.5">
                      <div className="font-medium">{e.description}</div>
                      {e.notes && (
                        <div className="text-xs" style={{ color: 'var(--text-muted)' }}>
                          {e.notes}
                        </div>
                      )}
                    </td>
                    <td
                      className="px-4 py-2.5 text-right font-semibold tabular-nums whitespace-nowrap"
                      style={{ color: e.direction === 'in' ? 'var(--success)' : 'var(--danger)' }}
                    >
                      {e.direction === 'in' ? '+' : '-'}
                      {formatPKR(e.amount, currencyPrefix)}
                    </td>
                    <td className="px-4 py-2.5 text-right">
                      {e.manualId ? (
                        <Button size="sm" variant="ghost" onClick={() => setDeleteId(e.manualId!)}>
                          <Trash2 className="h-3.5 w-3.5" style={{ color: 'var(--danger)' }} />
                        </Button>
                      ) : (
                        <span className="text-[11px]" style={{ color: 'var(--text-muted)' }}>
                          Auto
                        </span>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </Card>

      <Modal
        open={modalOpen}
        title="Record Manual Cashbook Entry"
        onClose={() => setModalOpen(false)}
        widthClass="max-w-md"
      >
        <form onSubmit={handleSaveManual} className="space-y-3.5">
          <div className="grid grid-cols-2 gap-3">
            <Select
              label="Direction *"
              value={entryDir}
              onChange={(e) => setEntryDir(e.target.value as 'in' | 'out')}
            >
              <option value="in">Cash In (+)</option>
              <option value="out">Cash Out (-)</option>
            </Select>
            <Input
              label="Date *"
              type="date"
              value={entryDate}
              onChange={(e) => setEntryDate(e.target.value)}
              required
            />
          </div>
          <Input
            label="Description *"
            value={entryDesc}
            onChange={(e) => setEntryDesc(e.target.value)}
            placeholder="e.g. Owner cash deposit / withdrawal"
            required
          />
          <div className="grid grid-cols-2 gap-3">
            <Input
              label="Category *"
              value={entryCat}
              onChange={(e) => setEntryCat(e.target.value)}
              required
            />
            <Input
              label="Amount (PKR) *"
              type="number"
              min={1}
              value={entryAmt}
              onChange={(e) => setEntryAmt(e.target.value)}
              required
            />
          </div>
          <Input label="Notes (Optional)" value={entryNotes} onChange={(e) => setEntryNotes(e.target.value)} />
          <div className="flex justify-end gap-2 pt-2">
            <Button type="button" variant="secondary" onClick={() => setModalOpen(false)}>
              Cancel
            </Button>
            <Button type="submit">Save Entry</Button>
          </div>
        </form>
      </Modal>

      <ConfirmDialog
        open={deleteId !== null}
        title="Delete Cashbook Entry"
        message="Remove this manual cashbook entry?"
        confirmLabel="Delete"
        danger
        onConfirm={handleDeleteManual}
        onCancel={() => setDeleteId(null)}
      />
    </div>
  );
}
