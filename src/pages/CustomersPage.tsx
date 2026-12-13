import React, { useCallback, useEffect, useState } from 'react';
import { Pencil, Plus, Search } from 'lucide-react';
import type { CustomerSummary } from '../shared/types';
import { Button, Card, EmptyState, Input, Modal } from '../components/ui';
import { formatPKR } from '../utils/format';

export function CustomersPage({
  currencyPrefix,
  onOpenKhataCustomer,
  onNotifySuccess,
  onNotifyError
}: {
  currencyPrefix: string;
  onOpenKhataCustomer: (customerId: number) => void;
  onNotifySuccess: (msg: string) => void;
  onNotifyError: (msg: string) => void;
}) {
  const [customers, setCustomers] = useState<CustomerSummary[]>([]);
  const [search, setSearch] = useState('');
  const [modalOpen, setModalOpen] = useState(false);
  const [editing, setEditing] = useState<CustomerSummary | null>(null);
  const [name, setName] = useState('');
  const [phone, setPhone] = useState('');

  const load = useCallback(async () => {
    try {
      setCustomers(await window.posApi.listCustomers(search));
    } catch (err) {
      onNotifyError(err instanceof Error ? err.message : 'Failed to load customers.');
    }
  }, [search, onNotifyError]);

  useEffect(() => {
    void load();
  }, [load]);

  const openNew = () => {
    setEditing(null);
    setName('');
    setPhone('');
    setModalOpen(true);
  };

  const openEdit = (c: CustomerSummary) => {
    setEditing(c);
    setName(c.name);
    setPhone(c.phone || '');
    setModalOpen(true);
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      if (editing) {
        await window.posApi.updateCustomer(editing.id, { name, phone: phone || null });
        onNotifySuccess('Customer updated.');
      } else {
        await window.posApi.createCustomer({ name, phone: phone || null });
        onNotifySuccess('Customer added.');
      }
      setModalOpen(false);
      await load();
    } catch (err) {
      onNotifyError(err instanceof Error ? err.message : 'Failed to save customer.');
    }
  };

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
                  <th className="px-4 py-2.5 text-right">Total Paid</th>
                  <th className="px-4 py-2.5 text-right">Outstanding</th>
                  <th className="px-4 py-2.5 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y" style={{ borderColor: 'var(--border-color)' }}>
                {customers.map((c) => (
                  <tr key={c.id} style={{ borderColor: 'var(--border-color)' }}>
                    <td className="px-4 py-2.5 font-medium">{c.name}</td>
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
                    <td className="px-4 py-2.5 text-right whitespace-nowrap">
                      <div className="inline-flex items-center gap-1">
                        <Button size="sm" variant="ghost" onClick={() => openEdit(c)}>
                          <Pencil className="h-3.5 w-3.5" />
                        </Button>
                        <Button
                          size="sm"
                          variant="secondary"
                          onClick={() => onOpenKhataCustomer(c.id)}
                        >
                          Khata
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
          <div className="flex justify-end gap-2 pt-2">
            <Button type="button" variant="secondary" onClick={() => setModalOpen(false)}>
              Cancel
            </Button>
            <Button type="submit">Save Customer</Button>
          </div>
        </form>
      </Modal>
    </div>
  );
}
