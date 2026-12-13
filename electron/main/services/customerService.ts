import type Database from 'better-sqlite3';
import type { Customer, CustomerSummary } from '../../../src/shared/types';

export interface CreateCustomerInput {
  name: string;
  phone?: string | null;
}

export function createCustomer(db: Database.Database, input: CreateCustomerInput): Customer {
  const name = input.name.trim();
  if (!name) throw new Error('Customer name is required.');
  const phone = input.phone?.trim() || null;

  const info = db
    .prepare(
      `INSERT INTO customers (name, phone) VALUES (?, ?)`
    )
    .run(name, phone);

  return getCustomerById(db, Number(info.lastInsertRowid))!;
}

export function updateCustomer(
  db: Database.Database,
  id: number,
  input: CreateCustomerInput
): Customer {
  const name = input.name.trim();
  if (!name) throw new Error('Customer name is required.');
  const phone = input.phone?.trim() || null;

  const res = db
    .prepare(
      `UPDATE customers SET name = ?, phone = ?, updated_at = datetime('now', 'localtime') WHERE id = ?`
    )
    .run(name, phone, id);
  if (res.changes === 0) throw new Error('Customer not found.');
  return getCustomerById(db, id)!;
}

export function getCustomerById(db: Database.Database, id: number): Customer | null {
  const row = db
    .prepare(
      `SELECT id, name, phone, created_at AS createdAt, updated_at AS updatedAt
       FROM customers WHERE id = ?`
    )
    .get(id) as Customer | undefined;
  return row ?? null;
}

export function listCustomers(db: Database.Database, search?: string): CustomerSummary[] {
  const term = search?.trim() ? `%${search.trim()}%` : null;
  const rows = db
    .prepare(
      `SELECT
        c.id,
        c.name,
        c.phone,
        c.created_at AS createdAt,
        c.updated_at AS updatedAt,
        COUNT(CASE WHEN r.is_cancelled = 0 THEN 1 END) AS repairCount,
        COALESCE(SUM(CASE WHEN r.is_cancelled = 0 THEN r.repair_charges ELSE 0 END), 0) AS totalBilled,
        COALESCE(SUM(CASE WHEN r.is_cancelled = 0 THEN r.paid_amount ELSE 0 END), 0) AS totalPaid,
        COALESCE(SUM(CASE WHEN r.is_cancelled = 0 AND r.repair_charges > r.paid_amount
          THEN r.repair_charges - r.paid_amount ELSE 0 END), 0) AS outstandingBalance
      FROM customers c
      LEFT JOIN repairs r ON r.customer_id = c.id
      WHERE (? IS NULL OR c.name LIKE ? OR c.phone LIKE ?)
      GROUP BY c.id
      ORDER BY c.name COLLATE NOCASE ASC`
    )
    .all(term, term, term) as CustomerSummary[];
  return rows;
}
