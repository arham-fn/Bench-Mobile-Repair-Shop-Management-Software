import type Database from 'better-sqlite3';
import type { Expense, ExpenseCategory } from '../../../src/shared/types';

export interface CreateExpenseInput {
  description: string;
  category: ExpenseCategory;
  amount: number;
  expenseDate: string;
  notes?: string | null;
}

export function createExpense(db: Database.Database, input: CreateExpenseInput): Expense {
  const description = input.description.trim();
  if (!description) throw new Error('Expense description is required.');
  if (input.amount < 0) throw new Error('Expense amount cannot be negative.');

  const info = db
    .prepare(
      `INSERT INTO expenses (description, category, amount, expense_date, notes)
       VALUES (?, ?, ?, ?, ?)`
    )
    .run(description, input.category, input.amount, input.expenseDate, input.notes?.trim() || null);

  return getExpenseById(db, Number(info.lastInsertRowid))!;
}

export function updateExpense(
  db: Database.Database,
  id: number,
  input: CreateExpenseInput
): Expense {
  const description = input.description.trim();
  if (!description) throw new Error('Expense description is required.');
  if (input.amount < 0) throw new Error('Expense amount cannot be negative.');

  const res = db
    .prepare(
      `UPDATE expenses
       SET description = ?, category = ?, amount = ?, expense_date = ?, notes = ?,
           updated_at = datetime('now', 'localtime')
       WHERE id = ? AND is_deleted = 0`
    )
    .run(description, input.category, input.amount, input.expenseDate, input.notes?.trim() || null, id);

  if (res.changes === 0) throw new Error('Expense not found.');
  return getExpenseById(db, id)!;
}

export function deleteExpense(db: Database.Database, id: number): void {
  const res = db
    .prepare(
      `UPDATE expenses SET is_deleted = 1, updated_at = datetime('now', 'localtime') WHERE id = ? AND is_deleted = 0`
    )
    .run(id);
  if (res.changes === 0) throw new Error('Expense not found.');
}

export function getExpenseById(db: Database.Database, id: number): Expense | null {
  const row = db
    .prepare(
      `SELECT
        id,
        description,
        category,
        amount,
        expense_date AS expenseDate,
        notes,
        is_deleted AS isDeleted,
        created_at AS createdAt,
        updated_at AS updatedAt
       FROM expenses WHERE id = ?`
    )
    .get(id) as (Omit<Expense, 'isDeleted'> & { isDeleted: number }) | undefined;
  if (!row) return null;
  return { ...row, isDeleted: Boolean(row.isDeleted) };
}

export function listExpenses(
  db: Database.Database,
  filters?: { category?: string; startDate?: string; endDate?: string }
): Expense[] {
  const category = filters?.category && filters.category !== 'All' ? filters.category : null;
  const startDate = filters?.startDate || null;
  const endDate = filters?.endDate || null;

  const rows = db
    .prepare(
      `SELECT
        id,
        description,
        category,
        amount,
        expense_date AS expenseDate,
        notes,
        is_deleted AS isDeleted,
        created_at AS createdAt,
        updated_at AS updatedAt
       FROM expenses
       WHERE is_deleted = 0
         AND (? IS NULL OR category = ?)
         AND (? IS NULL OR expense_date >= ?)
         AND (? IS NULL OR expense_date <= ?)
       ORDER BY expense_date DESC, id DESC`
    )
    .all(category, category, startDate, startDate, endDate, endDate) as Array<
    Omit<Expense, 'isDeleted'> & { isDeleted: number }
  >;

  return rows.map((r) => ({ ...r, isDeleted: Boolean(r.isDeleted) }));
}
