import type Database from 'better-sqlite3';
import type {
  CustomerPayment,
  InventorySourceType,
  Repair,
  RepairPartItem,
  RepairStatus,
  RepairStatusHistoryEntry
} from '../../../src/shared/types';
import { getSparePartById } from './inventoryService';

export interface RepairPartInput {
  partId: number;
  sourceType?: InventorySourceType;
  sourceBatchId?: number | null;
  quantityRequired: number;
  quantityUsed: number;
}

export interface CreateRepairInput {
  customerId: number;
  mobileBrand: string;
  mobileModel: string;
  imei?: string | null;
  reportedIssue: string;
  diagnosisNotes?: string | null;
  status: RepairStatus;
  estimatedCharges?: number;
  repairCharges: number;
  initialPayment?: number;
  estimatedCompletionDate?: string | null;
  warrantyDays?: number;
  parts?: RepairPartInput[];
}

export interface UpdateRepairInput {
  customerId: number;
  mobileBrand: string;
  mobileModel: string;
  imei?: string | null;
  reportedIssue: string;
  diagnosisNotes?: string | null;
  status: RepairStatus;
  estimatedCharges?: number;
  repairCharges: number;
  estimatedCompletionDate?: string | null;
  warrantyDays?: number;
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

function recordStatusHistory(
  db: Database.Database,
  repairId: number,
  fromStatus: string | null,
  toStatus: string,
  notes?: string | null
): void {
  db.prepare(
    `INSERT INTO repair_status_history (repair_id, from_status, to_status, notes)
     VALUES (?, ?, ?, ?)`
  ).run(repairId, fromStatus, toStatus, notes ?? null);
}

function recalculateSparePartTotalAndAvg(db: Database.Database, partId: number): void {
  const pur = db
    .prepare(
      `SELECT COALESCE(SUM(quantity_remaining), 0) AS qty,
              COALESCE(SUM(quantity_remaining * unit_cost), 0) AS val
       FROM part_purchases WHERE part_id = ? AND quantity_remaining > 0`
    )
    .get(partId) as { qty: number; val: number };

  const rec = db
    .prepare(
      `SELECT COALESCE(SUM(quantity_remaining), 0) AS qty,
              COALESCE(SUM(quantity_remaining * assigned_unit_cost), 0) AS val
       FROM recovered_parts
       WHERE part_id = ? AND quantity_remaining > 0 AND condition_status != 'Faulty'`
    )
    .get(partId) as { qty: number; val: number };

  const totalQty = pur.qty + rec.qty;
  const totalVal = pur.val + rec.val;
  const nextAvg = totalQty > 0 ? totalVal / totalQty : 0;

  db.prepare(
    `UPDATE spare_parts
     SET quantity_available = ?,
         avg_unit_cost = CASE WHEN ? > 0 THEN ? ELSE avg_unit_cost END,
         updated_at = datetime('now', 'localtime')
     WHERE id = ?`
  ).run(totalQty, totalQty, nextAvg, partId);
}

function deductFromSourceBatch(
  db: Database.Database,
  partId: number,
  sourceType: InventorySourceType,
  sourceBatchId: number | null,
  qtyNeeded: number
): Array<{ batchId: number; qty: number; unitCost: number }> {
  if (qtyNeeded <= 0) return [];

  const allocations: Array<{ batchId: number; qty: number; unitCost: number }> = [];
  let remaining = qtyNeeded;

  if (sourceType === 'recovered') {
    if (sourceBatchId !== null) {
      const batch = db
        .prepare(
          `SELECT id, quantity_remaining AS rem, assigned_unit_cost AS unitCost, condition_status AS cond
           FROM recovered_parts WHERE id = ? AND part_id = ?`
        )
        .get(sourceBatchId, partId) as
        | { id: number; rem: number; unitCost: number; cond: string }
        | undefined;
      if (!batch || batch.cond === 'Faulty') {
        throw new Error('Selected recovered batch is unavailable or faulty.');
      }
      if (batch.rem < qtyNeeded) {
        throw new Error(
          `Insufficient recovered stock in batch #${batch.id} (available: ${batch.rem}, needed: ${qtyNeeded}).`
        );
      }
      db.prepare(`UPDATE recovered_parts SET quantity_remaining = quantity_remaining - ? WHERE id = ?`).run(
        qtyNeeded,
        batch.id
      );
      allocations.push({ batchId: batch.id, qty: qtyNeeded, unitCost: batch.unitCost });
      remaining = 0;
    } else {
      const batches = db
        .prepare(
          `SELECT id, quantity_remaining AS rem, assigned_unit_cost AS unitCost
           FROM recovered_parts
           WHERE part_id = ? AND quantity_remaining > 0 AND condition_status != 'Faulty'
           ORDER BY date_recovered ASC, id ASC`
        )
        .all(partId) as Array<{ id: number; rem: number; unitCost: number }>;
      for (const b of batches) {
        if (remaining <= 0) break;
        const take = Math.min(b.rem, remaining);
        db.prepare(`UPDATE recovered_parts SET quantity_remaining = quantity_remaining - ? WHERE id = ?`).run(
          take,
          b.id
        );
        allocations.push({ batchId: b.id, qty: take, unitCost: b.unitCost });
        remaining -= take;
      }
    }
  } else {
    if (sourceBatchId !== null) {
      const batch = db
        .prepare(
          `SELECT id, quantity_remaining AS rem, unit_cost AS unitCost
           FROM part_purchases WHERE id = ? AND part_id = ?`
        )
        .get(sourceBatchId, partId) as { id: number; rem: number; unitCost: number } | undefined;
      if (!batch) throw new Error('Selected purchased batch not found.');
      if (batch.rem < qtyNeeded) {
        throw new Error(
          `Insufficient purchased stock in batch #${batch.id} (available: ${batch.rem}, needed: ${qtyNeeded}).`
        );
      }
      db.prepare(`UPDATE part_purchases SET quantity_remaining = quantity_remaining - ? WHERE id = ?`).run(
        qtyNeeded,
        batch.id
      );
      allocations.push({ batchId: batch.id, qty: qtyNeeded, unitCost: batch.unitCost });
      remaining = 0;
    } else {
      const batches = db
        .prepare(
          `SELECT id, quantity_remaining AS rem, unit_cost AS unitCost
           FROM part_purchases
           WHERE part_id = ? AND quantity_remaining > 0
           ORDER BY purchase_date ASC, id ASC`
        )
        .all(partId) as Array<{ id: number; rem: number; unitCost: number }>;
      for (const b of batches) {
        if (remaining <= 0) break;
        const take = Math.min(b.rem, remaining);
        db.prepare(`UPDATE part_purchases SET quantity_remaining = quantity_remaining - ? WHERE id = ?`).run(
          take,
          b.id
        );
        allocations.push({ batchId: b.id, qty: take, unitCost: b.unitCost });
        remaining -= take;
      }
    }
  }

  if (remaining > 0) {
    const part = getSparePartById(db, partId);
    throw new Error(
      `Insufficient ${sourceType} stock for "${part?.name || `Part #${partId}`}" (short by ${remaining}).`
    );
  }

  recalculateSparePartTotalAndAvg(db, partId);
  return allocations;
}

function returnToSourceBatch(
  db: Database.Database,
  partId: number,
  sourceType: InventorySourceType,
  sourceBatchId: number | null,
  returnQty: number,
  unitCost: number
): void {
  if (returnQty <= 0) return;

  if (sourceType === 'recovered') {
    if (sourceBatchId !== null) {
      db.prepare(`UPDATE recovered_parts SET quantity_remaining = quantity_remaining + ? WHERE id = ?`).run(
        returnQty,
        sourceBatchId
      );
    } else {
      const latest = db
        .prepare(
          `SELECT id FROM recovered_parts WHERE part_id = ? AND condition_status != 'Faulty' ORDER BY id DESC LIMIT 1`
        )
        .get(partId) as { id: number } | undefined;
      if (latest) {
        db.prepare(`UPDATE recovered_parts SET quantity_remaining = quantity_remaining + ? WHERE id = ?`).run(
          returnQty,
          latest.id
        );
      }
    }
  } else {
    if (sourceBatchId !== null) {
      db.prepare(`UPDATE part_purchases SET quantity_remaining = quantity_remaining + ? WHERE id = ?`).run(
        returnQty,
        sourceBatchId
      );
    } else {
      const latest = db
        .prepare(`SELECT id FROM part_purchases WHERE part_id = ? ORDER BY id DESC LIMIT 1`)
        .get(partId) as { id: number } | undefined;
      if (latest) {
        db.prepare(`UPDATE part_purchases SET quantity_remaining = quantity_remaining + ? WHERE id = ?`).run(
          returnQty,
          latest.id
        );
      } else {
        db.prepare(
          `INSERT INTO part_purchases (part_id, quantity, quantity_remaining, unit_cost, total_cost, purchase_reference, purchase_date, notes)
           VALUES (?, ?, ?, ?, ?, 'RETURN', date('now', 'localtime'), 'Returned from repair')`
        ).run(partId, returnQty, returnQty, unitCost, returnQty * unitCost);
      }
    }
  }

  recalculateSparePartTotalAndAvg(db, partId);
}

function keyForPartLine(partId: number, sourceType: InventorySourceType, sourceBatchId: number | null): string {
  return `${partId}:${sourceType}:${sourceBatchId ?? 'auto'}`;
}

function syncRepairParts(
  db: Database.Database,
  repairId: number,
  incomingParts: RepairPartInput[]
): number {
  const existingRows = db
    .prepare(
      `SELECT id, part_id AS partId, source_type AS sourceType, source_batch_id AS sourceBatchId,
              quantity_required AS quantityRequired, quantity_used AS quantityUsed,
              unit_cost_at_use AS unitCostAtUse, total_cost AS totalCost
       FROM repair_parts WHERE repair_id = ?`
    )
    .all(repairId) as Array<{
    id: number;
    partId: number;
    sourceType: InventorySourceType;
    sourceBatchId: number | null;
    quantityRequired: number;
    quantityUsed: number;
    unitCostAtUse: number;
    totalCost: number;
  }>;

  const existingByKey = new Map(
    existingRows.map((r) => [keyForPartLine(r.partId, r.sourceType, r.sourceBatchId), r])
  );
  const incomingByKey = new Map<
    string,
    {
      partId: number;
      sourceType: InventorySourceType;
      sourceBatchId: number | null;
      quantityRequired: number;
      quantityUsed: number;
    }
  >();

  for (const item of incomingParts) {
    const req = Math.max(0, Math.floor(item.quantityRequired));
    const used = Math.max(0, Math.floor(item.quantityUsed));
    if (req === 0 && used === 0) continue;
    const sourceType: InventorySourceType = item.sourceType === 'recovered' ? 'recovered' : 'purchased';
    const sourceBatchId = item.sourceBatchId ?? null;
    const k = keyForPartLine(item.partId, sourceType, sourceBatchId);
    const prev = incomingByKey.get(k);
    if (prev) {
      prev.quantityRequired += req;
      prev.quantityUsed += used;
    } else {
      incomingByKey.set(k, {
        partId: item.partId,
        sourceType,
        sourceBatchId,
        quantityRequired: req,
        quantityUsed: used
      });
    }
  }

  // Process reductions/removals first
  for (const oldRow of existingRows) {
    const k = keyForPartLine(oldRow.partId, oldRow.sourceType, oldRow.sourceBatchId);
    const next = incomingByKey.get(k);
    const nextUsed = next ? next.quantityUsed : 0;
    const delta = nextUsed - oldRow.quantityUsed;

    if (delta < 0) {
      const returnQty = Math.abs(delta);
      returnToSourceBatch(
        db,
        oldRow.partId,
        oldRow.sourceType,
        oldRow.sourceBatchId,
        returnQty,
        oldRow.unitCostAtUse
      );
      db.prepare(
        `INSERT INTO part_consumption
          (repair_id, part_id, source_type, source_batch_id, quantity_delta, unit_cost, total_cost, reason)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?)`
      ).run(
        repairId,
        oldRow.partId,
        oldRow.sourceType,
        oldRow.sourceBatchId,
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

  for (const [k, item] of incomingByKey.entries()) {
    const part = getSparePartById(db, item.partId);
    if (!part) throw new Error(`Spare part #${item.partId} not found.`);

    const oldRow = existingByKey.get(k);
    const oldUsed = oldRow ? oldRow.quantityUsed : 0;
    const delta = item.quantityUsed - oldUsed;

    let unitCostAtUse = oldRow
      ? oldRow.unitCostAtUse
      : item.sourceType === 'recovered'
        ? part.recoveredAvgCost || part.avgUnitCost
        : part.purchasedAvgCost || part.avgUnitCost;
    let rowTotalCost = oldRow ? oldRow.totalCost : 0;
    let resolvedBatchId = item.sourceBatchId;

    if (delta > 0) {
      const allocations = deductFromSourceBatch(
        db,
        item.partId,
        item.sourceType,
        item.sourceBatchId,
        delta
      );
      let deltaCost = 0;
      for (const alloc of allocations) {
        const allocCost = alloc.qty * alloc.unitCost;
        deltaCost += allocCost;
        if (resolvedBatchId === null) resolvedBatchId = alloc.batchId;

        db.prepare(
          `INSERT INTO part_consumption
            (repair_id, part_id, source_type, source_batch_id, quantity_delta, unit_cost, total_cost, reason)
           VALUES (?, ?, ?, ?, ?, ?, ?, ?)`
        ).run(
          repairId,
          item.partId,
          item.sourceType,
          alloc.batchId,
          alloc.qty,
          alloc.unitCost,
          allocCost,
          `Used in repair (${item.sourceType})`
        );
      }

      rowTotalCost = (oldRow ? oldRow.totalCost : 0) + deltaCost;
      unitCostAtUse = item.quantityUsed > 0 ? rowTotalCost / item.quantityUsed : unitCostAtUse;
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
          (repair_id, part_id, source_type, source_batch_id, quantity_required, quantity_used, unit_cost_at_use, total_cost)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?)`
      ).run(
        repairId,
        item.partId,
        item.sourceType,
        resolvedBatchId,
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
  const estimatedCharges = input.estimatedCharges ?? input.repairCharges;
  const warrantyDays = Math.max(0, Math.floor(input.warrantyDays ?? 0));

  const tx = db.transaction(() => {
    const code = generateRepairCode(db);
    const deliveredAt =
      input.status === 'Delivered' ? new Date().toISOString().slice(0, 19).replace('T', ' ') : null;

    const info = db
      .prepare(
        `INSERT INTO repairs
          (repair_code, customer_id, mobile_brand, mobile_model, imei, reported_issue, diagnosis_notes,
           status, estimated_charges, repair_charges, parts_cost, paid_amount,
           estimated_completion_date, warranty_days, delivered_at)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 0, ?, ?, ?, ?)`
      )
      .run(
        code,
        input.customerId,
        input.mobileBrand.trim(),
        input.mobileModel.trim(),
        input.imei?.trim() || null,
        input.reportedIssue.trim(),
        input.diagnosisNotes?.trim() || null,
        input.status,
        estimatedCharges,
        input.repairCharges,
        initialPayment,
        input.estimatedCompletionDate?.trim() || null,
        warrantyDays,
        deliveredAt
      );

    const repairId = Number(info.lastInsertRowid);
    recordStatusHistory(db, repairId, null, input.status, 'Repair job created');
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

    const estimatedCharges = input.estimatedCharges ?? existing.estimatedCharges;
    const warrantyDays = Math.max(0, Math.floor(input.warrantyDays ?? existing.warrantyDays));

    db.prepare(
      `UPDATE repairs
       SET customer_id = ?, mobile_brand = ?, mobile_model = ?, imei = ?, reported_issue = ?,
           diagnosis_notes = ?, status = ?, estimated_charges = ?, repair_charges = ?,
           estimated_completion_date = ?, warranty_days = ?, delivered_at = ?,
           updated_at = datetime('now', 'localtime')
       WHERE id = ?`
    ).run(
      input.customerId,
      input.mobileBrand.trim(),
      input.mobileModel.trim(),
      input.imei?.trim() || null,
      input.reportedIssue.trim(),
      input.diagnosisNotes?.trim() || null,
      input.status,
      estimatedCharges,
      input.repairCharges,
      input.estimatedCompletionDate?.trim() || null,
      warrantyDays,
      deliveredAt,
      id
    );

    if (existing.status !== input.status) {
      recordStatusHistory(db, id, existing.status, input.status, 'Updated via repair edit');
    }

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
  const tx = db.transaction(() => {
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

    if (existing.status !== status) {
      recordStatusHistory(db, id, existing.status, status, 'Status updated');
    }

    return getRepairById(db, id)!;
  });

  return tx();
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
          returnToSourceBatch(
            db,
            p.partId,
            p.sourceType,
            p.sourceBatchId,
            p.quantityUsed,
            p.unitCostAtUse
          );
          db.prepare(
            `INSERT INTO part_consumption
              (repair_id, part_id, source_type, source_batch_id, quantity_delta, unit_cost, total_cost, reason)
             VALUES (?, ?, ?, ?, ?, ?, ?, ?)`
          ).run(
            id,
            p.partId,
            p.sourceType,
            p.sourceBatchId,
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

    recordStatusHistory(db, id, existing.status, 'Cancelled', reason);

    return getRepairById(db, id)!;
  });

  return tx();
}

export function deleteRepair(db: Database.Database, id: number): void {
  const tx = db.transaction(() => {
    const existing = getRepairById(db, id);
    if (!existing) throw new Error('Repair not found.');

    // Return any consumed parts back to stock batches if not already cancelled/returned
    if (!existing.isCancelled && existing.parts && existing.parts.length > 0) {
      for (const p of existing.parts) {
        if (p.quantityUsed > 0) {
          returnToSourceBatch(
            db,
            p.partId,
            p.sourceType,
            p.sourceBatchId,
            p.quantityUsed,
            p.unitCostAtUse
          );
        }
      }
    }

    db.prepare(`DELETE FROM invoice_records WHERE repair_id = ?`).run(id);
    db.prepare(`DELETE FROM part_consumption WHERE repair_id = ?`).run(id);
    db.prepare(`DELETE FROM customer_payments WHERE repair_id = ?`).run(id);
    db.prepare(`DELETE FROM repair_parts WHERE repair_id = ?`).run(id);
    db.prepare(`DELETE FROM repair_status_history WHERE repair_id = ?`).run(id);
    db.prepare(`DELETE FROM repairs WHERE id = ?`).run(id);
  });

  tx();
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
        r.imei AS imei,
        r.reported_issue AS reportedIssue,
        r.diagnosis_notes AS diagnosisNotes,
        r.status,
        r.estimated_charges AS estimatedCharges,
        r.repair_charges AS repairCharges,
        r.parts_cost AS partsCost,
        r.paid_amount AS paidAmount,
        CASE WHEN r.is_cancelled = 1 THEN 0 ELSE MAX(0, r.repair_charges - r.paid_amount) END AS outstandingBalance,
        r.estimated_completion_date AS estimatedCompletionDate,
        r.warranty_days AS warrantyDays,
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
    .get(id) as
    | (Omit<Repair, 'isCancelled' | 'parts' | 'statusHistory' | 'payments'> & { isCancelled: number })
    | undefined;

  if (!row) return null;

  const parts = db
    .prepare(
      `SELECT
        rp.id,
        rp.part_id AS partId,
        sp.name AS partName,
        rp.source_type AS sourceType,
        rp.source_batch_id AS sourceBatchId,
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

  const statusHistory = db
    .prepare(
      `SELECT
        id,
        repair_id AS repairId,
        from_status AS fromStatus,
        to_status AS toStatus,
        notes,
        changed_at AS changedAt
       FROM repair_status_history
       WHERE repair_id = ?
       ORDER BY id ASC`
    )
    .all(id) as RepairStatusHistoryEntry[];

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
       WHERE cp.repair_id = ?
       ORDER BY cp.id DESC`
    )
    .all(id) as CustomerPayment[];

  return {
    ...row,
    isCancelled: Boolean(row.isCancelled),
    parts,
    statusHistory,
    payments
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
        r.imei AS imei,
        r.reported_issue AS reportedIssue,
        r.diagnosis_notes AS diagnosisNotes,
        r.status,
        r.estimated_charges AS estimatedCharges,
        r.repair_charges AS repairCharges,
        r.parts_cost AS partsCost,
        r.paid_amount AS paidAmount,
        CASE WHEN r.is_cancelled = 1 THEN 0 ELSE MAX(0, r.repair_charges - r.paid_amount) END AS outstandingBalance,
        r.estimated_completion_date AS estimatedCompletionDate,
        r.warranty_days AS warrantyDays,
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
         AND (? IS NULL OR c.name LIKE ? OR c.phone LIKE ? OR r.mobile_brand LIKE ? OR r.mobile_model LIKE ? OR r.repair_code LIKE ? OR r.imei LIKE ?)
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
      term,
      term
    ) as Array<Omit<Repair, 'isCancelled'> & { isCancelled: number }>;

  return rows.map((r) => ({ ...r, isCancelled: Boolean(r.isCancelled) }));
}
