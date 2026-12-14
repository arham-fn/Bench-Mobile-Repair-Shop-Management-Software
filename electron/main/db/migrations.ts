import type Database from 'better-sqlite3';

interface MigrationOptions {
  defaultBackupDir: string;
}

interface Migration {
  version: number;
  name: string;
  up: (db: Database.Database, options: MigrationOptions) => void;
}

const MIGRATIONS: Migration[] = [
  {
    version: 1,
    name: 'initial_schema',
    up: (db, options) => {
      db.exec(`
        CREATE TABLE IF NOT EXISTS customers (
          id INTEGER PRIMARY KEY AUTOINCREMENT,
          name TEXT NOT NULL,
          phone TEXT,
          created_at TEXT NOT NULL DEFAULT (datetime('now', 'localtime')),
          updated_at TEXT NOT NULL DEFAULT (datetime('now', 'localtime'))
        );

        CREATE INDEX IF NOT EXISTS idx_customers_phone ON customers(phone);
        CREATE INDEX IF NOT EXISTS idx_customers_name ON customers(name);

        CREATE TABLE IF NOT EXISTS spare_parts (
          id INTEGER PRIMARY KEY AUTOINCREMENT,
          name TEXT NOT NULL,
          category TEXT NOT NULL DEFAULT 'General',
          compatible_model TEXT,
          quantity_available INTEGER NOT NULL DEFAULT 0 CHECK (quantity_available >= 0),
          min_stock_threshold INTEGER NOT NULL DEFAULT 2 CHECK (min_stock_threshold >= 0),
          last_purchase_cost REAL NOT NULL DEFAULT 0 CHECK (last_purchase_cost >= 0),
          avg_unit_cost REAL NOT NULL DEFAULT 0 CHECK (avg_unit_cost >= 0),
          created_at TEXT NOT NULL DEFAULT (datetime('now', 'localtime')),
          updated_at TEXT NOT NULL DEFAULT (datetime('now', 'localtime'))
        );

        CREATE INDEX IF NOT EXISTS idx_spare_parts_name ON spare_parts(name);

        CREATE TABLE IF NOT EXISTS part_purchases (
          id INTEGER PRIMARY KEY AUTOINCREMENT,
          part_id INTEGER NOT NULL REFERENCES spare_parts(id) ON DELETE RESTRICT,
          quantity INTEGER NOT NULL CHECK (quantity > 0),
          unit_cost REAL NOT NULL CHECK (unit_cost >= 0),
          total_cost REAL NOT NULL CHECK (total_cost >= 0),
          supplier TEXT,
          purchase_date TEXT NOT NULL,
          notes TEXT,
          created_at TEXT NOT NULL DEFAULT (datetime('now', 'localtime'))
        );

        CREATE INDEX IF NOT EXISTS idx_part_purchases_part_id ON part_purchases(part_id);
        CREATE INDEX IF NOT EXISTS idx_part_purchases_date ON part_purchases(purchase_date);

        CREATE TABLE IF NOT EXISTS repairs (
          id INTEGER PRIMARY KEY AUTOINCREMENT,
          repair_code TEXT NOT NULL UNIQUE,
          customer_id INTEGER NOT NULL REFERENCES customers(id) ON DELETE RESTRICT,
          mobile_brand TEXT NOT NULL,
          mobile_model TEXT NOT NULL,
          reported_issue TEXT NOT NULL,
          diagnosis_notes TEXT,
          status TEXT NOT NULL CHECK (status IN (
            'Received',
            'Diagnosing',
            'Waiting for Parts',
            'Repairing',
            'Ready for Delivery',
            'Delivered'
          )),
          repair_charges REAL NOT NULL DEFAULT 0 CHECK (repair_charges >= 0),
          parts_cost REAL NOT NULL DEFAULT 0 CHECK (parts_cost >= 0),
          paid_amount REAL NOT NULL DEFAULT 0 CHECK (paid_amount >= 0),
          is_cancelled INTEGER NOT NULL DEFAULT 0 CHECK (is_cancelled IN (0, 1)),
          cancelled_at TEXT,
          cancel_reason TEXT,
          delivered_at TEXT,
          created_at TEXT NOT NULL DEFAULT (datetime('now', 'localtime')),
          updated_at TEXT NOT NULL DEFAULT (datetime('now', 'localtime'))
        );

        CREATE INDEX IF NOT EXISTS idx_repairs_customer_id ON repairs(customer_id);
        CREATE INDEX IF NOT EXISTS idx_repairs_status ON repairs(status);
        CREATE INDEX IF NOT EXISTS idx_repairs_delivered_at ON repairs(delivered_at);
        CREATE INDEX IF NOT EXISTS idx_repairs_created_at ON repairs(created_at);

        CREATE TABLE IF NOT EXISTS repair_parts (
          id INTEGER PRIMARY KEY AUTOINCREMENT,
          repair_id INTEGER NOT NULL REFERENCES repairs(id) ON DELETE CASCADE,
          part_id INTEGER NOT NULL REFERENCES spare_parts(id) ON DELETE RESTRICT,
          quantity_required INTEGER NOT NULL DEFAULT 0 CHECK (quantity_required >= 0),
          quantity_used INTEGER NOT NULL DEFAULT 0 CHECK (quantity_used >= 0),
          unit_cost_at_use REAL NOT NULL DEFAULT 0 CHECK (unit_cost_at_use >= 0),
          total_cost REAL NOT NULL DEFAULT 0 CHECK (total_cost >= 0),
          created_at TEXT NOT NULL DEFAULT (datetime('now', 'localtime')),
          updated_at TEXT NOT NULL DEFAULT (datetime('now', 'localtime')),
          UNIQUE(repair_id, part_id)
        );

        CREATE INDEX IF NOT EXISTS idx_repair_parts_repair_id ON repair_parts(repair_id);

        CREATE TABLE IF NOT EXISTS part_consumption (
          id INTEGER PRIMARY KEY AUTOINCREMENT,
          repair_id INTEGER NOT NULL REFERENCES repairs(id) ON DELETE RESTRICT,
          part_id INTEGER NOT NULL REFERENCES spare_parts(id) ON DELETE RESTRICT,
          quantity_delta INTEGER NOT NULL,
          unit_cost REAL NOT NULL CHECK (unit_cost >= 0),
          total_cost REAL NOT NULL,
          reason TEXT NOT NULL,
          created_at TEXT NOT NULL DEFAULT (datetime('now', 'localtime'))
        );

        CREATE INDEX IF NOT EXISTS idx_part_consumption_repair_id ON part_consumption(repair_id);
        CREATE INDEX IF NOT EXISTS idx_part_consumption_part_id ON part_consumption(part_id);

        CREATE TABLE IF NOT EXISTS stock_adjustments (
          id INTEGER PRIMARY KEY AUTOINCREMENT,
          part_id INTEGER NOT NULL REFERENCES spare_parts(id) ON DELETE RESTRICT,
          quantity_delta INTEGER NOT NULL,
          reason TEXT NOT NULL,
          created_at TEXT NOT NULL DEFAULT (datetime('now', 'localtime'))
        );

        CREATE INDEX IF NOT EXISTS idx_stock_adjustments_part_id ON stock_adjustments(part_id);

        CREATE TABLE IF NOT EXISTS customer_payments (
          id INTEGER PRIMARY KEY AUTOINCREMENT,
          customer_id INTEGER NOT NULL REFERENCES customers(id) ON DELETE RESTRICT,
          repair_id INTEGER REFERENCES repairs(id) ON DELETE RESTRICT,
          amount REAL NOT NULL CHECK (amount >= 0),
          payment_type TEXT NOT NULL CHECK (payment_type IN ('payment', 'refund_reversal')),
          payment_date TEXT NOT NULL,
          notes TEXT,
          created_at TEXT NOT NULL DEFAULT (datetime('now', 'localtime'))
        );

        CREATE INDEX IF NOT EXISTS idx_customer_payments_customer_id ON customer_payments(customer_id);
        CREATE INDEX IF NOT EXISTS idx_customer_payments_repair_id ON customer_payments(repair_id);
        CREATE INDEX IF NOT EXISTS idx_customer_payments_date ON customer_payments(payment_date);

        CREATE TABLE IF NOT EXISTS expenses (
          id INTEGER PRIMARY KEY AUTOINCREMENT,
          description TEXT NOT NULL,
          category TEXT NOT NULL CHECK (category IN (
            'Rent',
            'Electricity',
            'Salaries',
            'Transportation',
            'Shop Supplies',
            'Miscellaneous'
          )),
          amount REAL NOT NULL CHECK (amount >= 0),
          expense_date TEXT NOT NULL,
          notes TEXT,
          is_deleted INTEGER NOT NULL DEFAULT 0 CHECK (is_deleted IN (0, 1)),
          created_at TEXT NOT NULL DEFAULT (datetime('now', 'localtime')),
          updated_at TEXT NOT NULL DEFAULT (datetime('now', 'localtime'))
        );

        CREATE INDEX IF NOT EXISTS idx_expenses_date ON expenses(expense_date);
        CREATE INDEX IF NOT EXISTS idx_expenses_category ON expenses(category);

        CREATE TABLE IF NOT EXISTS invoice_records (
          id INTEGER PRIMARY KEY AUTOINCREMENT,
          invoice_number TEXT NOT NULL UNIQUE,
          repair_id INTEGER NOT NULL REFERENCES repairs(id) ON DELETE RESTRICT,
          customer_name TEXT NOT NULL,
          customer_phone TEXT,
          total_amount REAL NOT NULL,
          paid_amount REAL NOT NULL,
          balance_due REAL NOT NULL,
          generated_at TEXT NOT NULL DEFAULT (datetime('now', 'localtime'))
        );

        CREATE INDEX IF NOT EXISTS idx_invoice_records_repair_id ON invoice_records(repair_id);

        CREATE TABLE IF NOT EXISTS settings (
          key TEXT PRIMARY KEY,
          value TEXT NOT NULL
        );
      `);

      const insertSetting = db.prepare(
        'INSERT OR IGNORE INTO settings (key, value) VALUES (?, ?)'
      );
      const defaults: Array<[string, string]> = [
        ['shopName', 'Mobile Repairing Shop'],
        ['shopPhone', ''],
        ['shopAddress', ''],
        ['currencyDisplay', 'Rs.'],
        ['theme', 'blue'],
        ['appearance', 'light'],
        ['backupDir', options.defaultBackupDir],
        ['lastBackupAt', ''],
        ['reducedMotion', 'false']
      ];
      for (const [k, v] of defaults) {
        insertSetting.run(k, v);
      }
    }
  },
  {
    version: 2,
    name: 'workshop_expansion_two_source_inventory_and_cashbook',
    up: (db) => {
      db.exec(`
        ALTER TABLE customers ADD COLUMN notes TEXT;

        ALTER TABLE repairs ADD COLUMN estimated_completion_date TEXT;
        ALTER TABLE repairs ADD COLUMN estimated_charges REAL NOT NULL DEFAULT 0;
        ALTER TABLE repairs ADD COLUMN warranty_days INTEGER NOT NULL DEFAULT 0;
        UPDATE repairs SET estimated_charges = repair_charges WHERE estimated_charges = 0;

        CREATE TABLE IF NOT EXISTS repair_status_history (
          id INTEGER PRIMARY KEY AUTOINCREMENT,
          repair_id INTEGER NOT NULL REFERENCES repairs(id) ON DELETE CASCADE,
          from_status TEXT,
          to_status TEXT NOT NULL,
          notes TEXT,
          changed_at TEXT NOT NULL DEFAULT (datetime('now', 'localtime'))
        );
        CREATE INDEX IF NOT EXISTS idx_repair_status_history_repair_id ON repair_status_history(repair_id);

        INSERT INTO repair_status_history (repair_id, from_status, to_status, notes, changed_at)
        SELECT id, NULL, status, 'Initial status', created_at FROM repairs
        WHERE NOT EXISTS (SELECT 1 FROM repair_status_history rsh WHERE rsh.repair_id = repairs.id);

        ALTER TABLE part_purchases ADD COLUMN quantity_remaining INTEGER NOT NULL DEFAULT 0;
        ALTER TABLE part_purchases ADD COLUMN purchase_reference TEXT;
        UPDATE part_purchases SET quantity_remaining = quantity WHERE quantity_remaining = 0;

        CREATE TABLE IF NOT EXISTS donor_phones (
          id INTEGER PRIMARY KEY AUTOINCREMENT,
          donor_code TEXT NOT NULL UNIQUE,
          mobile_brand TEXT NOT NULL,
          mobile_model TEXT NOT NULL,
          imei_or_serial TEXT,
          acquisition_date TEXT NOT NULL,
          acquisition_source TEXT,
          acquisition_cost REAL NOT NULL DEFAULT 0 CHECK (acquisition_cost >= 0),
          notes TEXT,
          created_at TEXT NOT NULL DEFAULT (datetime('now', 'localtime'))
        );

        CREATE TABLE IF NOT EXISTS recovered_parts (
          id INTEGER PRIMARY KEY AUTOINCREMENT,
          donor_phone_id INTEGER NOT NULL REFERENCES donor_phones(id) ON DELETE RESTRICT,
          part_id INTEGER NOT NULL REFERENCES spare_parts(id) ON DELETE RESTRICT,
          quantity_recovered INTEGER NOT NULL CHECK (quantity_recovered > 0),
          quantity_remaining INTEGER NOT NULL DEFAULT 0 CHECK (quantity_remaining >= 0),
          condition_status TEXT NOT NULL CHECK (condition_status IN ('Tested', 'Untested', 'Faulty')),
          assigned_unit_cost REAL NOT NULL DEFAULT 0 CHECK (assigned_unit_cost >= 0),
          total_allocated_cost REAL NOT NULL DEFAULT 0 CHECK (total_allocated_cost >= 0),
          date_recovered TEXT NOT NULL,
          notes TEXT,
          created_at TEXT NOT NULL DEFAULT (datetime('now', 'localtime'))
        );
        CREATE INDEX IF NOT EXISTS idx_recovered_parts_donor ON recovered_parts(donor_phone_id);
        CREATE INDEX IF NOT EXISTS idx_recovered_parts_part ON recovered_parts(part_id);

        ALTER TABLE part_consumption ADD COLUMN source_type TEXT NOT NULL DEFAULT 'purchased';
        ALTER TABLE part_consumption ADD COLUMN source_batch_id INTEGER;

        CREATE TABLE repair_parts_v2 (
          id INTEGER PRIMARY KEY AUTOINCREMENT,
          repair_id INTEGER NOT NULL REFERENCES repairs(id) ON DELETE CASCADE,
          part_id INTEGER NOT NULL REFERENCES spare_parts(id) ON DELETE RESTRICT,
          source_type TEXT NOT NULL DEFAULT 'purchased' CHECK (source_type IN ('purchased', 'recovered')),
          source_batch_id INTEGER,
          quantity_required INTEGER NOT NULL DEFAULT 0 CHECK (quantity_required >= 0),
          quantity_used INTEGER NOT NULL DEFAULT 0 CHECK (quantity_used >= 0),
          unit_cost_at_use REAL NOT NULL DEFAULT 0 CHECK (unit_cost_at_use >= 0),
          total_cost REAL NOT NULL DEFAULT 0 CHECK (total_cost >= 0),
          created_at TEXT NOT NULL DEFAULT (datetime('now', 'localtime')),
          updated_at TEXT NOT NULL DEFAULT (datetime('now', 'localtime'))
        );

        INSERT INTO repair_parts_v2
          (id, repair_id, part_id, source_type, source_batch_id, quantity_required, quantity_used, unit_cost_at_use, total_cost, created_at, updated_at)
        SELECT id, repair_id, part_id, 'purchased', NULL, quantity_required, quantity_used, unit_cost_at_use, total_cost, created_at, updated_at
        FROM repair_parts;

        DROP TABLE repair_parts;
        ALTER TABLE repair_parts_v2 RENAME TO repair_parts;
        CREATE INDEX IF NOT EXISTS idx_repair_parts_repair_id ON repair_parts(repair_id);

        CREATE TABLE IF NOT EXISTS cashbook_entries (
          id INTEGER PRIMARY KEY AUTOINCREMENT,
          entry_date TEXT NOT NULL,
          direction TEXT NOT NULL CHECK (direction IN ('in', 'out')),
          description TEXT NOT NULL,
          category TEXT NOT NULL,
          amount REAL NOT NULL CHECK (amount >= 0),
          notes TEXT,
          is_deleted INTEGER NOT NULL DEFAULT 0 CHECK (is_deleted IN (0, 1)),
          created_at TEXT NOT NULL DEFAULT (datetime('now', 'localtime'))
        );
        CREATE INDEX IF NOT EXISTS idx_cashbook_entries_date ON cashbook_entries(entry_date);

        INSERT OR IGNORE INTO settings (key, value) VALUES ('reducedMotion', 'false');
      `);
    }
  },
  {
    version: 3,
    name: 'add_optional_repair_imei',
    up: (db) => {
      db.exec(`
        ALTER TABLE repairs ADD COLUMN imei TEXT;
      `);
    }
  }
];

export function runMigrations(db: Database.Database, options: MigrationOptions): void {
  db.exec(`
    CREATE TABLE IF NOT EXISTS schema_migrations (
      version INTEGER PRIMARY KEY,
      name TEXT NOT NULL,
      applied_at TEXT NOT NULL DEFAULT (datetime('now', 'localtime'))
    );
  `);

  const appliedRows = db
    .prepare('SELECT version FROM schema_migrations')
    .all() as Array<{ version: number }>;
  const appliedVersions = new Set(appliedRows.map((r) => r.version));

  const runInTx = db.transaction(() => {
    for (const migration of MIGRATIONS) {
      if (!appliedVersions.has(migration.version)) {
        migration.up(db, options);
        db.prepare('INSERT INTO schema_migrations (version, name) VALUES (?, ?)').run(
          migration.version,
          migration.name
        );
      }
    }
  });

  runInTx();
}
