import type Database from 'better-sqlite3';
import type {
  DonorPhone,
  PartBatch,
  PartConsumption,
  PartPurchase,
  RecoveredCondition,
  RecoveredPart,
  SparePart,
  StockAdjustment,
  StockMovement
} from '../../../src/shared/types';

export interface CreateSparePartInput {
  name: string;
  category: string;
  compatibleModel?: string | null;
  minStockThreshold?: number;
  initialQuantity?: number;
  initialUnitCost?: number;
}

export interface RecordPurchaseInput {
  partId: number;
  quantity: number;
  unitCost: number;
  supplier?: string | null;
  purchaseReference?: string | null;
  purchaseDate: string;
  notes?: string | null;
}

export interface CreateDonorPhoneInput {
  mobileBrand: string;
  mobileModel: string;
  imeiOrSerial?: string | null;
  acquisitionDate: string;
  acquisitionSource?: string | null;
  acquisitionCost: number;
  notes?: string | null;
}

export interface RecoverPartInput {
  donorPhoneId: number;
  partId: number;
  quantityRecovered: number;
  conditionStatus: RecoveredCondition;
  assignedUnitCost: number;
  dateRecovered: string;
  notes?: string | null;
}

export function createSparePart(db: Database.Database, input: CreateSparePartInput): SparePart {
  const name = input.name.trim();
  if (!name) throw new Error('Part name is required.');
  const category = input.category.trim() || 'General';
  const compatibleModel = input.compatibleModel?.trim() || null;
  const minThreshold = Math.max(0, Math.floor(input.minStockThreshold ?? 2));
  const initQty = Math.max(0, Math.floor(input.initialQuantity ?? 0));
  const initCost = Math.max(0, input.initialUnitCost ?? 0);

  const tx = db.transaction(() => {
    const res = db
      .prepare(
        `INSERT INTO spare_parts
          (name, category, compatible_model, quantity_available, min_stock_threshold, last_purchase_cost, avg_unit_cost)
         VALUES (?, ?, ?, ?, ?, ?, ?)`
      )
      .run(name, category, compatibleModel, initQty, minThreshold, initCost, initCost);

    const partId = Number(res.lastInsertRowid);
    if (initQty > 0) {
      db.prepare(
        `INSERT INTO part_purchases (part_id, quantity, quantity_remaining, unit_cost, total_cost, supplier, purchase_reference, purchase_date, notes)
         VALUES (?, ?, ?, ?, ?, NULL, 'OPENING', date('now', 'localtime'), ?)`
      ).run(partId, initQty, initQty, initCost, initQty * initCost, 'Opening stock');
    }
    return getSparePartById(db, partId)!;
  });

  return tx();
}

export function updateSparePart(
  db: Database.Database,
  id: number,
  input: Omit<CreateSparePartInput, 'initialQuantity' | 'initialUnitCost'>
): SparePart {
  const name = input.name.trim();
  if (!name) throw new Error('Part name is required.');
  const category = input.category.trim() || 'General';
  const compatibleModel = input.compatibleModel?.trim() || null;
  const minThreshold = Math.max(0, Math.floor(input.minStockThreshold ?? 2));

  const res = db
    .prepare(
      `UPDATE spare_parts
       SET name = ?, category = ?, compatible_model = ?, min_stock_threshold = ?,
           updated_at = datetime('now', 'localtime')
       WHERE id = ?`
    )
    .run(name, category, compatibleModel, minThreshold, id);

  if (res.changes === 0) throw new Error('Spare part not found.');
  return getSparePartById(db, id)!;
}

export function deleteSparePart(db: Database.Database, id: number): void {
  const tx = db.transaction(() => {
    const usedInRepairs = db
      .prepare(`SELECT COUNT(*) AS cnt FROM repair_parts WHERE part_id = ?`)
      .get(id) as { cnt: number };
    if (usedInRepairs.cnt > 0) {
      throw new Error('Cannot delete a spare part that is attached to existing repairs.');
    }
    const usedInConsumption = db
      .prepare(`SELECT COUNT(*) AS cnt FROM part_consumption WHERE part_id = ?`)
      .get(id) as { cnt: number };
    if (usedInConsumption.cnt > 0) {
      throw new Error('Cannot delete a spare part with repair consumption history.');
    }
    const recoveredCount = db
      .prepare(`SELECT COUNT(*) AS cnt FROM recovered_parts WHERE part_id = ?`)
      .get(id) as { cnt: number };
    if (recoveredCount.cnt > 0) {
      throw new Error('Cannot delete a spare part linked to recovered donor components.');
    }
    db.prepare(`DELETE FROM stock_adjustments WHERE part_id = ?`).run(id);
    db.prepare(`DELETE FROM part_purchases WHERE part_id = ?`).run(id);
    const res = db.prepare(`DELETE FROM spare_parts WHERE id = ?`).run(id);
    if (res.changes === 0) throw new Error('Spare part not found.');
  });
  tx();
}

export function deleteDonorPhone(db: Database.Database, id: number): void {
  const tx = db.transaction(() => {
    const recRows = db
      .prepare(
        `SELECT id, part_id AS partId, quantity_recovered AS qtyRec,
                quantity_remaining AS qtyRem, condition_status AS cond
         FROM recovered_parts WHERE donor_phone_id = ?`
      )
      .all(id) as Array<{
      id: number;
      partId: number;
      qtyRec: number;
      qtyRem: number;
      cond: string;
    }>;

    for (const r of recRows) {
      if (r.cond !== 'Faulty' && r.qtyRem < r.qtyRec) {
        throw new Error('Cannot delete donor phone because some recovered parts were already used in repairs.');
      }
    }

    for (const r of recRows) {
      if (r.cond !== 'Faulty' && r.qtyRem > 0) {
        db.prepare(
          `UPDATE spare_parts
           SET quantity_available = MAX(0, quantity_available - ?),
               updated_at = datetime('now', 'localtime')
           WHERE id = ?`
        ).run(r.qtyRem, r.partId);
      }
    }

    db.prepare(`DELETE FROM recovered_parts WHERE donor_phone_id = ?`).run(id);
    const res = db.prepare(`DELETE FROM donor_phones WHERE id = ?`).run(id);
    if (res.changes === 0) throw new Error('Donor phone not found.');
  });
  tx();
}

const SPARE_PART_SELECT = `
  SELECT
    sp.id,
    sp.name,
    sp.category,
    sp.compatible_model AS compatibleModel,
    sp.quantity_available AS quantityAvailable,
    COALESCE((SELECT SUM(pp.quantity_remaining) FROM part_purchases pp WHERE pp.part_id = sp.id), 0) AS purchasedQuantity,
    COALESCE((SELECT SUM(rp.quantity_remaining) FROM recovered_parts rp WHERE rp.part_id = sp.id AND rp.condition_status != 'Faulty'), 0) AS recoveredQuantity,
    sp.min_stock_threshold AS minStockThreshold,
    sp.last_purchase_cost AS lastPurchaseCost,
    sp.avg_unit_cost AS avgUnitCost,
    COALESCE((
      SELECT SUM(pp.quantity_remaining * pp.unit_cost) / NULLIF(SUM(pp.quantity_remaining), 0)
      FROM part_purchases pp WHERE pp.part_id = sp.id AND pp.quantity_remaining > 0
    ), 0) AS purchasedAvgCost,
    COALESCE((
      SELECT SUM(rp.quantity_remaining * rp.assigned_unit_cost) / NULLIF(SUM(rp.quantity_remaining), 0)
      FROM recovered_parts rp WHERE rp.part_id = sp.id AND rp.quantity_remaining > 0 AND rp.condition_status != 'Faulty'
    ), 0) AS recoveredAvgCost,
    sp.created_at AS createdAt,
    sp.updated_at AS updatedAt
  FROM spare_parts sp
`;

export function getSparePartById(db: Database.Database, id: number): SparePart | null {
  const row = db.prepare(`${SPARE_PART_SELECT} WHERE sp.id = ?`).get(id) as SparePart | undefined;
  return row ?? null;
}

export function listSpareParts(db: Database.Database, search?: string): SparePart[] {
  const term = search?.trim() ? `%${search.trim()}%` : null;
  return db
    .prepare(
      `${SPARE_PART_SELECT}
       WHERE (? IS NULL OR sp.name LIKE ? OR sp.category LIKE ? OR sp.compatible_model LIKE ?)
       ORDER BY sp.name COLLATE NOCASE ASC`
    )
    .all(term, term, term, term) as SparePart[];
}

export function listPartBatches(db: Database.Database, partId: number): PartBatch[] {
  const purchased = db
    .prepare(
      `SELECT
        'purchased' AS sourceType,
        id AS batchId,
        COALESCE(purchase_reference, supplier, 'Purchased Batch #' || id) AS label,
        quantity_remaining AS quantityRemaining,
        unit_cost AS unitCost,
        purchase_date AS date
       FROM part_purchases
       WHERE part_id = ? AND quantity_remaining > 0
       ORDER BY purchase_date ASC, id ASC`
    )
    .all(partId) as PartBatch[];

  const recovered = db
    .prepare(
      `SELECT
        'recovered' AS sourceType,
        rp.id AS batchId,
        dp.donor_code || ' (' || dp.mobile_brand || ' ' || dp.mobile_model || ')' AS label,
        rp.quantity_remaining AS quantityRemaining,
        rp.assigned_unit_cost AS unitCost,
        rp.date_recovered AS date,
        rp.condition_status AS conditionStatus,
        dp.donor_code AS donorCode
       FROM recovered_parts rp
       JOIN donor_phones dp ON dp.id = rp.donor_phone_id
       WHERE rp.part_id = ? AND rp.quantity_remaining > 0 AND rp.condition_status != 'Faulty'
       ORDER BY rp.date_recovered ASC, rp.id ASC`
    )
    .all(partId) as PartBatch[];

  return [...purchased, ...recovered];
}

export function recordPartPurchase(db: Database.Database, input: RecordPurchaseInput): PartPurchase {
  const qty = Math.floor(input.quantity);
  if (qty <= 0) throw new Error('Purchase quantity must be greater than zero.');
  if (input.unitCost < 0) throw new Error('Unit cost cannot be negative.');

  const tx = db.transaction(() => {
    const part = getSparePartById(db, input.partId);
    if (!part) throw new Error('Spare part not found.');

    const totalCost = qty * input.unitCost;
    const newQty = part.quantityAvailable + qty;
    const newAvg =
      newQty > 0
        ? (part.quantityAvailable * part.avgUnitCost + totalCost) / newQty
        : input.unitCost;

    db.prepare(
      `UPDATE spare_parts
       SET quantity_available = ?,
           last_purchase_cost = ?,
           avg_unit_cost = ?,
           updated_at = datetime('now', 'localtime')
       WHERE id = ?`
    ).run(newQty, input.unitCost, newAvg, part.id);

    const info = db
      .prepare(
        `INSERT INTO part_purchases
          (part_id, quantity, quantity_remaining, unit_cost, total_cost, supplier, purchase_reference, purchase_date, notes)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`
      )
      .run(
        part.id,
        qty,
        qty,
        input.unitCost,
        totalCost,
        input.supplier?.trim() || null,
        input.purchaseReference?.trim() || null,
        input.purchaseDate,
        input.notes?.trim() || null
      );

    return db
      .prepare(
        `SELECT
          pp.id,
          pp.part_id AS partId,
          sp.name AS partName,
          pp.quantity,
          pp.quantity_remaining AS quantityRemaining,
          pp.unit_cost AS unitCost,
          pp.total_cost AS totalCost,
          pp.supplier,
          pp.purchase_reference AS purchaseReference,
          pp.purchase_date AS purchaseDate,
          pp.notes,
          pp.created_at AS createdAt
         FROM part_purchases pp
         JOIN spare_parts sp ON sp.id = pp.part_id
         WHERE pp.id = ?`
      )
      .get(Number(info.lastInsertRowid)) as PartPurchase;
  });

  return tx();
}

export function createDonorPhone(db: Database.Database, input: CreateDonorPhoneInput): DonorPhone {
  if (!input.mobileBrand.trim() || !input.mobileModel.trim()) {
    throw new Error('Donor phone brand and model are required.');
  }
  if (input.acquisitionCost < 0) {
    throw new Error('Acquisition cost cannot be negative.');
  }

  const nextRow = db
    .prepare(`SELECT COALESCE(MAX(id), 0) + 1 AS nextId FROM donor_phones`)
    .get() as { nextId: number };
  const donorCode = `DON-${String(nextRow.nextId).padStart(4, '0')}`;

  const info = db
    .prepare(
      `INSERT INTO donor_phones
        (donor_code, mobile_brand, mobile_model, imei_or_serial, acquisition_date, acquisition_source, acquisition_cost, notes)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?)`
    )
    .run(
      donorCode,
      input.mobileBrand.trim(),
      input.mobileModel.trim(),
      input.imeiOrSerial?.trim() || null,
      input.acquisitionDate,
      input.acquisitionSource?.trim() || null,
      input.acquisitionCost,
      input.notes?.trim() || null
    );

  return listDonorPhones(db).find((d) => d.id === Number(info.lastInsertRowid))!;
}

export function listDonorPhones(db: Database.Database): DonorPhone[] {
  return db
    .prepare(
      `SELECT
        dp.id,
        dp.donor_code AS donorCode,
        dp.mobile_brand AS mobileBrand,
        dp.mobile_model AS mobileModel,
        dp.imei_or_serial AS imeiOrSerial,
        dp.acquisition_date AS acquisitionDate,
        dp.acquisition_source AS acquisitionSource,
        dp.acquisition_cost AS acquisitionCost,
        COALESCE((SELECT SUM(rp.total_allocated_cost) FROM recovered_parts rp WHERE rp.donor_phone_id = dp.id), 0) AS allocatedCost,
        COALESCE((SELECT SUM(rp.quantity_recovered) FROM recovered_parts rp WHERE rp.donor_phone_id = dp.id), 0) AS recoveredCount,
        dp.notes,
        dp.created_at AS createdAt
       FROM donor_phones dp
       ORDER BY dp.id DESC`
    )
    .all() as DonorPhone[];
}

export function recoverComponentFromDonor(
  db: Database.Database,
  input: RecoverPartInput
): RecoveredPart {
  const qty = Math.floor(input.quantityRecovered);
  if (qty <= 0) throw new Error('Recovered quantity must be greater than zero.');
  if (input.assignedUnitCost < 0) throw new Error('Assigned unit cost cannot be negative.');

  const tx = db.transaction(() => {
    const donor = db
      .prepare(`SELECT id FROM donor_phones WHERE id = ?`)
      .get(input.donorPhoneId) as { id: number } | undefined;
    if (!donor) throw new Error('Donor phone not found.');

    const part = getSparePartById(db, input.partId);
    if (!part) throw new Error('Spare part not found.');

    const isUsable = input.conditionStatus !== 'Faulty';
    const usableQty = isUsable ? qty : 0;
    const totalAllocated = qty * input.assignedUnitCost;

    if (isUsable) {
      const nextQty = part.quantityAvailable + usableQty;
      const nextAvg =
        nextQty > 0
          ? (part.quantityAvailable * part.avgUnitCost + usableQty * input.assignedUnitCost) /
            nextQty
          : input.assignedUnitCost;

      db.prepare(
        `UPDATE spare_parts
         SET quantity_available = ?, avg_unit_cost = ?, updated_at = datetime('now', 'localtime')
         WHERE id = ?`
      ).run(nextQty, nextAvg, part.id);
    }

    const info = db
      .prepare(
        `INSERT INTO recovered_parts
          (donor_phone_id, part_id, quantity_recovered, quantity_remaining, condition_status,
           assigned_unit_cost, total_allocated_cost, date_recovered, notes)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`
      )
      .run(
        input.donorPhoneId,
        input.partId,
        qty,
        usableQty,
        input.conditionStatus,
        input.assignedUnitCost,
        totalAllocated,
        input.dateRecovered,
        input.notes?.trim() || null
      );

    return listRecoveredParts(db).find((r) => r.id === Number(info.lastInsertRowid))!;
  });

  return tx();
}

export function listRecoveredParts(
  db: Database.Database,
  donorPhoneId?: number
): RecoveredPart[] {
  return db
    .prepare(
      `SELECT
        rp.id,
        rp.donor_phone_id AS donorPhoneId,
        dp.donor_code AS donorCode,
        dp.mobile_brand || ' ' || dp.mobile_model AS donorDevice,
        rp.part_id AS partId,
        sp.name AS partName,
        rp.quantity_recovered AS quantityRecovered,
        rp.quantity_remaining AS quantityRemaining,
        rp.condition_status AS conditionStatus,
        rp.assigned_unit_cost AS assignedUnitCost,
        rp.total_allocated_cost AS totalAllocatedCost,
        rp.date_recovered AS dateRecovered,
        rp.notes,
        rp.created_at AS createdAt
       FROM recovered_parts rp
       JOIN donor_phones dp ON dp.id = rp.donor_phone_id
       JOIN spare_parts sp ON sp.id = rp.part_id
       WHERE (? IS NULL OR rp.donor_phone_id = ?)
       ORDER BY rp.id DESC`
    )
    .all(donorPhoneId ?? null, donorPhoneId ?? null) as RecoveredPart[];
}

export function adjustSparePartStock(
  db: Database.Database,
  partId: number,
  quantityDelta: number,
  reason: string
): SparePart {
  const cleanReason = reason.trim();
  if (!cleanReason) throw new Error('A reason is required for stock adjustments.');
  const delta = Math.trunc(quantityDelta);
  if (delta === 0) throw new Error('Adjustment quantity cannot be zero.');

  const tx = db.transaction(() => {
    const part = getSparePartById(db, partId);
    if (!part) throw new Error('Spare part not found.');

    const nextQty = part.quantityAvailable + delta;
    if (nextQty < 0) {
      throw new Error(
        `Stock cannot become negative (available: ${part.quantityAvailable}, adjustment: ${delta}).`
      );
    }

    // Also keep batch quantities aligned when adjusting downward/upward
    if (delta < 0) {
      let remainingToDeduct = Math.abs(delta);
      const purBatches = db
        .prepare(
          `SELECT id, quantity_remaining AS rem FROM part_purchases WHERE part_id = ? AND quantity_remaining > 0 ORDER BY id ASC`
        )
        .all(partId) as Array<{ id: number; rem: number }>;
      for (const b of purBatches) {
        if (remainingToDeduct <= 0) break;
        const take = Math.min(b.rem, remainingToDeduct);
        db.prepare(`UPDATE part_purchases SET quantity_remaining = quantity_remaining - ? WHERE id = ?`).run(take, b.id);
        remainingToDeduct -= take;
      }
      if (remainingToDeduct > 0) {
        const recBatches = db
          .prepare(
            `SELECT id, quantity_remaining AS rem FROM recovered_parts WHERE part_id = ? AND quantity_remaining > 0 AND condition_status != 'Faulty' ORDER BY id ASC`
          )
          .all(partId) as Array<{ id: number; rem: number }>;
        for (const b of recBatches) {
          if (remainingToDeduct <= 0) break;
          const take = Math.min(b.rem, remainingToDeduct);
          db.prepare(`UPDATE recovered_parts SET quantity_remaining = quantity_remaining - ? WHERE id = ?`).run(take, b.id);
          remainingToDeduct -= take;
        }
      }
    } else {
      // Positive manual adjustment creates a traceable zero-cost/avg-cost batch entry or tops up latest purchase
      db.prepare(
        `INSERT INTO part_purchases (part_id, quantity, quantity_remaining, unit_cost, total_cost, supplier, purchase_reference, purchase_date, notes)
         VALUES (?, ?, ?, ?, 0, NULL, 'ADJUSTMENT', date('now', 'localtime'), ?)`
      ).run(partId, delta, delta, part.avgUnitCost, cleanReason);
    }

    db.prepare(
      `UPDATE spare_parts
       SET quantity_available = ?, updated_at = datetime('now', 'localtime')
       WHERE id = ?`
    ).run(nextQty, partId);

    db.prepare(
      `INSERT INTO stock_adjustments (part_id, quantity_delta, reason) VALUES (?, ?, ?)`
    ).run(partId, delta, cleanReason);

    return getSparePartById(db, partId)!;
  });

  return tx();
}

export function listPartPurchases(db: Database.Database, limit = 150): PartPurchase[] {
  return db
    .prepare(
      `SELECT
        pp.id,
        pp.part_id AS partId,
        sp.name AS partName,
        pp.quantity,
        pp.quantity_remaining AS quantityRemaining,
        pp.unit_cost AS unitCost,
        pp.total_cost AS totalCost,
        pp.supplier,
        pp.purchase_reference AS purchaseReference,
        pp.purchase_date AS purchaseDate,
        pp.notes,
        pp.created_at AS createdAt
       FROM part_purchases pp
       JOIN spare_parts sp ON sp.id = pp.part_id
       ORDER BY pp.purchase_date DESC, pp.id DESC
       LIMIT ?`
    )
    .all(limit) as PartPurchase[];
}

export function listPartConsumption(db: Database.Database, limit = 150): PartConsumption[] {
  return db
    .prepare(
      `SELECT
        pc.id,
        pc.repair_id AS repairId,
        r.repair_code AS repairCode,
        pc.part_id AS partId,
        sp.name AS partName,
        pc.source_type AS sourceType,
        pc.source_batch_id AS sourceBatchId,
        pc.quantity_delta AS quantityDelta,
        pc.unit_cost AS unitCost,
        pc.total_cost AS totalCost,
        pc.reason,
        pc.created_at AS createdAt
       FROM part_consumption pc
       JOIN spare_parts sp ON sp.id = pc.part_id
       JOIN repairs r ON r.id = pc.repair_id
       ORDER BY pc.id DESC
       LIMIT ?`
    )
    .all(limit) as PartConsumption[];
}

export function listStockAdjustments(db: Database.Database, limit = 150): StockAdjustment[] {
  return db
    .prepare(
      `SELECT
        sa.id,
        sa.part_id AS partId,
        sp.name AS partName,
        sa.quantity_delta AS quantityDelta,
        sa.reason,
        sa.created_at AS createdAt
       FROM stock_adjustments sa
       JOIN spare_parts sp ON sp.id = sa.part_id
       ORDER BY sa.id DESC
       LIMIT ?`
    )
    .all(limit) as StockAdjustment[];
}

export function listStockMovements(db: Database.Database, limit = 100): StockMovement[] {
  return db
    .prepare(
      `SELECT * FROM (
        SELECT
          'pur-' || pp.id AS id,
          'purchase' AS movementType,
          'purchased' AS sourceType,
          pp.part_id AS partId,
          sp.name AS partName,
          pp.quantity AS quantityDelta,
          pp.unit_cost AS unitCost,
          COALESCE(pp.purchase_reference, pp.supplier, 'Purchase #' || pp.id) AS reference,
          pp.notes AS notes,
          pp.created_at AS createdAt
        FROM part_purchases pp
        JOIN spare_parts sp ON sp.id = pp.part_id

        UNION ALL

        SELECT
          'rec-' || rp.id AS id,
          'recovery' AS movementType,
          'recovered' AS sourceType,
          rp.part_id AS partId,
          sp.name AS partName,
          CASE WHEN rp.condition_status = 'Faulty' THEN 0 ELSE rp.quantity_recovered END AS quantityDelta,
          rp.assigned_unit_cost AS unitCost,
          dp.donor_code || ' (' || rp.condition_status || ')' AS reference,
          rp.notes AS notes,
          rp.created_at AS createdAt
        FROM recovered_parts rp
        JOIN donor_phones dp ON dp.id = rp.donor_phone_id
        JOIN spare_parts sp ON sp.id = rp.part_id

        UNION ALL

        SELECT
          'con-' || pc.id AS id,
          'consumption' AS movementType,
          pc.source_type AS sourceType,
          pc.part_id AS partId,
          sp.name AS partName,
          -pc.quantity_delta AS quantityDelta,
          pc.unit_cost AS unitCost,
          r.repair_code AS reference,
          pc.reason AS notes,
          pc.created_at AS createdAt
        FROM part_consumption pc
        JOIN repairs r ON r.id = pc.repair_id
        JOIN spare_parts sp ON sp.id = pc.part_id

        UNION ALL

        SELECT
          'adj-' || sa.id AS id,
          'adjustment' AS movementType,
          NULL AS sourceType,
          sa.part_id AS partId,
          sp.name AS partName,
          sa.quantity_delta AS quantityDelta,
          0 AS unitCost,
          'Manual Adjustment' AS reference,
          sa.reason AS notes,
          sa.created_at AS createdAt
        FROM stock_adjustments sa
        JOIN spare_parts sp ON sp.id = sa.part_id
      )
      ORDER BY createdAt DESC, id DESC
      LIMIT ?`
    )
    .all(limit) as StockMovement[];
}
