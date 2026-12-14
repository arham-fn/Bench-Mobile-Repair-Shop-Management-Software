import type Database from 'better-sqlite3';
import type {
  Customer,
  CustomerDetail,
  CustomerPayment,
  CustomerSummary,
  InvoiceRecord
} from '../../../src/shared/types';
import { listRepairs } from './repairService';

export interface CreateCustomerInput {
  name: string;
  phone?: string | null;
  notes?: string | null;
}

export function createCustomer(db: Database.Database, input: CreateCustomerInput): Customer {
  const name = input.name.trim();
  if (!name) throw new Error('Customer name is required.');
  const phone = input.phone?.trim() || null;
  const notes = input.notes?.trim() || null;

  const info = db
    .prepare(`INSERT INTO customers (name, phone, notes) VALUES (?, ?, ?)`)
    .run(name, phone, notes);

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
  const notes = input.notes?.trim() || null;

  const res = db
    .prepare(
      `UPDATE customers SET name = ?, phone = ?, notes = ?, updated_at = datetime('now', 'localtime') WHERE id = ?`
    )
    .run(name, phone, notes, id);
  if (res.changes === 0) throw new Error('Customer not found.');
  return getCustomerById(db, id)!;
}

export function deleteCustomer(db: Database.Database, id: number): void {
  const repairRow = db
    .prepare(`SELECT COUNT(*) AS cnt FROM repairs WHERE customer_id = ?`)
    .get(id) as { cnt: number };
  if (repairRow.cnt > 0) {
    throw new Error('Cannot delete a customer who has existing repair records.');
  }
  const paymentRow = db
    .prepare(`SELECT COUNT(*) AS cnt FROM customer_payments WHERE customer_id = ?`)
    .get(id) as { cnt: number };
  if (paymentRow.cnt > 0) {
    throw new Error('Cannot delete a customer with payment history.');
  }
  const res = db.prepare(`DELETE FROM customers WHERE id = ?`).run(id);
  if (res.changes === 0) throw new Error('Customer not found.');
}

export function getCustomerById(db: Database.Database, id: number): Customer | null {
  const row = db
    .prepare(
      `SELECT id, name, phone, notes, created_at AS createdAt, updated_at AS updatedAt
       FROM customers WHERE id = ?`
    )
    .get(id) as Customer | undefined;
  return row ?? null;
}

export function listCustomers(db: Database.Database, search?: string): CustomerSummary[] {
  const term = search?.trim() ? `%${search.trim()}%` : null;
  return db
    .prepare(
      `SELECT
        c.id,
        c.name,
        c.phone,
        c.notes,
        c.created_at AS createdAt,
        c.updated_at AS updatedAt,
        COUNT(CASE WHEN r.is_cancelled = 0 THEN 1 END) AS repairCount,
        COALESCE(SUM(CASE WHEN r.is_cancelled = 0 THEN r.repair_charges ELSE 0 END), 0) AS totalBilled,
        COALESCE(SUM(CASE WHEN r.is_cancelled = 0 THEN r.paid_amount ELSE 0 END), 0) AS totalPaid,
        COALESCE(SUM(CASE WHEN r.is_cancelled = 0 AND r.repair_charges > r.paid_amount
          THEN r.repair_charges - r.paid_amount ELSE 0 END), 0) AS outstandingBalance,
        MAX(r.updated_at) AS lastActivityAt
      FROM customers c
      LEFT JOIN repairs r ON r.customer_id = c.id
      WHERE (? IS NULL OR c.name LIKE ? OR c.phone LIKE ?)
      GROUP BY c.id
      ORDER BY c.name COLLATE NOCASE ASC`
    )
    .all(term, term, term) as CustomerSummary[];
}

export function getCustomerDetail(db: Database.Database, customerId: number): CustomerDetail {
  const summary = listCustomers(db).find((c) => c.id === customerId);
  if (!summary) throw new Error('Customer not found.');

  const repairs = listRepairs(db, { customerId, includeCancelled: true });
  const payments = db
    .prepare(
      `SELECT
        cp.id,
        cp.customer_id AS customerId,
        c.name AS customerName,
        cp.repair_id AS repairId,
        r.repair_code AS repairCode,
        cp.amount,
        cp.payment_type AS paymentType,
        cp.payment_date AS paymentDate,
        cp.notes,
        cp.created_at AS createdAt
       FROM customer_payments cp
       JOIN customers c ON c.id = cp.customer_id
       LEFT JOIN repairs r ON r.id = cp.repair_id
       WHERE cp.customer_id = ?
       ORDER BY cp.payment_date DESC, cp.id DESC`
    )
    .all(customerId) as CustomerPayment[];

  const invoices = db
    .prepare(
      `SELECT
        ir.id,
        ir.invoice_number AS invoiceNumber,
        ir.repair_id AS repairId,
        ir.customer_name AS customerName,
        ir.customer_phone AS customerPhone,
        ir.total_amount AS totalAmount,
        ir.paid_amount AS paidAmount,
        ir.balance_due AS balanceDue,
        ir.generated_at AS generatedAt
       FROM invoice_records ir
       JOIN repairs r ON r.id = ir.repair_id
       WHERE r.customer_id = ?
       ORDER BY ir.id DESC`
    )
    .all(customerId) as InvoiceRecord[];

  return { customer: summary, repairs, payments, invoices };
}
