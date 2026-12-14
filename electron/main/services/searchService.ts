import type Database from 'better-sqlite3';
import type { GlobalSearchResult } from '../../../src/shared/types';

export function globalSearch(db: Database.Database, query: string): GlobalSearchResult {
  const q = query.trim();
  if (!q) {
    return { repairs: [], customers: [], parts: [], donors: [] };
  }
  const term = `%${q}%`;

  const repairs = db
    .prepare(
      `SELECT r.id, r.repair_code AS repairCode,
              r.mobile_brand || ' ' || r.mobile_model AS title,
              c.name || ' • ' || r.status AS subtitle
       FROM repairs r
       JOIN customers c ON c.id = r.customer_id
       WHERE r.repair_code LIKE ? OR c.name LIKE ? OR c.phone LIKE ?
          OR r.mobile_brand LIKE ? OR r.mobile_model LIKE ? OR r.reported_issue LIKE ? OR r.imei LIKE ?
       ORDER BY r.id DESC
       LIMIT 6`
    )
    .all(term, term, term, term, term, term, term) as GlobalSearchResult['repairs'];

  const customers = db
    .prepare(
      `SELECT c.id, c.name, c.phone,
              COALESCE(SUM(CASE WHEN r.is_cancelled = 0 AND r.repair_charges > r.paid_amount
                THEN r.repair_charges - r.paid_amount ELSE 0 END), 0) AS outstandingBalance
       FROM customers c
       LEFT JOIN repairs r ON r.customer_id = c.id
       WHERE c.name LIKE ? OR c.phone LIKE ?
       GROUP BY c.id
       ORDER BY c.name COLLATE NOCASE ASC
       LIMIT 6`
    )
    .all(term, term) as GlobalSearchResult['customers'];

  const parts = db
    .prepare(
      `SELECT id, name, category, quantity_available AS quantityAvailable
       FROM spare_parts
       WHERE name LIKE ? OR category LIKE ? OR compatible_model LIKE ?
       ORDER BY name COLLATE NOCASE ASC
       LIMIT 6`
    )
    .all(term, term, term) as GlobalSearchResult['parts'];

  const donors = db
    .prepare(
      `SELECT id, donor_code AS donorCode,
              mobile_brand || ' ' || mobile_model AS device,
              imei_or_serial AS imeiOrSerial
       FROM donor_phones
       WHERE donor_code LIKE ? OR mobile_brand LIKE ? OR mobile_model LIKE ? OR imei_or_serial LIKE ?
       ORDER BY id DESC
       LIMIT 5`
    )
    .all(term, term, term, term) as GlobalSearchResult['donors'];

  return { repairs, customers, parts, donors };
}
