import React, { useCallback, useEffect, useState } from 'react';
import { ArrowLeft, Eye, Pencil, Plus, Search, Trash2 } from 'lucide-react';
import type { CustomerDetail, CustomerSummary } from '../shared/types';
import { Button, Card, ConfirmDialog, EmptyState, Input, Modal, StatCard, StatusPill, Textarea } from '../components/ui';
import { formatPKR, formatDate, formatDateTime } from '../utils/format';

export function CustomersPage({
  currencyPrefix,
  initialCustomerId,
  onClearInitialCustomer,
  onOpenKhataCustomer,
  onOpenRepairDetail,
  onNotifySuccess,
  onNotifyError
}: {
  currencyPrefix: string;
  initialCustomerId?: number | null;
  onClearInitialCustomer?: () => void;
  onOpenKhataCustomer: (customerId: number) => void;
  onOpenRepairDetail: (repairId: number) => void;
  onNotifySuccess: (msg: string) => void;
  onNotifyError: (msg: string) => void;
}) {
  const [customers, setCustomers] = useState<CustomerSummary[]>([]);
  const [search, setSearch] = useState('');
  const [detail, setDetail] = useState<CustomerDetail | null>(null);

  const [modalOpen, setModalOpen] = useState(false);
  const [editing, setEditing] = useState<CustomerSummary | null>(null);
  const [confirmDeleteCustomer, setConfirmDeleteCustomer] = useState<CustomerSummary | null>(null);
  const [name, setName] = useState('');
  const [phone, setPhone] = useState('');
  const [notes, setNotes] = useState('');

  const load = useCallback(async () => {
    try {
      setCustomers(await window.posApi.listCustomers(search));
    } catch (err) {
      onNotifyError(err instanceof Error ? err.message : 'Failed to load customers.');
    }
  }, [search, onNotifyError]);

  const loadDetail = useCallback(
    async (customerId: number) => {
      try {
        setDetail(await window.posApi.getCustomerDetail(customerId));
      } catch (err) {
        onNotifyError(err instanceof Error ? err.message : 'Failed to load customer details.');
      }
    },
    [onNotifyError]
  );

  useEffect(() => {
    void load();
  }, [load]);

  useEffect(() => {
    if (initialCustomerId) {
      void loadDetail(initialCustomerId);
      onClearInitialCustomer?.();
    }
  }, [initialCustomerId, loadDetail, onClearInitialCustomer]);

  const openNew = () => {
    setEditing(null);
    setName('');
    setPhone('');
    setNotes('');
    setModalOpen(true);
  };

  const openEdit = (c: CustomerSummary) => {
    setEditing(c);
    setName(c.name);
    setPhone(c.phone || '');
    setNotes(c.notes || '');
    setModalOpen(true);
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      if (editing) {
        await window.posApi.updateCustomer(editing.id, {
          name,
          phone: phone || null,
          notes: notes || null
        });
        onNotifySuccess('Customer updated.');
        if (detail && detail.customer.id === editing.id) {
          await loadDetail(editing.id);
        }
      } else {
        await window.posApi.createCustomer({
          name,
          phone: phone || null,
          notes: notes || null
        });
        onNotifySuccess('Customer added.');
      }
      setModalOpen(false);
      await load();
    } catch (err) {
      onNotifyError(err instanceof Error ? err.message : 'Failed to save customer.');
    }
  };

  const handleDeleteCustomer = async () => {
    if (!confirmDeleteCustomer) return;
    try {
      await window.posApi.deleteCustomer(confirmDeleteCustomer.id);
      onNotifySuccess(`Customer "${confirmDeleteCustomer.name}" deleted.`);
      setConfirmDeleteCustomer(null);
      await load();
    } catch (err) {
      onNotifyError(err instanceof Error ? err.message : 'Failed to delete customer.');
    }
  };

  if (detail) {
    const { customer, repairs, payments, invoices } = detail;
    return (
      <div className="space-y-5">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <Button variant="secondary" onClick={() => setDetail(null)}>
              <ArrowLeft className="h-4 w-4" />
              All Customers
            </Button>
            <div>
              <div className="text-base font-semibold">{customer.name}</div>
              <div className="text-xs" style={{ color: 'var(--text-muted)' }}>
                {customer.phone || 'No phone'} • Joined {formatDate(customer.createdAt)}
              </div>
            </div>
          </div>
          <div className="flex gap-2">
            <Button variant="secondary" onClick={() => openEdit(customer)}>
              <Pencil className="h-3.5 w-3.5" />
              Edit Customer
            </Button>
            <Button onClick={() => onOpenKhataCustomer(customer.id)}>Open Khata Ledger</Button>
          </div>
        </div>

        <div className="grid grid-cols-2 gap-4 lg:grid-cols-4">
          <StatCard label="Total Repairs" value={String(customer.repairCount)} />
          <StatCard label="Total Billed" value={formatPKR(customer.totalBilled, currencyPrefix)} />
          <StatCard
            label="Amount Collected"
            value={formatPKR(customer.totalPaid, currencyPrefix)}
            tone="success"
          />
          <StatCard
            label="Outstanding Balance"
            value={formatPKR(customer.outstandingBalance, currencyPrefix)}
            tone={customer.outstandingBalance > 0 ? 'danger' : 'success'}
          />
        </div>

        {customer.notes && (
          <Card className="px-4 py-3 text-xs">
            <span className="font-semibold">Notes: </span>
            <span style={{ color: 'var(--text-secondary)' }}>{customer.notes}</span>
          </Card>
        )}

        <div className="grid grid-cols-1 gap-5 lg:grid-cols-2">
          <Card className="overflow-hidden">
            <div style={{ borderColor: 'var(--border-color)' }} className="border-b px-4 py-3 text-sm font-semibold">
              Repair History
            </div>
            {repairs.length === 0 ? (
              <div className="p-6 text-center text-xs" style={{ color: 'var(--text-muted)' }}>
                No repairs recorded for this customer.
              </div>
            ) : (
              <div className="divide-y" style={{ borderColor: 'var(--border-color)' }}>
                {repairs.map((r) => (
                  <div
                    key={r.id}
                    style={{ borderColor: 'var(--border-color)' }}
                    className="flex items-center justify-between gap-3 px-4 py-2.5 text-xs"
                  >
                    <div className="min-w-0">
                      <div className="flex items-center gap-2">
                        <span className="font-mono font-semibold">{r.repairCode}</span>
                        <StatusPill status={r.status} isCancelled={r.isCancelled} />
                      </div>
                      <div className="mt-0.5 truncate" style={{ color: 'var(--text-muted)' }}>
                        {r.mobileBrand} {r.mobileModel} • {r.reportedIssue}
                      </div>
                    </div>
                    <div className="flex shrink-0 items-center gap-2">
                      <span className="font-semibold tabular-nums">
                        {formatPKR(r.repairCharges, currencyPrefix)}
                      </span>
                      <Button size="sm" variant="ghost" onClick={() => onOpenRepairDetail(r.id)}>
                        <Eye className="h-3.5 w-3.5" />
                      </Button>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </Card>

          <div className="space-y-5">
            <Card className="overflow-hidden">
              <div style={{ borderColor: 'var(--border-color)' }} className="border-b px-4 py-3 text-sm font-semibold">
                Payment History
              </div>
              {payments.length === 0 ? (
                <div className="p-6 text-center text-xs" style={{ color: 'var(--text-muted)' }}>
                  No payments recorded yet.
                </div>
              ) : (
                <div className="divide-y" style={{ borderColor: 'var(--border-color)' }}>
                  {payments.map((p) => (
                    <div
                      key={p.id}
                      style={{ borderColor: 'var(--border-color)' }}
                      className="flex items-center justify-between px-4 py-2 text-xs"
                    >
                      <div>
                        <div className="font-medium">{p.repairCode || 'Khata Settlement'}</div>
                        <div style={{ color: 'var(--text-muted)' }}>{formatDate(p.paymentDate)}</div>
                      </div>
                      <span
                        className="font-semibold tabular-nums"
                        style={{
                          color: p.paymentType === 'refund_reversal' ? 'var(--danger)' : 'var(--success)'
                        }}
                      >
                        {p.paymentType === 'refund_reversal' ? '-' : ''}
                        {formatPKR(p.amount, currencyPrefix)}
                      </span>
                    </div>
                  ))}
                </div>
              )}
            </Card>

            <Card className="overflow-hidden">
              <div style={{ borderColor: 'var(--border-color)' }} className="border-b px-4 py-3 text-sm font-semibold">
                Previous Invoices
              </div>
              {invoices.length === 0 ? (
                <div className="p-6 text-center text-xs" style={{ color: 'var(--text-muted)' }}>
                  No invoices generated yet.
                </div>
              ) : (
                <div className="divide-y" style={{ borderColor: 'var(--border-color)' }}>
                  {invoices.map((inv) => (
                    <div
                      key={inv.id}
                      style={{ borderColor: 'var(--border-color)' }}
                      className="flex items-center justify-between px-4 py-2 text-xs"
                    >
                      <div>
                        <div className="font-mono font-semibold">{inv.invoiceNumber}</div>
                        <div style={{ color: 'var(--text-muted)' }}>{formatDateTime(inv.generatedAt)}</div>
                      </div>
                      <div className="text-right tabular-nums">
                        <div className="font-semibold">{formatPKR(inv.totalAmount, currencyPrefix)}</div>
                        <div style={{ color: inv.balanceDue > 0 ? 'var(--danger)' : 'var(--success)' }}>
                          Due: {formatPKR(inv.balanceDue, currencyPrefix)}
                        </div>
                      </div>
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
            placeholder="Search name or phone..."
            style={{
              backgroundColor: 'var(--bg-surface)',
              color: 'var(--text-primary)',
              borderColor: 'var(--border-strong)'
            }}
            className="h-9 w-full rounded-md border pl-9 pr-3 text-sm outline-none"
          />
        </div>

        <Button onClick={openNew}>
          <Plus className="h-4 w-4" />
          Add Customer
        </Button>
      </div>

      <Card className="overflow-hidden">
        {customers.length === 0 ? (
          <EmptyState
            title="No customers yet"
            description="Add a customer or create a new repair to register one automatically."
            action={
              <Button onClick={openNew}>
                <Plus className="h-4 w-4" />
                Add Customer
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
                  <th className="px-4 py-2.5">Customer Name</th>
                  <th className="px-4 py-2.5">Phone</th>
                  <th className="px-4 py-2.5 text-right">Repairs</th>
                  <th className="px-4 py-2.5 text-right">Total Billed</th>
                  <th className="px-4 py-2.5 text-right">Collected</th>
                  <th className="px-4 py-2.5 text-right">Outstanding</th>
                  <th className="px-4 py-2.5">Recent Activity</th>
                  <th className="px-4 py-2.5 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y" style={{ borderColor: 'var(--border-color)' }}>
                {customers.map((c) => (
                  <tr key={c.id} style={{ borderColor: 'var(--border-color)' }}>
                    <td className="px-4 py-2.5 font-medium">
                      <button
                        type="button"
                        onClick={() => loadDetail(c.id)}
                        className="text-left hover:underline"
                      >
                        {c.name}
                      </button>
                    </td>
                    <td className="px-4 py-2.5" style={{ color: 'var(--text-secondary)' }}>
                      {c.phone || '—'}
                    </td>
                    <td className="px-4 py-2.5 text-right tabular-nums">{c.repairCount}</td>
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
                    <td className="px-4 py-2.5 text-xs" style={{ color: 'var(--text-muted)' }}>
                      {formatDate(c.lastActivityAt)}
                    </td>
                    <td className="px-4 py-2.5 text-right whitespace-nowrap">
                      <div className="inline-flex items-center gap-1">
                        <Button size="sm" variant="ghost" onClick={() => loadDetail(c.id)} title="View Profile">
                          <Eye className="h-3.5 w-3.5" />
                        </Button>
                        <Button size="sm" variant="ghost" onClick={() => openEdit(c)} title="Edit">
                          <Pencil className="h-3.5 w-3.5" />
                        </Button>
                        <Button
                          size="sm"
                          variant="secondary"
                          onClick={() => onOpenKhataCustomer(c.id)}
                        >
                          Khata
                        </Button>
                        <Button
                          size="sm"
                          variant="ghost"
                          onClick={() => setConfirmDeleteCustomer(c)}
                          title="Delete Customer"
                        >
                          <Trash2 className="h-3.5 w-3.5" style={{ color: 'var(--danger)' }} />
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

      <Modal
        open={modalOpen}
        title={editing ? 'Edit Customer' : 'Add Customer'}
        onClose={() => setModalOpen(false)}
        widthClass="max-w-md"
      >
        <form onSubmit={handleSave} className="space-y-3.5">
          <Input
            label="Customer Name *"
            value={name}
            onChange={(e) => setName(e.target.value)}
            required
          />
          <Input
            label="Phone Number"
            value={phone}
            onChange={(e) => setPhone(e.target.value)}
            placeholder="0300-1234567"
          />
          <Textarea
            label="Notes (Optional)"
            rows={2}
            value={notes}
            onChange={(e) => setNotes(e.target.value)}
            placeholder="Regular customer, preferred contact time..."
          />
          <div className="flex justify-end gap-2 pt-2">
            <Button type="button" variant="secondary" onClick={() => setModalOpen(false)}>
              Cancel
            </Button>
            <Button type="submit">Save Customer</Button>
          </div>
        </form>
      </Modal>

      <ConfirmDialog
        open={confirmDeleteCustomer !== null}
        title="Delete Customer"
        message={`Are you sure you want to delete "${confirmDeleteCustomer?.name}"? All associated repairs and payment history for this customer will also be removed.`}
        confirmLabel="Delete Customer"
        danger
        onConfirm={handleDeleteCustomer}
        onCancel={() => setConfirmDeleteCustomer(null)}
      />
    </div>
  );
}
