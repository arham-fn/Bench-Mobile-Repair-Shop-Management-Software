import type Database from 'better-sqlite3';
import type {
  PartConsumption,
  PartPurchase,
  SparePart,
  StockAdjustment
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
  purchaseDate: string;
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
        `INSERT INTO part_purchases (part_id, quantity, unit_cost, total_cost, supplier, purchase_date, notes)
         VALUES (?, ?, ?, ?, ?, date('now', 'localtime'), ?)`
      ).run(partId, initQty, initCost, initQty * initCost, null, 'Opening stock');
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

export function getSparePartById(db: Database.Database, id: number): SparePart | null {
  const row = db
    .prepare(
      `SELECT
        id,
        name,
        category,
        compatible_model AS compatibleModel,
        quantity_available AS quantityAvailable,
        min_stock_threshold AS minStockThreshold,
        last_purchase_cost AS lastPurchaseCost,
        avg_unit_cost AS avgUnitCost,
        created_at AS createdAt,
        updated_at AS updatedAt
       FROM spare_parts WHERE id = ?`
    )
    .get(id) as SparePart | undefined;
  return row ?? null;
}

export function listSpareParts(db: Database.Database, search?: string): SparePart[] {
  const term = search?.trim() ? `%${search.trim()}%` : null;
  return db
    .prepare(
      `SELECT
        id,
        name,
        category,
        compatible_model AS compatibleModel,
        quantity_available AS quantityAvailable,
        min_stock_threshold AS minStockThreshold,
        last_purchase_cost AS lastPurchaseCost,
        avg_unit_cost AS avgUnitCost,
        created_at AS createdAt,
        updated_at AS updatedAt
       FROM spare_parts
       WHERE (? IS NULL OR name LIKE ? OR category LIKE ? OR compatible_model LIKE ?)
       ORDER BY name COLLATE NOCASE ASC`
    )
    .all(term, term, term, term) as SparePart[];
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
        `INSERT INTO part_purchases (part_id, quantity, unit_cost, total_cost, supplier, purchase_date, notes)
         VALUES (?, ?, ?, ?, ?, ?, ?)`
      )
      .run(
        part.id,
        qty,
        input.unitCost,
        totalCost,
        input.supplier?.trim() || null,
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
          pp.unit_cost AS unitCost,
          pp.total_cost AS totalCost,
          pp.supplier,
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

export function listPartPurchases(db: Database.Database, limit = 100): PartPurchase[] {
  return db
    .prepare(
      `SELECT
        pp.id,
        pp.part_id AS partId,
        sp.name AS partName,
        pp.quantity,
        pp.unit_cost AS unitCost,
        pp.total_cost AS totalCost,
        pp.supplier,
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

export function listPartConsumption(db: Database.Database, limit = 100): PartConsumption[] {
  return db
    .prepare(
      `SELECT
        pc.id,
        pc.repair_id AS repairId,
        r.repair_code AS repairCode,
        pc.part_id AS partId,
        sp.name AS partName,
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

export function listStockAdjustments(db: Database.Database, limit = 100): StockAdjustment[] {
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
