import type Database from 'better-sqlite3';
import type { Repair, RepairPartItem, RepairStatus } from '../../../src/shared/types';
import { getSparePartById } from './inventoryService';

export interface RepairPartInput {
  partId: number;
  quantityRequired: number;
  quantityUsed: number;
}

export interface CreateRepairInput {
  customerId: number;
  mobileBrand: string;
  mobileModel: string;
  reportedIssue: string;
  diagnosisNotes?: string | null;
  status: RepairStatus;
  repairCharges: number;
  initialPayment?: number;
  parts?: RepairPartInput[];
}

export interface UpdateRepairInput {
  customerId: number;
  mobileBrand: string;
  mobileModel: string;
  reportedIssue: string;
  diagnosisNotes?: string | null;
  status: RepairStatus;
  repairCharges: number;
  parts?: RepairPartInput[];
}

export interface CancelRepairInput {
  reason: string;
  refundAmount: number;
  returnPartsToStock: boolean;
}

function generateRepairCode(db: Database.Database): string {
  const row = db
    .prepare(`SELECT COALESCE(MAX(id), 0) + 1 AS nextId FROM repairs`)
    .get() as { nextId: number };
  return `REP-${String(row.nextId).padStart(4, '0')}`;
}

function returnStockAtCost(
  db: Database.Database,
  partId: number,
  returnQty: number,
  unitCost: number
): void {
  if (returnQty <= 0) return;
  const part = getSparePartById(db, partId);
  if (!part) throw new Error('Spare part not found.');

  const newQty = part.quantityAvailable + returnQty;
  const newAvg =
    newQty > 0
      ? (part.quantityAvailable * part.avgUnitCost + returnQty * unitCost) / newQty
      : unitCost;

  db.prepare(
    `UPDATE spare_parts
     SET quantity_available = ?, avg_unit_cost = ?, updated_at = datetime('now', 'localtime')
     WHERE id = ?`
  ).run(newQty, newAvg, partId);
}

function syncRepairParts(
  db: Database.Database,
  repairId: number,
  incomingParts: RepairPartInput[]
): number {
  const existingRows = db
    .prepare(
      `SELECT id, part_id AS partId, quantity_required AS quantityRequired,
              quantity_used AS quantityUsed, unit_cost_at_use AS unitCostAtUse,
              total_cost AS totalCost
       FROM repair_parts WHERE repair_id = ?`
    )
    .all(repairId) as Array<{
    id: number;
    partId: number;
    quantityRequired: number;
    quantityUsed: number;
    unitCostAtUse: number;
    totalCost: number;
  }>;

  const existingByPart = new Map(existingRows.map((r) => [r.partId, r]));
  const incomingByPart = new Map<number, RepairPartInput>();

  for (const item of incomingParts) {
    const req = Math.max(0, Math.floor(item.quantityRequired));
    const used = Math.max(0, Math.floor(item.quantityUsed));
    if (req === 0 && used === 0) continue;
    const prev = incomingByPart.get(item.partId);
    if (prev) {
      prev.quantityRequired += req;
      prev.quantityUsed += used;
    } else {
      incomingByPart.set(item.partId, {
        partId: item.partId,
        quantityRequired: req,
        quantityUsed: used
      });
    }
  }

  // Handle removals or reductions first so stock returns happen before new deductions
  for (const oldRow of existingRows) {
    const next = incomingByPart.get(oldRow.partId);
    const nextUsed = next ? next.quantityUsed : 0;
    const delta = nextUsed - oldRow.quantityUsed;

    if (delta < 0) {
      const returnQty = Math.abs(delta);
      returnStockAtCost(db, oldRow.partId, returnQty, oldRow.unitCostAtUse);
      db.prepare(
        `INSERT INTO part_consumption (repair_id, part_id, quantity_delta, unit_cost, total_cost, reason)
         VALUES (?, ?, ?, ?, ?, ?)`
      ).run(
        repairId,
        oldRow.partId,
        -returnQty,
        oldRow.unitCostAtUse,
        -returnQty * oldRow.unitCostAtUse,
        'Repair edit stock return'
      );
    }

    if (!next) {
      db.prepare(`DELETE FROM repair_parts WHERE id = ?`).run(oldRow.id);
    }
  }

  let totalPartsCost = 0;

  for (const item of incomingByPart.values()) {
    const part = getSparePartById(db, item.partId);
    if (!part) throw new Error(`Spare part #${item.partId} not found.`);

    const oldRow = existingByPart.get(item.partId);
    const oldUsed = oldRow ? oldRow.quantityUsed : 0;
    const delta = item.quantityUsed - oldUsed;

    let unitCostAtUse = oldRow ? oldRow.unitCostAtUse : part.avgUnitCost;
    let rowTotalCost = oldRow ? oldRow.totalCost : 0;

    if (delta > 0) {
      if (part.quantityAvailable < delta) {
        throw new Error(
          `Insufficient stock for "${part.name}" (available: ${part.quantityAvailable}, needed: ${delta}).`
        );
      }
      const consumeUnitCost = part.avgUnitCost;
      const consumeTotal = delta * consumeUnitCost;

      db.prepare(
        `UPDATE spare_parts
         SET quantity_available = quantity_available - ?, updated_at = datetime('now', 'localtime')
         WHERE id = ?`
      ).run(delta, part.id);

      db.prepare(
        `INSERT INTO part_consumption (repair_id, part_id, quantity_delta, unit_cost, total_cost, reason)
         VALUES (?, ?, ?, ?, ?, ?)`
      ).run(repairId, part.id, delta, consumeUnitCost, consumeTotal, 'Used in repair');

      rowTotalCost = (oldRow ? oldRow.totalCost : 0) + consumeTotal;
      unitCostAtUse = item.quantityUsed > 0 ? rowTotalCost / item.quantityUsed : consumeUnitCost;
    } else if (delta < 0) {
      rowTotalCost = item.quantityUsed * unitCostAtUse;
    }

    totalPartsCost += rowTotalCost;

    if (oldRow) {
      db.prepare(
        `UPDATE repair_parts
         SET quantity_required = ?, quantity_used = ?, unit_cost_at_use = ?, total_cost = ?,
             updated_at = datetime('now', 'localtime')
         WHERE id = ?`
      ).run(item.quantityRequired, item.quantityUsed, unitCostAtUse, rowTotalCost, oldRow.id);
    } else {
      db.prepare(
        `INSERT INTO repair_parts
          (repair_id, part_id, quantity_required, quantity_used, unit_cost_at_use, total_cost)
         VALUES (?, ?, ?, ?, ?, ?)`
      ).run(
        repairId,
        item.partId,
        item.quantityRequired,
        item.quantityUsed,
        unitCostAtUse,
        rowTotalCost
      );
    }
  }

  db.prepare(`UPDATE repairs SET parts_cost = ? WHERE id = ?`).run(totalPartsCost, repairId);
  return totalPartsCost;
}

export function createRepair(db: Database.Database, input: CreateRepairInput): Repair {
  if (!input.mobileBrand.trim() || !input.mobileModel.trim()) {
    throw new Error('Mobile brand and model are required.');
  }
  if (!input.reportedIssue.trim()) {
    throw new Error('Reported issue is required.');
  }
  if (input.repairCharges < 0) {
    throw new Error('Repair charges cannot be negative.');
  }
  const initialPayment = Math.max(0, input.initialPayment ?? 0);
  if (initialPayment > input.repairCharges) {
    throw new Error('Initial payment cannot exceed repair charges.');
  }

  const tx = db.transaction(() => {
    const code = generateRepairCode(db);
    const deliveredAt =
      input.status === 'Delivered' ? new Date().toISOString().slice(0, 19).replace('T', ' ') : null;

    const info = db
      .prepare(
        `INSERT INTO repairs
          (repair_code, customer_id, mobile_brand, mobile_model, reported_issue, diagnosis_notes,
           status, repair_charges, parts_cost, paid_amount, delivered_at)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, 0, ?, ?)`
      )
      .run(
        code,
        input.customerId,
        input.mobileBrand.trim(),
        input.mobileModel.trim(),
        input.reportedIssue.trim(),
        input.diagnosisNotes?.trim() || null,
        input.status,
        input.repairCharges,
        initialPayment,
        deliveredAt
      );

    const repairId = Number(info.lastInsertRowid);
    syncRepairParts(db, repairId, input.parts ?? []);

    if (initialPayment > 0) {
      db.prepare(
        `INSERT INTO customer_payments (customer_id, repair_id, amount, payment_type, payment_date, notes)
         VALUES (?, ?, ?, 'payment', date('now', 'localtime'), ?)`
      ).run(input.customerId, repairId, initialPayment, `Initial payment for ${code}`);
    }

    return getRepairById(db, repairId)!;
  });

  return tx();
}

export function updateRepair(
  db: Database.Database,
  id: number,
  input: UpdateRepairInput
): Repair {
  if (!input.mobileBrand.trim() || !input.mobileModel.trim()) {
    throw new Error('Mobile brand and model are required.');
  }
  if (!input.reportedIssue.trim()) {
    throw new Error('Reported issue is required.');
  }
  if (input.repairCharges < 0) {
    throw new Error('Repair charges cannot be negative.');
  }

  const tx = db.transaction(() => {
    const existing = getRepairById(db, id);
    if (!existing) throw new Error('Repair not found.');
    if (existing.isCancelled) throw new Error('Cancelled repairs cannot be edited.');
    if (input.repairCharges < existing.paidAmount) {
      throw new Error(
        `Repair charges (Rs. ${input.repairCharges}) cannot be less than already paid amount (Rs. ${existing.paidAmount}).`
      );
    }

    let deliveredAt = existing.deliveredAt;
    if (input.status === 'Delivered' && !deliveredAt) {
      deliveredAt = new Date().toISOString().slice(0, 19).replace('T', ' ');
    } else if (input.status !== 'Delivered') {
      deliveredAt = null;
    }

    db.prepare(
      `UPDATE repairs
       SET customer_id = ?, mobile_brand = ?, mobile_model = ?, reported_issue = ?,
           diagnosis_notes = ?, status = ?, repair_charges = ?, delivered_at = ?,
           updated_at = datetime('now', 'localtime')
       WHERE id = ?`
    ).run(
      input.customerId,
      input.mobileBrand.trim(),
      input.mobileModel.trim(),
      input.reportedIssue.trim(),
      input.diagnosisNotes?.trim() || null,
      input.status,
      input.repairCharges,
      deliveredAt,
      id
    );

    if (input.parts) {
      syncRepairParts(db, id, input.parts);
    }

    return getRepairById(db, id)!;
  });

  return tx();
}

export function updateRepairStatus(
  db: Database.Database,
  id: number,
  status: RepairStatus
): Repair {
  const existing = getRepairById(db, id);
  if (!existing) throw new Error('Repair not found.');
  if (existing.isCancelled) throw new Error('Cancelled repairs cannot change status.');

  const deliveredAt =
    status === 'Delivered'
      ? existing.deliveredAt ?? new Date().toISOString().slice(0, 19).replace('T', ' ')
      : null;

  db.prepare(
    `UPDATE repairs
     SET status = ?, delivered_at = ?, updated_at = datetime('now', 'localtime')
     WHERE id = ?`
  ).run(status, deliveredAt, id);

  return getRepairById(db, id)!;
}

export function cancelRepair(
  db: Database.Database,
  id: number,
  input: CancelRepairInput
): Repair {
  const reason = input.reason.trim();
  if (!reason) throw new Error('A cancellation reason is required.');
  if (input.refundAmount < 0) throw new Error('Refund amount cannot be negative.');

  const tx = db.transaction(() => {
    const existing = getRepairById(db, id);
    if (!existing) throw new Error('Repair not found.');
    if (existing.isCancelled) throw new Error('Repair is already cancelled.');
    if (input.refundAmount > existing.paidAmount) {
      throw new Error('Refund amount cannot exceed total amount paid.');
    }

    if (input.returnPartsToStock && existing.parts && existing.parts.length > 0) {
      for (const p of existing.parts) {
        if (p.quantityUsed > 0) {
          returnStockAtCost(db, p.partId, p.quantityUsed, p.unitCostAtUse);
          db.prepare(
            `INSERT INTO part_consumption (repair_id, part_id, quantity_delta, unit_cost, total_cost, reason)
             VALUES (?, ?, ?, ?, ?, ?)`
          ).run(
            id,
            p.partId,
            -p.quantityUsed,
            p.unitCostAtUse,
            -p.quantityUsed * p.unitCostAtUse,
            `Cancelled repair: ${reason}`
          );
        }
      }
    }

    if (input.refundAmount > 0) {
      db.prepare(
        `INSERT INTO customer_payments (customer_id, repair_id, amount, payment_type, payment_date, notes)
         VALUES (?, ?, ?, 'refund_reversal', date('now', 'localtime'), ?)`
      ).run(existing.customerId, id, input.refundAmount, `Refund on cancel: ${reason}`);
    }

    db.prepare(
      `UPDATE repairs
       SET is_cancelled = 1,
           cancelled_at = datetime('now', 'localtime'),
           cancel_reason = ?,
           paid_amount = paid_amount - ?,
           updated_at = datetime('now', 'localtime')
       WHERE id = ?`
    ).run(reason, input.refundAmount, id);

    return getRepairById(db, id)!;
  });

  return tx();
}

export function getRepairById(db: Database.Database, id: number): Repair | null {
  const row = db
    .prepare(
      `SELECT
        r.id,
        r.repair_code AS repairCode,
        r.customer_id AS customerId,
        c.name AS customerName,
        c.phone AS customerPhone,
        r.mobile_brand AS mobileBrand,
        r.mobile_model AS mobileModel,
        r.reported_issue AS reportedIssue,
        r.diagnosis_notes AS diagnosisNotes,
        r.status,
        r.repair_charges AS repairCharges,
        r.parts_cost AS partsCost,
        r.paid_amount AS paidAmount,
        CASE WHEN r.is_cancelled = 1 THEN 0 ELSE MAX(0, r.repair_charges - r.paid_amount) END AS outstandingBalance,
        r.is_cancelled AS isCancelled,
        r.cancelled_at AS cancelledAt,
        r.cancel_reason AS cancelReason,
        r.delivered_at AS deliveredAt,
        r.created_at AS createdAt,
        r.updated_at AS updatedAt
       FROM repairs r
       JOIN customers c ON c.id = r.customer_id
       WHERE r.id = ?`
    )
    .get(id) as (Omit<Repair, 'isCancelled' | 'parts'> & { isCancelled: number }) | undefined;

  if (!row) return null;

  const parts = db
    .prepare(
      `SELECT
        rp.id,
        rp.part_id AS partId,
        sp.name AS partName,
        rp.quantity_required AS quantityRequired,
        rp.quantity_used AS quantityUsed,
        rp.unit_cost_at_use AS unitCostAtUse,
        rp.total_cost AS totalCost,
        sp.quantity_available AS availableStock
       FROM repair_parts rp
       JOIN spare_parts sp ON sp.id = rp.part_id
       WHERE rp.repair_id = ?
       ORDER BY rp.id ASC`
    )
    .all(id) as RepairPartItem[];

  return {
    ...row,
    isCancelled: Boolean(row.isCancelled),
    parts
  };
}

export function listRepairs(
  db: Database.Database,
  filters?: { search?: string; status?: string; includeCancelled?: boolean; customerId?: number }
): Repair[] {
  const term = filters?.search?.trim() ? `%${filters.search.trim()}%` : null;
  const status = filters?.status && filters.status !== 'All' ? filters.status : null;
  const includeCancelled = filters?.includeCancelled ? 1 : 0;
  const customerId = filters?.customerId ?? null;

  const rows = db
    .prepare(
      `SELECT
        r.id,
        r.repair_code AS repairCode,
        r.customer_id AS customerId,
        c.name AS customerName,
        c.phone AS customerPhone,
        r.mobile_brand AS mobileBrand,
        r.mobile_model AS mobileModel,
        r.reported_issue AS reportedIssue,
        r.diagnosis_notes AS diagnosisNotes,
        r.status,
        r.repair_charges AS repairCharges,
        r.parts_cost AS partsCost,
        r.paid_amount AS paidAmount,
        CASE WHEN r.is_cancelled = 1 THEN 0 ELSE MAX(0, r.repair_charges - r.paid_amount) END AS outstandingBalance,
        r.is_cancelled AS isCancelled,
        r.cancelled_at AS cancelledAt,
        r.cancel_reason AS cancelReason,
        r.delivered_at AS deliveredAt,
        r.created_at AS createdAt,
        r.updated_at AS updatedAt
       FROM repairs r
       JOIN customers c ON c.id = r.customer_id
       WHERE (? = 1 OR r.is_cancelled = 0)
         AND (? IS NULL OR r.status = ?)
         AND (? IS NULL OR r.customer_id = ?)
         AND (? IS NULL OR c.name LIKE ? OR c.phone LIKE ? OR r.mobile_brand LIKE ? OR r.mobile_model LIKE ? OR r.repair_code LIKE ?)
       ORDER BY r.id DESC`
    )
    .all(
      includeCancelled,
      status,
      status,
      customerId,
      customerId,
      term,
      term,
      term,
      term,
      term,
      term
    ) as Array<Omit<Repair, 'isCancelled'> & { isCancelled: number }>;

  return rows.map((r) => ({ ...r, isCancelled: Boolean(r.isCancelled) }));
}
