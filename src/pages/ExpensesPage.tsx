import React, { useCallback, useEffect, useState } from 'react';
import { Pencil, Plus, Trash2 } from 'lucide-react';
import { EXPENSE_CATEGORIES, type Expense, type ExpenseCategory } from '../shared/types';
import { Button, Card, ConfirmDialog, EmptyState, Input, Modal, Select } from '../components/ui';
import { formatPKR, todayIso } from '../utils/format';

export function ExpensesPage({
  currencyPrefix,
  onNotifySuccess,
  onNotifyError
}: {
  currencyPrefix: string;
  onNotifySuccess: (msg: string) => void;
  onNotifyError: (msg: string) => void;
}) {
  const [expenses, setExpenses] = useState<Expense[]>([]);
  const [categoryFilter, setCategoryFilter] = useState('All');

  const [modalOpen, setModalOpen] = useState(false);
  const [editing, setEditing] = useState<Expense | null>(null);
  const [description, setDescription] = useState('');
  const [category, setCategory] = useState<ExpenseCategory>('Miscellaneous');
  const [amount, setAmount] = useState('0');
  const [expenseDate, setExpenseDate] = useState(todayIso());
  const [notes, setNotes] = useState('');

  const [confirmDeleteId, setConfirmDeleteId] = useState<number | null>(null);

  const load = useCallback(async () => {
    try {
      setExpenses(await window.posApi.listExpenses({ category: categoryFilter }));
    } catch (err) {
      onNotifyError(err instanceof Error ? err.message : 'Failed to load expenses.');
    }
  }, [categoryFilter, onNotifyError]);

  useEffect(() => {
    void load();
  }, [load]);

  const openNew = () => {
    setEditing(null);
    setDescription('');
    setCategory('Miscellaneous');
    setAmount('');
    setExpenseDate(todayIso());
    setNotes('');
    setModalOpen(true);
  };

  const openEdit = (e: Expense) => {
    setEditing(e);
    setDescription(e.description);
    setCategory(e.category);
    setAmount(String(e.amount));
    setExpenseDate(e.expenseDate);
    setNotes(e.notes || '');
    setModalOpen(true);
  };

  const saveExpense = async (ev: React.FormEvent) => {
    ev.preventDefault();
    try {
      const payload = {
        description,
        category,
        amount: Number(amount) || 0,
        expenseDate,
        notes: notes || null
      };
      if (editing) {
        await window.posApi.updateExpense(editing.id, payload);
        onNotifySuccess('Expense updated.');
      } else {
        await window.posApi.createExpense(payload);
        onNotifySuccess('Expense recorded.');
      }
      setModalOpen(false);
      await load();
    } catch (err) {
      onNotifyError(err instanceof Error ? err.message : 'Failed to save expense.');
    }
  };

  const handleDelete = async () => {
    if (confirmDeleteId === null) return;
    try {
      await window.posApi.deleteExpense(confirmDeleteId);
      onNotifySuccess('Expense removed.');
      setConfirmDeleteId(null);
      await load();
    } catch (err) {
      onNotifyError(err instanceof Error ? err.message : 'Failed to delete expense.');
    }
  };

  const total = expenses.reduce((s, e) => s + e.amount, 0);

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-3">
          <select
            value={categoryFilter}
            onChange={(e) => setCategoryFilter(e.target.value)}
            style={{
              backgroundColor: 'var(--bg-surface)',
              color: 'var(--text-primary)',
              borderColor: 'var(--border-strong)'
            }}
            className="h-9 rounded-md border px-2.5 text-sm outline-none"
          >
            <option value="All">All Categories</option>
            {EXPENSE_CATEGORIES.map((c) => (
              <option key={c} value={c}>
                {c}
              </option>
            ))}
          </select>

          <div className="text-sm">
            <span style={{ color: 'var(--text-muted)' }}>Total Shown: </span>
            <strong className="tabular-nums">{formatPKR(total, currencyPrefix)}</strong>
          </div>
        </div>

        <Button onClick={openNew}>
          <Plus className="h-4 w-4" />
          Add Expense
        </Button>
      </div>

      <Card className="overflow-hidden">
        {expenses.length === 0 ? (
          <EmptyState
            title="No expenses recorded"
            description="Track shop rent, electricity, salaries, and supplies to calculate accurate net profit."
            action={
              <Button onClick={openNew}>
                <Plus className="h-4 w-4" />
                Add Expense
              </Button>
            }
          />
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
                <th className="px-4 py-2.5">Date</th>
                <th className="px-4 py-2.5">Description</th>
                <th className="px-4 py-2.5">Category</th>
                <th className="px-4 py-2.5">Notes</th>
                <th className="px-4 py-2.5 text-right">Amount</th>
                <th className="px-4 py-2.5 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y" style={{ borderColor: 'var(--border-color)' }}>
              {expenses.map((e) => (
                <tr key={e.id} style={{ borderColor: 'var(--border-color)' }}>
                  <td className="px-4 py-2.5 whitespace-nowrap">{e.expenseDate}</td>
                  <td className="px-4 py-2.5 font-medium">{e.description}</td>
                  <td className="px-4 py-2.5">{e.category}</td>
                  <td className="px-4 py-2.5 text-xs" style={{ color: 'var(--text-muted)' }}>
                    {e.notes || '—'}
                  </td>
                  <td className="px-4 py-2.5 text-right font-semibold tabular-nums whitespace-nowrap">
                    {formatPKR(e.amount, currencyPrefix)}
                  </td>
                  <td className="px-4 py-2.5 text-right whitespace-nowrap">
                    <div className="inline-flex items-center gap-1">
                      <Button size="sm" variant="ghost" onClick={() => openEdit(e)}>
                        <Pencil className="h-3.5 w-3.5" />
                      </Button>
                      <Button
                        size="sm"
                        variant="ghost"
                        onClick={() => setConfirmDeleteId(e.id)}
                      >
                        <Trash2 className="h-3.5 w-3.5" style={{ color: 'var(--danger)' }} />
                      </Button>
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </Card>

      <Modal
        open={modalOpen}
        title={editing ? 'Edit Expense' : 'Add Expense'}
        onClose={() => setModalOpen(false)}
        widthClass="max-w-md"
      >
        <form onSubmit={saveExpense} className="space-y-3.5">
          <Input
            label="Description *"
            value={description}
            onChange={(e) => setDescription(e.target.value)}
            placeholder="e.g. Monthly shop rent"
            required
          />
          <div className="grid grid-cols-2 gap-3">
            <Select
              label="Category"
              value={category}
              onChange={(e) => setCategory(e.target.value as ExpenseCategory)}
            >
              {EXPENSE_CATEGORIES.map((c) => (
                <option key={c} value={c}>
                  {c}
                </option>
              ))}
            </Select>
            <Input
              label="Amount (PKR) *"
              type="number"
              min={0}
              value={amount}
              onChange={(e) => setAmount(e.target.value)}
              required
            />
          </div>
          <Input
            label="Date *"
            type="date"
            value={expenseDate}
            onChange={(e) => setExpenseDate(e.target.value)}
            required
          />
          <Input
            label="Notes (Optional)"
            value={notes}
            onChange={(e) => setNotes(e.target.value)}
          />
          <div className="flex justify-end gap-2 pt-2">
            <Button type="button" variant="secondary" onClick={() => setModalOpen(false)}>
              Cancel
            </Button>
            <Button type="submit">Save Expense</Button>
          </div>
        </form>
      </Modal>

      <ConfirmDialog
        open={confirmDeleteId !== null}
        title="Delete Expense"
        message="Are you sure you want to remove this expense from financial reports?"
        confirmLabel="Delete Expense"
        danger
        onConfirm={handleDelete}
        onCancel={() => setConfirmDeleteId(null)}
      />
    </div>
  );
}
