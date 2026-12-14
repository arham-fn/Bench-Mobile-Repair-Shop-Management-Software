import type { BrowserWindow } from 'electron';
import fs from 'node:fs';
import path from 'node:path';
import type Database from 'better-sqlite3';
import { createCustomer } from './services/customerService';
import {
  createDonorPhone,
  createSparePart,
  recordPartPurchase,
  recoverComponentFromDonor
} from './services/inventoryService';
import { createRepair } from './services/repairService';
import { createExpense } from './services/expenseService';
import { createManualCashbookEntry } from './services/cashbookService';
import { updateSettings } from './services/settingsService';

function seedQaData(db: Database.Database): void {
  const existing = db.prepare('SELECT COUNT(*) AS cnt FROM customers').get() as { cnt: number };
  if (existing.cnt > 0) return;

  const c1 = createCustomer(db, { name: 'Ali Khan', phone: '0300-4521890', notes: 'Regular VIP customer' });
  const c2 = createCustomer(db, { name: 'Bilal Ahmed', phone: '0321-7789123' });
  const c3 = createCustomer(db, { name: 'Usman Tariq', phone: '0333-9901122' });
  const c4 = createCustomer(db, { name: 'Muhammad Hamza Raza', phone: '0345-8812345' });

  const p1 = createSparePart(db, {
    name: 'Samsung Galaxy A54 OLED Display',
    category: 'Display',
    compatibleModel: 'Galaxy A54 5G',
    minStockThreshold: 2
  });
  const pur1 = recordPartPurchase(db, {
    partId: p1.id,
    quantity: 5,
    unitCost: 14500,
    supplier: 'Hall Road Spares',
    purchaseReference: 'HR-401',
    purchaseDate: '2026-12-10'
  });

  const p2 = createSparePart(db, {
    name: 'iPhone 13 Original Battery',
    category: 'Battery',
    compatibleModel: 'iPhone 13',
    minStockThreshold: 3
  });
  recordPartPurchase(db, {
    partId: p2.id,
    quantity: 2,
    unitCost: 5500,
    supplier: 'City Mobile Parts',
    purchaseReference: 'CMP-88',
    purchaseDate: '2026-12-12'
  });

  const p3 = createSparePart(db, {
    name: 'Type-C Charging Port Flex',
    category: 'Charging',
    compatibleModel: 'Redmi Note 12 / 13',
    minStockThreshold: 4
  });
  recordPartPurchase(db, {
    partId: p3.id,
    quantity: 8,
    unitCost: 450,
    supplier: 'Hall Road Spares',
    purchaseReference: 'HR-402',
    purchaseDate: '2026-12-11'
  });

  // Donor Phone + Recovered Components
  const donor1 = createDonorPhone(db, {
    mobileBrand: 'Samsung',
    mobileModel: 'Galaxy A54',
    imeiOrSerial: '358910091234567',
    acquisitionDate: '2026-12-09',
    acquisitionSource: 'Walk-in Water Damaged',
    acquisitionCost: 12000,
    notes: 'Motherboard shorted, screen & battery intact'
  });

  const rec1 = recoverComponentFromDonor(db, {
    donorPhoneId: donor1.id,
    partId: p1.id,
    quantityRecovered: 1,
    conditionStatus: 'Tested',
    assignedUnitCost: 8500,
    dateRecovered: '2026-12-09',
    notes: 'Clean OEM pull'
  });

  createRepair(db, {
    customerId: c1.id,
    mobileBrand: 'Samsung',
    mobileModel: 'Galaxy A54',
    reportedIssue: 'Cracked OLED screen, touch not working',
    status: 'Delivered',
    estimatedCharges: 21000,
    repairCharges: 21000,
    initialPayment: 15000,
    estimatedCompletionDate: '2026-12-14',
    warrantyDays: 30,
    parts: [
      {
        partId: p1.id,
        sourceType: 'purchased',
        sourceBatchId: pur1.id,
        quantityRequired: 1,
        quantityUsed: 1
      }
    ]
  });

  createRepair(db, {
    customerId: c2.id,
    mobileBrand: 'Apple',
    mobileModel: 'iPhone 13',
    reportedIssue: 'Battery health 68%, drains rapidly',
    status: 'Ready for Delivery',
    estimatedCharges: 9500,
    repairCharges: 9500,
    initialPayment: 5000,
    estimatedCompletionDate: '2026-12-15',
    warrantyDays: 15,
    parts: [
      {
        partId: p2.id,
        sourceType: 'purchased',
        sourceBatchId: null,
        quantityRequired: 1,
        quantityUsed: 1
      }
    ]
  });

  createRepair(db, {
    customerId: c3.id,
    mobileBrand: 'Xiaomi',
    mobileModel: 'Redmi Note 12',
    reportedIssue: 'Fast charging not working',
    status: 'Repairing',
    estimatedCharges: 2200,
    repairCharges: 2200,
    initialPayment: 0,
    estimatedCompletionDate: '2026-12-16',
    parts: [
      {
        partId: p3.id,
        sourceType: 'purchased',
        sourceBatchId: null,
        quantityRequired: 1,
        quantityUsed: 1
      }
    ]
  });

  createRepair(db, {
    customerId: c4.id,
    mobileBrand: 'Samsung',
    mobileModel: 'Galaxy A54',
    reportedIssue: 'Customer requested salvaged OEM display',
    status: 'Waiting for Parts',
    estimatedCharges: 14000,
    repairCharges: 14000,
    initialPayment: 4000,
    estimatedCompletionDate: '2026-12-17',
    parts: [
      {
        partId: p1.id,
        sourceType: 'recovered',
        sourceBatchId: rec1.id,
        quantityRequired: 1,
        quantityUsed: 0
      }
    ]
  });

  createExpense(db, {
    description: 'Shop Monthly Rent',
    category: 'Rent',
    amount: 25000,
    expenseDate: '2026-12-01'
  });
  createExpense(db, {
    description: 'WAPDA Electricity Bill',
    category: 'Electricity',
    amount: 6400,
    expenseDate: '2026-12-08'
  });
  createManualCashbookEntry(db, {
    entryDate: '2026-12-01',
    direction: 'in',
    description: 'Opening Counter Float',
    category: 'Owner Cash',
    amount: 15000
  });
}

async function capture(win: BrowserWindow, outDir: string, fileName: string): Promise<void> {
  await new Promise((r) => setTimeout(r, 420));
  const img = await win.webContents.capturePage();
  fs.writeFileSync(path.join(outDir, fileName), img.toPNG());
}

async function clickNav(win: BrowserWindow, label: string): Promise<void> {
  await win.webContents.executeJavaScript(`
    (() => {
      const buttons = Array.from(document.querySelectorAll('aside nav button'));
      const target = buttons.find(b => b.textContent && b.textContent.trim() === ${JSON.stringify(label)});
      if (target) target.click();
    })();
  `);
}

export async function runVisualQa(
  win: BrowserWindow,
  db: Database.Database,
  outDir: string
): Promise<void> {
  fs.mkdirSync(outDir, { recursive: true });
  seedQaData(db);
  updateSettings(db, {
    shopName: 'Al-Madina Mobile Repairing',
    shopPhone: '0300-4521890',
    shopAddress: 'Shop 14, Hafeez Center, Gulberg III, Lahore',
    theme: 'blue',
    appearance: 'light',
    reducedMotion: true
  });

  win.setSize(1366, 768);
  await win.webContents.reload();
  await new Promise((r) => setTimeout(r, 700));

  const pages = [
    ['Dashboard', '01-dashboard-1366.png'],
    ['Repairs', '02-repairs.png'],
    ['Customers', '03-customers.png'],
    ['Inventory', '04-inventory.png'],
    ['Khata', '05-khata.png'],
    ['Cashbook', '06-cashbook.png'],
    ['Expenses', '07-expenses.png'],
    ['Reports', '08-reports.png'],
    ['Settings', '09-settings.png']
  ] as const;

  for (const [label, file] of pages) {
    await clickNav(win, label);
    await capture(win, outDir, file);
  }

  // Donor Phones tab in Inventory
  await clickNav(win, 'Inventory');
  await new Promise((r) => setTimeout(r, 300));
  await win.webContents.executeJavaScript(`
    (() => {
      const btns = Array.from(document.querySelectorAll('button'));
      const t = btns.find(b => b.textContent && b.textContent.trim() === 'Donor Phones');
      if (t) t.click();
    })();
  `);
  await capture(win, outDir, '10-inventory-donors.png');

  // Check 1536x864 and Monochrome Dark
  win.setSize(1536, 864);
  await win.webContents.executeJavaScript(`
    document.documentElement.setAttribute('data-theme', 'monochrome');
    document.documentElement.setAttribute('data-mode', 'dark');
  `);
  await clickNav(win, 'Dashboard');
  await capture(win, outDir, '11-dashboard-mono-dark-1536.png');

  // Check Green Dark on Cashbook
  await win.webContents.executeJavaScript(`
    document.documentElement.setAttribute('data-theme', 'green');
    document.documentElement.setAttribute('data-mode', 'dark');
  `);
  await clickNav(win, 'Cashbook');
  await capture(win, outDir, '12-cashbook-green-dark.png');

  // Mobile responsive check (420x820)
  win.setSize(420, 820);
  await win.webContents.executeJavaScript(`
    document.documentElement.setAttribute('data-theme', 'blue');
    document.documentElement.setAttribute('data-mode', 'light');
  `);
  await clickNav(win, 'Dashboard');
  await capture(win, outDir, '13-mobile-dashboard.png');
}
