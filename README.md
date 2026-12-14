# BENCH — Mobile Repair Shop Management Software

**BENCH** is an offline-first desktop POS and workshop management application built by **PERDURA LABS** for independent mobile phone repair shops and technicians.

---

## Key Features

- **Repair Management:** Full repair lifecycle (`Received` → `Diagnosing` → `Waiting for Parts` → `Repairing` → `Ready for Delivery` → `Delivered`), status history timeline, estimated completion dates, estimated vs. final charges, warranty tracking, and Cancel/Refund reversals.
- **Two-Source Inventory (Purchased vs. Recovered):**
  - **Purchased Stock:** Tracks supplier batches, purchase references, remaining quantities, and unit costs.
  - **Donor Phones & Recovered Components:** Register donor phones, extract components (`Tested`, `Untested`, `Faulty`—faulty parts are excluded from usable stock), allocate acquisition costs, and consume exact source batches in repairs.
  - **Unified Stock Movement Ledger:** Tracks purchases, recoveries, repair consumptions, and manual adjustments without silent stock changes.
- **Customer & Khata Ledger:** Customer profiles with repair, payment, and invoice history, plus Khata outstanding balance tracking with per-repair and FIFO lump-sum settlements.
- **Business Cashbook & Expenses:** Chronological cash-in / cash-out view combining repair collections, refunds, expenses, stock purchases, donor acquisitions, and manual entries.
- **Financial & Workshop Reports:** Daily, weekly, monthly, and yearly revenue snapshots, matched profit & COGS reporting, repair status breakdowns, and source-based inventory valuation.
- **Offline PDF Invoices & Complete Excel Export:** Locally generated PDF repair invoices and one-click 13-worksheet `.xlsx` business data export.
- **Automated Daily Backups & Integrity-Checked Restore:** Safe SQLite online backups (retaining the latest 30 daily backups) with integrity verification before restore.
- **Theme & Accessibility:** Four color themes (`Bench Blue`, `Red`, `Green`, `Monochrome`) in Light and Dark modes, `Ctrl+K` global search, responsive desktop/tablet/mobile drawer navigation, and reduced-motion support.

---

## Tech Stack

- **Desktop Runtime:** Electron
- **Frontend:** React, TypeScript, Tailwind CSS, Lucide Icons
- **Fonts (Bundled Offline):** Inter, Sora, JetBrains Mono
- **Database:** SQLite (`better-sqlite3` in the Electron main process, WAL mode, `foreign_keys = ON`)
- **Exports & Packaging:** ExcelJS, `electron-builder` (Windows x64 portable)

---

## Data Persistence

- **Database:** `%LOCALAPPDATA%\PerduraLabs\Bench\pos.db`
- **Automatic Backups:** `%USERPROFILE%\Documents\Bench Backups\`

---

## Development

```bash
# Install dependencies
npm install

# Run TypeScript checks
npm run typecheck

# Run tests
npm test

# Build and launch the Electron app
npm start

# Build Windows x64 portable executable (release/BENCH-Portable.exe)
npm run dist
```

---

Developed by **PERDURA LABS**.
