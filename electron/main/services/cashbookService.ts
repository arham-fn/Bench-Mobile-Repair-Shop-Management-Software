import type Database from 'better-sqlite3';
import type { CashbookEntry, CashbookSummary } from '../../../src/shared/types';

export interface CreateManualCashbookInput {
  entryDate: string;
  direction: 'in' | 'out';
  description: string;
  category: string;
  amount: number;
  notes?: string | null;
}

export function createManualCashbookEntry(
  db: Database.Database,
  input: CreateManualCashbookInput
): void {
  const description = input.description.trim();
  if (!description) throw new Error('Description is required.');
  if (input.amount <= 0) throw new Error('Amount must be greater than zero.');

  db.prepare(
    `INSERT INTO cashbook_entries (entry_date, direction, description, category, amount, notes)
     VALUES (?, ?, ?, ?, ?, ?)`
  ).run(
    input.entryDate,
    input.direction,
    description,
    input.category.trim() || 'Manual Entry',
    input.amount,
    input.notes?.trim() || null
  );
}

export function deleteManualCashbookEntry(db: Database.Database, id: number): void {
  const res = db
    .prepare(`UPDATE cashbook_entries SET is_deleted = 1 WHERE id = ? AND is_deleted = 0`)
    .run(id);
  if (res.changes === 0) throw new Error('Cashbook entry not found.');
}

export function getCashbookSummary(
  db: Database.Database,
  filters?: { startDate?: string; endDate?: string; direction?: 'all' | 'in' | 'out' }
): CashbookSummary {
  const start = filters?.startDate || '2000-01-01';
  const end = filters?.endDate || '2099-12-31';
  const dir = filters?.direction && filters.direction !== 'all' ? filters.direction : null;

  const entries = db
    .prepare(
      `SELECT * FROM (
        SELECT
          'pay-' || cp.id AS id,
          cp.payment_date AS entryDate,
          CASE WHEN cp.payment_type = 'payment' THEN 'in' ELSE 'out' END AS direction,
          CASE WHEN cp.payment_type = 'payment' THEN 'repair_payment' ELSE 'refund' END AS source,
          CASE
            WHEN cp.payment_type = 'payment' THEN
              c.name || COALESCE(' (' || r.repair_code || ')', ' (Khata Settlement)')
            ELSE
              'Refund: ' || c.name || COALESCE(' (' || r.repair_code || ')', '')
          END AS description,
          CASE WHEN cp.payment_type = 'payment' THEN 'Customer Payment' ELSE 'Refund' END AS category,
          cp.amount AS amount,
          cp.notes AS notes,
          NULL AS manualId,
          cp.created_at AS createdAt
        FROM customer_payments cp
        JOIN customers c ON c.id = cp.customer_id
        LEFT JOIN repairs r ON r.id = cp.repair_id

        UNION ALL

        SELECT
          'exp-' || e.id AS id,
          e.expense_date AS entryDate,
          'out' AS direction,
          'expense' AS source,
          e.description AS description,
          e.category AS category,
          e.amount AS amount,
          e.notes AS notes,
          NULL AS manualId,
          e.created_at AS createdAt
        FROM expenses e
        WHERE e.is_deleted = 0

        UNION ALL

        SELECT
          'pur-' || pp.id AS id,
          pp.purchase_date AS entryDate,
          'out' AS direction,
          'part_purchase' AS source,
          'Parts Purchase: ' || sp.name || ' × ' || pp.quantity AS description,
          'Inventory Purchase' AS category,
          pp.total_cost AS amount,
          COALESCE(pp.supplier, pp.notes) AS notes,
          NULL AS manualId,
          pp.created_at AS createdAt
        FROM part_purchases pp
        JOIN spare_parts sp ON sp.id = pp.part_id
        WHERE pp.total_cost > 0

        UNION ALL

        SELECT
          'don-' || dp.id AS id,
          dp.acquisition_date AS entryDate,
          'out' AS direction,
          'donor_acquisition' AS source,
          'Donor Phone: ' || dp.mobile_brand || ' ' || dp.mobile_model || ' (' || dp.donor_code || ')' AS description,
          'Donor Acquisition' AS category,
          dp.acquisition_cost AS amount,
          dp.notes AS notes,
          NULL AS manualId,
          dp.created_at AS createdAt
        FROM donor_phones dp
        WHERE dp.acquisition_cost > 0

        UNION ALL

        SELECT
          'man-' || ce.id AS id,
          ce.entry_date AS entryDate,
          ce.direction AS direction,
          'manual' AS source,
          ce.description AS description,
          ce.category AS category,
          ce.amount AS amount,
          ce.notes AS notes,
          ce.id AS manualId,
          ce.created_at AS createdAt
        FROM cashbook_entries ce
        WHERE ce.is_deleted = 0
      )
      WHERE date(entryDate) >= date(?)
        AND date(entryDate) <= date(?)
        AND (? IS NULL OR direction = ?)
      ORDER BY entryDate DESC, createdAt DESC`
    )
    .all(start, end, dir, dir) as CashbookEntry[];

  const totalIn = entries
    .filter((e) => e.direction === 'in')
    .reduce((s, e) => s + e.amount, 0);
  const totalOut = entries
    .filter((e) => e.direction === 'out')
    .reduce((s, e) => s + e.amount, 0);

  const outstandingRow = db
    .prepare(
      `SELECT COALESCE(SUM(MAX(0, repair_charges - paid_amount)), 0) AS total
       FROM repairs WHERE is_cancelled = 0`
    )
    .get() as { total: number };

  return {
    totalIn,
    totalOut,
    netCashFlow: totalIn - totalOut,
    outstandingReceivable: outstandingRow.total,
    entries
  };
}
