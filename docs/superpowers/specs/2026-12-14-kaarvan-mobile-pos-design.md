# Kaarvan Labs Mobile Repairing POS System — Design Document

**Date:** 2026-12-14  
**Product:** Kaarvan Labs Mobile Repairing POS System  
**Developer:** Kaarvan Labs  
**Target Platform:** Windows 10 / Windows 11 (x64 Portable Desktop Application)  

---

## 1. Intent & Scope

A production-quality, 100% offline desktop POS and shop-management application built specifically for a single mobile phone repairing business in Pakistan (PKR currency, English UI, no tax calculations).

### Goals
- Zero-install portable Windows x64 distribution: copy folder from USB, double-click `.exe`, run immediately with no external dependencies (no Node.js, Python, SQLite, or internet).
- Persistent local SQLite storage outside the app folder (`%LOCALAPPDATA%/KaarvanLabs/MobileRepairPOS/`) so data survives restarts, folder moves, and app updates.
- Accurate, auditable financial and inventory tracking (weighted average cost, immutable payment ledger, no double-counting of parts purchases vs. consumption).
- Cohesive, restrained commercial desktop UI with 4 distinct themes (Blue, Red, Green, Monochrome) in Light and Dark modes, optimized for `1366×768` and `1920×1080`.

### Non-Goals & Anti-Goals
- No cloud sync, user accounts, multi-device networking, or external API/CDN calls.
- No separate customer-facing repair-ticket system, device condition checklists, technician assignment workflows, or interest/installment credit plans.
- No mock data, no generic SaaS gradients/glassmorphism, and no hard-deletion of financial history.

---

## 2. Approaches Considered

### Process & Data Architecture
- **Selected: Electron Main-Process SQLite + Typed IPC Bridge + Pure React Renderer**
  - Electron `main` process owns `better-sqlite3`, file-system operations, automated/manual SQLite backups, ExcelJS workbook generation, and PDF invoice rendering.
  - `preload.ts` exposes a narrow, typed `window.posApi` via `contextBridge` (`contextIsolation: true`, `nodeIntegration: false`).
  - Every IPC handler validates payloads with Zod before executing database transactions.
- **Rejected:** Renderer-side DB access (violates security isolation) or local HTTP server (unnecessary port/firewall complexity for a single-user offline app).

### Local PDF Invoice Generation
- **Selected: Hidden `BrowserWindow` + `webContents.printToPDF()`**
  - Renders a self-contained HTML/CSS invoice template offline and exports a clean A4/Letter PDF via Electron's built-in Chromium PDF engine, then prompts `dialog.showSaveDialog()` to save locally.
- **Rejected:** `pdfkit` manual coordinate drawing (more brittle for multi-line issue notes and variable parts tables).

---

## 3. Data & Storage Architecture

### File Locations
- **Database:** `%LOCALAPPDATA%/KaarvanLabs/MobileRepairPOS/pos.db` (WAL mode, `PRAGMA foreign_keys = ON`).
- **Backups:** `%USERPROFILE%/Documents/Kaarvan Labs Backups/` (configurable in Settings; never inside the app executable folder).
- **Backup Mechanism:** `better-sqlite3`'s native online `.backup()` API (safe while DB is open). Runs automatically once per day (keeping the latest 30 daily backups) and on-demand via **Backup Now**. Restore validates SQLite `PRAGMA integrity_check` and required schema tables on a temporary copy before replacing `pos.db` after explicit user confirmation.

### Core Relational Schema (`schema_migrations` tracked)
1. `customers` (`id`, `name`, `phone` indexed, nullable/non-unique so walk-ins or shared family numbers work, `created_at`, `updated_at`)
2. `spare_parts` (`id`, `name`, `category`, `compatible_model`, `quantity_available`, `min_stock_threshold`, `last_purchase_cost`, `avg_unit_cost`, `created_at`, `updated_at`)
3. `part_purchases` (`id`, `part_id` FK, `quantity`, `unit_cost`, `total_cost`, `supplier`, `purchase_date`, `notes`, `created_at`)
4. `repairs` (`id`, `repair_code`, `customer_id` FK, `mobile_brand`, `mobile_model`, `reported_issue`, `diagnosis_notes`, `status`, `repair_charges` [total customer-facing bill], `parts_cost` [internal COGS of consumed parts], `paid_amount`, `is_cancelled`, `cancelled_at`, `cancel_reason`, `delivered_at`, `created_at`, `updated_at`)
5. `repair_parts` (`id`, `repair_id` FK, `part_id` FK, `quantity_required`, `quantity_used`, `unit_cost_at_use`, `total_cost`, `created_at`, `updated_at`) — tracks both required and actually consumed quantities; editing a repair computes the exact delta (`new_used - old_used`) inside a transaction to prevent duplicate stock deductions.
6. `part_consumption` (`id`, `repair_id` FK, `part_id` FK, `quantity_delta`, `unit_cost`, `total_cost`, `reason`, `created_at`) — immutable audit log of inventory consumed (or returned on cancellation/edit).
7. `stock_adjustments` (`id`, `part_id` FK, `quantity_delta`, `reason`, `created_at`) — requires explicit confirmation & reason; negative stock is never silently allowed.
8. `customer_payments` (`id`, `customer_id` FK, `repair_id` FK nullable, `amount`, `payment_type` `'payment' | 'refund_reversal'`, `payment_date`, `notes`, `created_at`) — append-only immutable ledger; never overwritten or hard-deleted.
9. `expenses` (`id`, `description`, `category`, `amount`, `expense_date`, `notes`, `is_deleted`, `created_at`, `updated_at`)
10. `invoice_records` (`id`, `invoice_number` UNIQUE, `repair_id` FK, `customer_name`, `customer_phone`, `total_amount`, `paid_amount`, `balance_due`, `generated_at`)
11. `settings` (`key` PK, `value`) — shop name, shop phone, shop address, theme (`blue | red | green | monochrome`), appearance (`light | dark`), backup directory, last backup timestamp.

---

## 4. Business & Accounting Rules

- **Currency:** PKR formatted as `Rs. 2,500` (integers/whole rupees or clean formatting, no tax).
- **Repair Statuses:** `Received`, `Diagnosing`, `Waiting for Parts`, `Repairing`, `Ready for Delivery`, `Delivered`.
- **Cancel / Refund Action:** Separate explicit action with confirmation modal. Marks `is_cancelled = 1`, optionally returns consumed parts to stock (recording negative `part_consumption` delta and restoring weighted average cost using `unit_cost_at_use`), and records a `refund_reversal` entry in `customer_payments` for the actual amount refunded.
- **Khata & Payment Allocation:** Payments can be recorded against a specific repair or as a lump-sum customer settlement in Khata (which auto-allocates FIFO to the customer's oldest unpaid repairs, updating `repairs.paid_amount` inside the same transaction). Overpayments beyond total outstanding balance are blocked with a clear validation message.
- **Inventory Costing (Weighted Average Cost):**
  - On purchase of `qty` at `unit_cost`:  
    `new_avg = ((old_qty * old_avg) + (qty * unit_cost)) / (old_qty + qty)` (when `old_qty + qty > 0`).
  - On consumption in a repair: deducts `quantity_used` from `spare_parts.quantity_available` (blocking if `quantity_available < delta`), locks `unit_cost_at_use = spare_parts.avg_unit_cost` at time of consumption.
  - On stock return (repair edit reducing `quantity_used` or cancellation): restores quantity at `unit_cost_at_use` and recalculates `avg_unit_cost`.
- **Financial Definitions (Dashboard & Reports):**
  - **Repair Revenue (Earned):** Sum of `repair_charges` for `Delivered` repairs (`is_cancelled = 0`), attributed to `delivered_at`.
  - **Parts Cost (COGS):** Sum of `part_consumption.total_cost` for `Delivered` non-cancelled repairs in the same `delivered_at` period so revenue and COGS stay matched.
  - **Collected Payments:** Net sum of `customer_payments.amount` (`payment` minus `refund_reversal`), attributed to `payment_date`.
  - **Outstanding Balance:** Point-in-time sum of `MAX(0, repair_charges - paid_amount)` across all non-cancelled repairs.
  - **Operating Expenses:** Sum of non-deleted `expenses.amount` attributed to `expense_date`.
  - **Net Profit:** `Repair Revenue - Parts Cost - Operating Expenses`.

---

## 5. UI Architecture & Modules

### Shell & Navigation
- Fixed left sidebar (refined, compact, 8 modules): `Dashboard`, `Repairs`, `Customers`, `Inventory`, `Khata`, `Expenses`, `Reports`, `Settings`.
- Subtle footer in sidebar: `Developed by Kaarvan Labs`.
- Top compact header with page title, primary page action, and quick search / theme indicator.
- Supports `1366×768` and `1920×1080` without horizontal overflow or clipped controls.

### 8 Modules
1. **Dashboard:** 6 key metrics (Revenue Today, Revenue This Month, Est. Net Profit This Month, Active Repairs, Outstanding Balances, Low-Stock Parts), Quick Actions (New Repair, New Customer, Add Expense, Record Purchase), Recent Repairs, Repairs Waiting for Parts, Important Outstanding Payments.
2. **Repairs:** Searchable list (name, phone, brand, model), status filter, inline/quick status updates, Create/Edit Repair modal/drawer (Customer name/phone with quick-pick or auto-create, Brand, Model, Issue, Notes, Status, Repair Charges, Parts Required with availability indicator `Available / Partially Available / Unavailable`, Parts Used, Amount Paid, Balance), Payment recording, Cancel/Refund, History, Generate PDF Invoice.
3. **Customers:** Customer directory, search, repair count, total spent, outstanding balance, quick view of customer's repairs & payments.
4. **Inventory:** Summary stats (Total Parts, Low-Stock Items), Spare Parts table, Add/Edit Part, Record Purchase (auto-increases stock & updates weighted average cost), Stock Adjustment (with confirmation & reason), Purchase History & Consumption History tabs.
5. **Khata:** Customer-wise outstanding balances, customer detail view showing unpaid/partial repairs, immutable payment history, Record Partial/Full Settlement payment.
6. **Expenses:** Expense list with category filter (`Rent`, `Electricity`, `Salaries`, `Transportation`, `Shop Supplies`, `Miscellaneous`), Add/Edit Expense, soft-delete with confirmation.
7. **Reports:** Date-range filter (Today, This Week, This Month, This Year, Custom Range), Revenue, Collected Payments, Outstanding Balances, Parts Cost, Operating Expenses, Estimated Net Profit, plus **Export All Business Data** (10-sheet `.xlsx` via ExcelJS).
8. **Settings:** Shop Name, Phone, Address, Currency Display (`PKR / Rs.`), Theme (`Blue`, `Red`, `Green`, `Monochrome`), Appearance (`Light`, `Dark`), Backup Location, Last Backup Date, **Backup Now**, **Restore Backup**, **Export All Business Data**, About Kaarvan Labs.

---

## 6. Verification & Packaging Plan

1. **Automated & Functional Tests (Scenarios A–H):** Unit/integration tests for database migrations, weighted average cost, repair-part delta deduction, Khata ledger, financial reporting math, PDF generation, Excel 10-sheet export, and SQLite backup/restore integrity.
2. **Visual QA:** Launch the running Electron app and capture screenshots of all 8 modules across Light/Dark and all 4 themes at `1366×768` and `1920×1080`, inspecting and fixing any alignment, overflow, contrast, or spacing defects.
3. **Portable Build Verification:** Build Windows x64 portable `.exe` via `electron-builder`, launch the packaged executable directly, and verify offline operation and `%LOCALAPPDATA%` persistence.
