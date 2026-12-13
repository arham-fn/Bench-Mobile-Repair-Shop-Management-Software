import type Database from 'better-sqlite3';
import type {
  CustomerPayment,
  CustomerSummary,
  KhataCustomerDetail
} from '../../../src/shared/types';
import { listCustomers } from './customerService';
import { listRepairs } from './repairService';

export interface RecordPaymentInput {
  customerId: number;
  repairId: number | null;
  amount: number;
  paymentDate: string;
  notes?: string | null;
}

export function listKhataCustomers(db: Database.Database, search?: string): CustomerSummary[] {
  const all = listCustomers(db, search);
  return all.sort((a, b) => b.outstandingBalance - a.outstandingBalance);
}

export function getKhataCustomerDetail(
  db: Database.Database,
  customerId: number
): KhataCustomerDetail {
  const customers = listCustomers(db).filter((c) => c.id === customerId);
  if (customers.length === 0) throw new Error('Customer not found.');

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

  return {
    customer: customers[0],
    repairs,
    payments
  };
}

export function recordKhataPayment(
  db: Database.Database,
  input: RecordPaymentInput
): CustomerPayment {
  if (input.amount <= 0) {
    throw new Error('Payment amount must be greater than zero.');
  }

  const tx = db.transaction(() => {
    if (input.repairId !== null) {
      const repair = db
        .prepare(
          `SELECT id, customer_id AS customerId, repair_charges AS repairCharges,
                  paid_amount AS paidAmount, is_cancelled AS isCancelled
           FROM repairs WHERE id = ?`
        )
        .get(input.repairId) as
        | {
            id: number;
            customerId: number;
            repairCharges: number;
            paidAmount: number;
            isCancelled: number;
          }
        | undefined;

      if (!repair) throw new Error('Repair not found.');
      if (repair.isCancelled) throw new Error('Cannot record payment on a cancelled repair.');
      if (repair.customerId !== input.customerId) {
        throw new Error('Repair does not belong to the selected customer.');
      }

      const remaining = Math.max(0, repair.repairCharges - repair.paidAmount);
      if (input.amount > remaining) {
        throw new Error(
          `Payment (Rs. ${input.amount}) exceeds remaining repair balance (Rs. ${remaining}).`
        );
      }

      db.prepare(
        `UPDATE repairs SET paid_amount = paid_amount + ?, updated_at = datetime('now', 'localtime') WHERE id = ?`
      ).run(input.amount, repair.id);

      const info = db
        .prepare(
          `INSERT INTO customer_payments (customer_id, repair_id, amount, payment_type, payment_date, notes)
           VALUES (?, ?, ?, 'payment', ?, ?)`
        )
        .run(
          input.customerId,
          repair.id,
          input.amount,
          input.paymentDate,
          input.notes?.trim() || null
        );

      return getPaymentById(db, Number(info.lastInsertRowid))!;
    }

    // Lump-sum FIFO allocation across customer's unpaid repairs
    const unpaidRepairs = db
      .prepare(
        `SELECT id, repair_charges AS repairCharges, paid_amount AS paidAmount
         FROM repairs
         WHERE customer_id = ? AND is_cancelled = 0 AND repair_charges > paid_amount
         ORDER BY created_at ASC, id ASC`
      )
      .all(input.customerId) as Array<{
      id: number;
      repairCharges: number;
      paidAmount: number;
    }>;

    const totalOutstanding = unpaidRepairs.reduce(
      (sum, r) => sum + (r.repairCharges - r.paidAmount),
      0
    );

    if (input.amount > totalOutstanding) {
      throw new Error(
        `Payment (Rs. ${input.amount}) exceeds customer's total outstanding balance (Rs. ${totalOutstanding}).`
      );
    }

    let remainingToAllocate = input.amount;
    for (const r of unpaidRepairs) {
      if (remainingToAllocate <= 0) break;
      const due = r.repairCharges - r.paidAmount;
      const alloc = Math.min(due, remainingToAllocate);
      db.prepare(
        `UPDATE repairs SET paid_amount = paid_amount + ?, updated_at = datetime('now', 'localtime') WHERE id = ?`
      ).run(alloc, r.id);
      remainingToAllocate -= alloc;
    }

    const info = db
      .prepare(
        `INSERT INTO customer_payments (customer_id, repair_id, amount, payment_type, payment_date, notes)
         VALUES (?, NULL, ?, 'payment', ?, ?)`
      )
      .run(input.customerId, input.amount, input.paymentDate, input.notes?.trim() || null);

    return getPaymentById(db, Number(info.lastInsertRowid))!;
  });

  return tx();
}

function getPaymentById(db: Database.Database, id: number): CustomerPayment | null {
  const row = db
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
       WHERE cp.id = ?`
    )
    .get(id) as CustomerPayment | undefined;
  return row ?? null;
}
