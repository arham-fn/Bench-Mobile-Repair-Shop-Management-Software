import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { Banknote, ArrowLeft, Search, User } from 'lucide-react';
import type { CustomerSummary, KhataCustomerDetail } from '../shared/types';
import { Button, Card, EmptyState, Input, Modal, Select, StatusPill } from '../components/ui';
import { formatPKR, formatDate, todayIso } from '../utils/format';

type KhataFilter = 'all_outstanding' | 'recently_paid' | 'partially_paid' | 'fully_settled';

export function KhataPage({
  currencyPrefix,
  initialCustomerId,
  onClearInitialCustomer,
  onOpenCustomerProfile,
  onNotifySuccess,
  onNotifyError
}: {
  currencyPrefix: string;
  initialCustomerId: number | null;
  onClearInitialCustomer: () => void;
  onOpenCustomerProfile: (customerId: number) => void;
  onNotifySuccess: (msg: string) => void;
  onNotifyError: (msg: string) => void;
}) {
  const [customers, setCustomers] = useState<CustomerSummary[]>([]);
  const [search, setSearch] = useState('');
  const [filter, setFilter] = useState<KhataFilter>('all_outstanding');
  const [selectedDetail, setSelectedDetail] = useState<KhataCustomerDetail | null>(null);

  const [payModalOpen, setPayModalOpen] = useState(false);
  const [payRepairId, setPayRepairId] = useState<string>('');
  const [payAmount, setPayAmount] = useState('');
  const [payDate, setPayDate] = useState(todayIso());
  const [payNotes, setPayNotes] = useState('');

  const loadList = useCallback(async () => {
    try {
      setCustomers(await window.posApi.listKhataCustomers(search));
    } catch (err) {
      onNotifyError(err instanceof Error ? err.message : 'Failed to load Khata list.');
    }
  }, [search, onNotifyError]);

  const loadDetail = useCallback(
    async (customerId: number) => {
      try {
        setSelectedDetail(await window.posApi.getKhataDetail(customerId));
      } catch (err) {
        onNotifyError(err instanceof Error ? err.message : 'Failed to load customer Khata.');
      }
    },
    [onNotifyError]
  );

  useEffect(() => {
    void loadList();
  }, [loadList]);

  useEffect(() => {
    if (initialCustomerId !== null) {
      void loadDetail(initialCustomerId);
      onClearInitialCustomer();
    }
  }, [initialCustomerId, loadDetail, onClearInitialCustomer]);

  const filteredCustomers = useMemo(() => {
    return customers.filter((c) => {
      if (filter === 'all_outstanding') return c.outstandingBalance > 0;
      if (filter === 'partially_paid') return c.outstandingBalance > 0 && c.totalPaid > 0;
      if (filter === 'fully_settled') return c.repairCount > 0 && c.outstandingBalance === 0;
      if (filter === 'recently_paid') return c.totalPaid > 0;
      return true;
    });
  }, [customers, filter]);

  const openPayModal = (defaultRepairId: number | null = null) => {
    if (!selectedDetail) return;
    setPayRepairId(defaultRepairId !== null ? String(defaultRepairId) : '');
    const targetRepair = selectedDetail.repairs.find((r) => r.id === defaultRepairId);
    const defaultAmt = targetRepair
      ? targetRepair.outstandingBalance
      : selectedDetail.customer.outstandingBalance;
    setPayAmount(defaultAmt > 0 ? String(defaultAmt) : '');
    setPayDate(todayIso());
    setPayNotes('');
    setPayModalOpen(true);
  };

  const handleRecordPayment = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedDetail) return;
    try {
      await window.posApi.recordKhataPayment({
        customerId: selectedDetail.customer.id,
        repairId: payRepairId ? Number(payRepairId) : null,
        amount: Number(payAmount),
        paymentDate: payDate,
        notes: payNotes || null
      });
      onNotifySuccess('Khata payment recorded.');
      setPayModalOpen(false);
      await loadDetail(selectedDetail.customer.id);
      await loadList();
    } catch (err) {
      onNotifyError(err instanceof Error ? err.message : 'Failed to record payment.');
    }
  };

  if (selectedDetail) {
    const { customer, repairs, payments } = selectedDetail;
    const unpaidRepairs = repairs.filter((r) => !r.isCancelled && r.outstandingBalance > 0);

    return (
      <div className="space-y-5">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <Button variant="secondary" onClick={() => setSelectedDetail(null)}>
              <ArrowLeft className="h-4 w-4" />
              All Accounts
            </Button>
            <div>
              <div className="flex items-center gap-2 text-base font-semibold">
                <span>{customer.name}</span>
                <button
                  type="button"
                  onClick={() => onOpenCustomerProfile(customer.id)}
                  className="inline-flex items-center gap-1 text-xs font-medium hover:underline"
                  style={{ color: 'var(--accent-text)' }}
                >
                  <User className="h-3 w-3" /> Profile
                </button>
              </div>
              <div className="text-xs" style={{ color: 'var(--text-muted)' }}>
                {customer.phone || 'No phone'} • {customer.repairCount} repairs
              </div>
            </div>
          </div>

          <div className="flex items-center gap-4">
            <div className="text-right">
              <div className="text-xs" style={{ color: 'var(--text-muted)' }}>Total Outstanding</div>
              <div
                className="text-lg font-bold tabular-nums"
                style={{ color: customer.outstandingBalance > 0 ? 'var(--danger)' : 'var(--success)' }}
              >
                {formatPKR(customer.outstandingBalance, currencyPrefix)}
              </div>
            </div>
            {customer.outstandingBalance > 0 && (
              <Button onClick={() => openPayModal(null)}>
                <Banknote className="h-4 w-4" />
                Record Payment
              </Button>
            )}
          </div>
        </div>

        <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
          <Card className="overflow-hidden">
            <div
              style={{ borderColor: 'var(--border-color)' }}
              className="border-b px-4 py-3 text-sm font-semibold"
            >
              Repair Bills
            </div>
            {repairs.length === 0 ? (
              <div className="p-6 text-center text-xs" style={{ color: 'var(--text-muted)' }}>
                No repairs for this customer.
              </div>
            ) : (
              <div className="divide-y" style={{ borderColor: 'var(--border-color)' }}>
                {repairs.map((r) => (
                  <div
                    key={r.id}
                    style={{ borderColor: 'var(--border-color)' }}
                    className="flex items-center justify-between gap-3 px-4 py-3 text-sm"
                  >
                    <div className="min-w-0">
                      <div className="flex items-center gap-2">
                        <span className="font-mono text-xs font-semibold">{r.repairCode}</span>
                        <StatusPill status={r.status} isCancelled={r.isCancelled} />
                      </div>
                      <div className="mt-0.5 truncate text-xs" style={{ color: 'var(--text-muted)' }}>
                        {r.mobileBrand} {r.mobileModel} • {r.reportedIssue}
                      </div>
                      <div className="mt-0.5 text-xs tabular-nums" style={{ color: 'var(--text-secondary)' }}>
                        Bill: {formatPKR(r.repairCharges, currencyPrefix)} • Paid:{' '}
                        {formatPKR(r.paidAmount, currencyPrefix)}
                      </div>
                    </div>
                    <div className="shrink-0 text-right">
                      <div
                        className="font-semibold tabular-nums"
                        style={{ color: r.outstandingBalance > 0 ? 'var(--danger)' : 'var(--success)' }}
                      >
                        {formatPKR(r.outstandingBalance, currencyPrefix)}
                      </div>
                      {!r.isCancelled && r.outstandingBalance > 0 && (
                        <Button
                          size="sm"
                          variant="secondary"
                          className="mt-1"
                          onClick={() => openPayModal(r.id)}
                        >
                          Settle
                        </Button>
                      )}
                    </div>
                  </div>
                ))}
              </div>
            )}
          </Card>

          <Card className="overflow-hidden">
            <div
              style={{ borderColor: 'var(--border-color)' }}
              className="border-b px-4 py-3 text-sm font-semibold"
            >
              Payment Ledger (Permanent History)
            </div>
            {payments.length === 0 ? (
              <div className="p-6 text-center text-xs" style={{ color: 'var(--text-muted)' }}>
                No payments recorded yet.
              </div>
            ) : (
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
                    <th className="px-4 py-2">Date</th>
                    <th className="px-4 py-2">Repair</th>
                    <th className="px-4 py-2">Type</th>
                    <th className="px-4 py-2 text-right">Amount</th>
                  </tr>
                </thead>
                <tbody className="divide-y" style={{ borderColor: 'var(--border-color)' }}>
                  {payments.map((p) => (
                    <tr key={p.id} style={{ borderColor: 'var(--border-color)' }}>
                      <td className="px-4 py-2 text-xs">
                        <div>{formatDate(p.paymentDate)}</div>
                        {p.notes && (
                          <div className="text-[11px]" style={{ color: 'var(--text-muted)' }}>
                            {p.notes}
                          </div>
                        )}
                      </td>
                      <td className="px-4 py-2 font-mono text-xs">{p.repairCode || 'Lump-sum FIFO'}</td>
                      <td className="px-4 py-2 text-xs">
                        {p.paymentType === 'refund_reversal' ? 'Refund Reversal' : 'Payment'}
                      </td>
                      <td
                        className="px-4 py-2 text-right font-semibold tabular-nums"
                        style={{
                          color:
                            p.paymentType === 'refund_reversal' ? 'var(--danger)' : 'var(--success)'
                        }}
                      >
                        {p.paymentType === 'refund_reversal' ? '-' : ''}
                        {formatPKR(p.amount, currencyPrefix)}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            )}
          </Card>
        </div>

        <Modal
          open={payModalOpen}
          title={`Record Khata Payment — ${customer.name}`}
          onClose={() => setPayModalOpen(false)}
          widthClass="max-w-md"
        >
          <form onSubmit={handleRecordPayment} className="space-y-3.5">
            <Select
              label="Apply To"
              value={payRepairId}
              onChange={(e) => setPayRepairId(e.target.value)}
            >
              <option value="">Lump-sum (Auto-allocate oldest unpaid repairs FIFO)</option>
              {unpaidRepairs.map((r) => (
                <option key={r.id} value={r.id}>
                  {r.repairCode} — {r.mobileBrand} {r.mobileModel} (Due:{' '}
                  {formatPKR(r.outstandingBalance, currencyPrefix)})
                </option>
              ))}
            </Select>
            <Input
              label="Amount Received (PKR) *"
              type="number"
              min={1}
              value={payAmount}
              onChange={(e) => setPayAmount(e.target.value)}
              required
            />
            <Input
              label="Payment Date *"
              type="date"
              value={payDate}
              onChange={(e) => setPayDate(e.target.value)}
              required
            />
            <Input
              label="Notes (Optional)"
              value={payNotes}
              onChange={(e) => setPayNotes(e.target.value)}
              placeholder="e.g. Cash paid at counter"
            />
            <div className="flex justify-end gap-2 pt-2">
              <Button type="button" variant="secondary" onClick={() => setPayModalOpen(false)}>
                Cancel
              </Button>
              <Button type="submit">Save Payment</Button>
            </div>
          </form>
        </Modal>
      </div>
    );
  }

  const totalReceivable = customers.reduce((s, c) => s + c.outstandingBalance, 0);

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="relative w-72">
          <Search
            className="pointer-events-none absolute left-3 top-2.5 h-4 w-4"
            style={{ color: 'var(--text-muted)' }}
          />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search customer..."
            style={{
              backgroundColor: 'var(--bg-surface)',
              color: 'var(--text-primary)',
              borderColor: 'var(--border-strong)'
            }}
            className="h-9 w-full rounded-md border pl-9 pr-3 text-sm outline-none"
          />
        </div>

        <div className="text-sm">
          <span style={{ color: 'var(--text-muted)' }}>Total Khata Receivable: </span>
          <strong className="tabular-nums" style={{ color: 'var(--danger)' }}>
            {formatPKR(totalReceivable, currencyPrefix)}
          </strong>
        </div>
      </div>

      {/* Khata Filters */}
      <div className="flex flex-wrap items-center gap-1.5">
        {(
          [
            ['all_outstanding', 'All Outstanding'],
            ['partially_paid', 'Partially Paid'],
            ['recently_paid', 'Recently Paid'],
            ['fully_settled', 'Fully Settled']
          ] as const
        ).map(([id, label]) => {
          const active = filter === id;
          return (
            <button
              key={id}
              type="button"
              onClick={() => setFilter(id)}
              style={{
                backgroundColor: active ? 'var(--accent)' : 'var(--bg-surface)',
                color: active ? 'var(--accent-contrast)' : 'var(--text-secondary)',
                borderColor: active ? 'var(--accent)' : 'var(--border-color)'
              }}
              className="kl-interactive h-7 rounded-md border px-2.5 text-xs font-medium"
            >
              {label}
            </button>
          );
        })}
      </div>

      <Card className="overflow-hidden">
        {filteredCustomers.length === 0 ? (
          <EmptyState
            title="No matching Khata accounts"
            description="No customer accounts match the current filter."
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
                  <th className="px-4 py-2.5">Customer</th>
                  <th className="px-4 py-2.5">Phone</th>
                  <th className="px-4 py-2.5 text-right">Total Billed</th>
                  <th className="px-4 py-2.5 text-right">Total Paid</th>
                  <th className="px-4 py-2.5 text-right">Outstanding</th>
                  <th className="px-4 py-2.5 text-right">Action</th>
                </tr>
              </thead>
              <tbody className="divide-y" style={{ borderColor: 'var(--border-color)' }}>
                {filteredCustomers.map((c) => (
                  <tr key={c.id} style={{ borderColor: 'var(--border-color)' }}>
                    <td className="px-4 py-2.5 font-medium">{c.name}</td>
                    <td className="px-4 py-2.5" style={{ color: 'var(--text-muted)' }}>
                      {c.phone || '—'}
                    </td>
                    <td className="px-4 py-2.5 text-right tabular-nums">
                      {formatPKR(c.totalBilled, currencyPrefix)}
                    </td>
                    <td className="px-4 py-2.5 text-right tabular-nums">
                      {formatPKR(c.totalPaid, currencyPrefix)}
                    </td>
                    <td
                      className="px-4 py-2.5 text-right font-semibold tabular-nums"
                      style={{ color: c.outstandingBalance > 0 ? 'var(--danger)' : 'var(--success)' }}
                    >
                      {formatPKR(c.outstandingBalance, currencyPrefix)}
                    </td>
                    <td className="px-4 py-2.5 text-right">
                      <Button size="sm" variant="secondary" onClick={() => loadDetail(c.id)}>
                        Open Ledger
                      </Button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </Card>
    </div>
  );
}
