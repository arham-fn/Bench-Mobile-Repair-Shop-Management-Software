# Kaarvan Labs Mobile Repairing POS System Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Build the offline-only Windows x64 portable desktop POS application for Kaarvan Labs Mobile Repairing POS System with SQLite persistence, full repair/inventory/khata/expense/reporting/PDF/Excel/backup workflows, 4 themes × light/dark modes, and a verified `electron-builder` portable distribution.

**Architecture:** Electron main process (`electron/main/`) owns SQLite (`better-sqlite3` in WAL mode with `foreign_keys = ON`), Zod-validated IPC handlers, automated/manual `.backup()` backups, ExcelJS 10-sheet export, and hidden-`BrowserWindow` `printToPDF` invoice generation. A context-isolated `preload.ts` exposes a narrow typed `window.posApi` bridge to the pure React + TypeScript + Tailwind renderer (`src/`).

**Tech Stack:** Electron, React 18, TypeScript, Vite, Tailwind CSS, `better-sqlite3`, `zod`, `exceljs`, `lucide-react`, `vitest`, `electron-builder` (portable x64).

**Spec:** `docs/superpowers/specs/2026-12-14-kaarvan-mobile-pos-design.md`

## Global Constraints

- Windows 10/11 x64 portable executable (`electron-builder` `portable` target); zero installer, zero Node/Python/SQLite/internet required on client machine.
- Database stored at `%LOCALAPPDATA%/KaarvanLabs/MobileRepairPOS/pos.db`; backups stored at `%USERPROFILE%/Documents/Kaarvan Labs Backups/` (daily auto-backup keeping 30 latest).
- `contextIsolation: true`, `nodeIntegration: false`, no raw SQL exposed to renderer, all IPC inputs validated with Zod.
- Currency: PKR formatted as `Rs. 2,500`, English UI, no tax calculations.
- Subtle branding: `Kaarvan Labs Mobile Repairing POS System` and tiny `Developed by Kaarvan Labs` in app footer and bottom of PDF invoices.
- 4 themes (`blue`, `red`, `green`, `monochrome`) × 2 appearances (`light`, `dark`), persisted in SQLite `settings`.

## Review Focus

- Editing a repair's `quantity_used` multiple times must apply only the delta (`new_used - old_used`) to `spare_parts.quantity_available` and never double-deduct or allow negative stock.
- Cancelling a repair with partial/full refund must record a `refund_reversal` entry in `customer_payments`, optionally return stock at `unit_cost_at_use`, and exclude the repair from `Repair Revenue` and `Parts Cost`.
- Khata lump-sum settlements must atomically allocate FIFO across the customer's unpaid repairs and reject overpayments exceeding total outstanding balance.
- Restore backup must validate `PRAGMA integrity_check` and required tables on a temp file before replacing `pos.db`, and never leave a corrupted active DB.
- UI must render cleanly at both `1366×768` and `1920×1080` with zero horizontal overflow, clipped text, or unreadable contrast across all 4 themes × light/dark.

---

### Task 1: Project Scaffolding, Electron + Vite + TypeScript + Native `better-sqlite3` Verification

**Files:**
- Create: `package.json`, `tsconfig.json`, `tsconfig.node.json`, `vite.config.ts`, `tailwind.config.js`, `postcss.config.js`, `index.html`
- Create: `electron/main/index.ts`, `electron/preload/index.ts`, `src/main.tsx`, `src/App.tsx`, `src/index.css`
- Test: `tests/smoke.test.ts`

- [ ] **Step 1:** Initialize `package.json` with Electron, React, TypeScript, Vite, Tailwind CSS, `better-sqlite3`, `zod`, `exceljs`, `lucide-react`, `vitest`, `@electron-rebuild/cli` (or `electron-rebuild`), and `electron-builder`, and install dependencies.
- [ ] **Step 2:** Configure TypeScript (`tsconfig.json` for renderer, `tsconfig.node.json` for Electron main/preload), Vite (`vite-plugin-electron` or clean dual build), and Tailwind CSS.
- [ ] **Step 3:** Rebuild `better-sqlite3` against Electron's ABI and verify both Vitest (`node` environment) and Electron main process can open an in-memory/temp SQLite database.
- [ ] **Step 4:** Commit baseline scaffold.

### Task 2: Database Schema, Migrations & Core Types

**Files:**
- Create: `src/shared/types.ts` (shared domain & IPC DTO types)
- Create: `electron/main/db/connection.ts` (`%LOCALAPPDATA%/KaarvanLabs/MobileRepairPOS/pos.db`, WAL mode, `foreign_keys = ON`)
- Create: `electron/main/db/migrations.ts` (versioned migrations for all 11 tables + indexes + default settings)
- Test: `tests/db/migrations.test.ts`

- [ ] **Step 1:** Write failing test `tests/db/migrations.test.ts` verifying all 11 tables, foreign-key enforcement, and default settings seeding.
- [ ] **Step 2:** Implement `connection.ts`, `migrations.ts`, and `src/shared/types.ts`.
- [ ] **Step 3:** Run `npx vitest run tests/db/migrations.test.ts` and verify PASS.
- [ ] **Step 4:** Commit.

### Task 3: Domain Services & Transactional Business Logic (Inventory, Repairs, Khata, Expenses, Reports)

**Files:**
- Create: `electron/main/services/inventoryService.ts` (parts CRUD, purchases with weighted avg cost, stock adjustments with required reason, negative-stock guard)
- Create: `electron/main/services/customerService.ts` (customer CRUD, search, balance summary)
- Create: `electron/main/services/repairService.ts` (create/edit repair, status transitions, delta-based parts consumption/return, payment recording, cancel/refund reversal)
- Create: `electron/main/services/khataService.ts` (customer-wise outstanding balances, FIFO lump-sum & per-repair payment allocation, immutable ledger)
- Create: `electron/main/services/expenseService.ts` (expenses CRUD + soft-delete)
- Create: `electron/main/services/reportService.ts` (dashboard metrics + date-filtered financial report matching `delivered_at` revenue/COGS)
- Test: `tests/services/repairInventoryKhata.test.ts` (covering Scenarios A, B, C, D + edge cases)

- [ ] **Step 1:** Write failing tests in `tests/services/repairInventoryKhata.test.ts` for:
  - Scenario A (new repair + status updates + search)
  - Scenario B (spare part + purchase weighted avg cost + repair consumption + edit delta without double deduction + negative stock block)
  - Scenario C (Khata Rs. 5,000 -> Rs. 2,000 paid -> Rs. 3,000 remaining -> Rs. 1,000 paid -> Rs. 2,000 remaining + lump-sum FIFO + overpayment guard)
  - Scenario D (Delivered repair revenue, parts COGS, expenses, net profit, cancel/refund reversal)
- [ ] **Step 2:** Implement the 6 service modules using `db.transaction(...)` for all multi-step financial/stock mutations.
- [ ] **Step 3:** Run `npx vitest run tests/services/repairInventoryKhata.test.ts` and verify PASS.
- [ ] **Step 4:** Commit.

### Task 4: PDF Invoice, 10-Sheet Excel Export & Safe SQLite Backup/Restore

**Files:**
- Create: `electron/main/services/invoiceService.ts` (HTML template + hidden `BrowserWindow.webContents.printToPDF` + `invoice_records` persistence + Save As)
- Create: `electron/main/services/exportService.ts` (ExcelJS 10-worksheet workbook: Business Summary, Customers, Repairs, Repair Parts, Spare Parts Inventory, Parts Purchases, Parts Consumption, Khata / Outstanding Balances, Customer Payments, Expenses)
- Create: `electron/main/services/backupService.ts` (`better-sqlite3` `.backup()`, daily auto-backup keeping 30 latest in `%USERPROFILE%/Documents/Kaarvan Labs Backups/`, integrity-checked restore)
- Test: `tests/services/exportAndBackup.test.ts` (covering Scenarios E, F, G)

- [ ] **Step 1:** Write failing tests for ExcelJS 10-sheet export structure/values and SQLite backup/restore integrity validation (including rejecting corrupt/invalid files).
- [ ] **Step 2:** Implement `invoiceService.ts`, `exportService.ts`, and `backupService.ts`.
- [ ] **Step 3:** Run `npx vitest run tests/services/exportAndBackup.test.ts` and verify PASS.
- [ ] **Step 4:** Commit.

### Task 5: Typed & Validated IPC Layer (`main` + `preload`)

**Files:**
- Create: `electron/main/ipc/schemas.ts` (Zod validation schemas for every IPC command)
- Create: `electron/main/ipc/registerHandlers.ts` (registers all `ipcMain.handle` routes with validation & clean error formatting)
- Modify: `electron/preload/index.ts` (exposes typed `window.posApi`)
- Modify: `electron/main/index.ts` (initializes DB, daily backup check, IPC handlers, `BrowserWindow` with `contextIsolation: true`, `nodeIntegration: false`)

- [ ] **Step 1:** Implement Zod schemas and IPC handlers.
- [ ] **Step 2:** Wire `preload/index.ts` and `main/index.ts` with TypeScript strict type-checking (`npx tsc --noEmit`).
- [ ] **Step 3:** Commit.

### Task 6: Design System, Theme Engine (4 Themes × Light/Dark) & Application Shell

**Files:**
- Create: `src/styles/themes.css` (CSS variables for `blue`, `red`, `green`, `monochrome` × `light`/`dark`, typography, spacing tokens)
- Create: `src/utils/format.ts` (`formatPKR`, `formatDate`, `formatDateTime`)
- Create: `src/components/Layout/Sidebar.tsx`, `src/components/Layout/Header.tsx`, `src/components/Layout/AppShell.tsx`
- Create: `src/components/ui/` (`Button.tsx`, `Input.tsx`, `Select.tsx`, `Modal.tsx`, `ConfirmDialog.tsx`, `Table.tsx`, `EmptyState.tsx`, `StatusPill.tsx`, `Toast.tsx`)

- [ ] **Step 1:** Implement CSS-variable theme system (`data-theme` + `data-mode` on `document.documentElement`) and shared UI primitives with consistent heights, borders, and contrast.
- [ ] **Step 2:** Build `AppShell` with refined 8-item sidebar, subtle `Developed by Kaarvan Labs` footer, and compact top header.
- [ ] **Step 3:** Verify `npx tsc --noEmit` and Vite build pass.
- [ ] **Step 4:** Commit.

### Task 7: 8 Application Modules (Dashboard, Repairs, Customers, Inventory, Khata, Expenses, Reports, Settings)

**Files:**
- Create: `src/pages/DashboardPage.tsx`
- Create: `src/pages/RepairsPage.tsx` (+ `src/components/repairs/RepairFormModal.tsx`, `src/components/repairs/RepairDetailModal.tsx`)
- Create: `src/pages/CustomersPage.tsx`
- Create: `src/pages/InventoryPage.tsx` (+ `src/components/inventory/PartFormModal.tsx`, `src/components/inventory/PurchaseModal.tsx`, `src/components/inventory/AdjustStockModal.tsx`)
- Create: `src/pages/KhataPage.tsx` (+ `src/components/khata/RecordPaymentModal.tsx`)
- Create: `src/pages/ExpensesPage.tsx`
- Create: `src/pages/ReportsPage.tsx`
- Create: `src/pages/SettingsPage.tsx`
- Modify: `src/App.tsx`

- [ ] **Step 1:** Implement all 8 pages and modals wired to `window.posApi`, with clear empty states, inline validation, and confirmation dialogs for destructive/financial actions.
- [ ] **Step 2:** Run `npx tsc --noEmit` and full `npx vitest run`.
- [ ] **Step 3:** Commit.

### Task 8: Visual QA, E2E Workflow Verification & Windows x64 Portable Packaging

**Files:**
- Create/Modify: `electron-builder.yml` (or `package.json` `build` config for `portable` x64)
- Create: `scripts/visual-qa.mjs` (or Playwright/Electron script to seed realistic sample data, capture screenshots of all 8 pages at `1366×768` and `1920×1080` across themes/modes)

- [ ] **Step 1:** Run the Electron app, capture screenshots of all 8 screens + modals, inspect every screenshot with `read_file` (image inspection), and fix any alignment, spacing, overflow, or contrast issues.
- [ ] **Step 2:** Verify PDF invoice output and Excel `.xlsx` export output on real data.
- [ ] **Step 3:** Build the Windows x64 portable executable (`npm run dist`), launch the actual packaged `.exe`, and verify offline operation and `%LOCALAPPDATA%` persistence.
- [ ] **Step 4:** Final commit.
