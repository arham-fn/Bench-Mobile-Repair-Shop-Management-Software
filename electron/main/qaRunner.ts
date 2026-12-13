import type { BrowserWindow } from 'electron';
import fs from 'node:fs';
import path from 'node:path';
import type Database from 'better-sqlite3';
import { createCustomer } from './services/customerService';
import { createSparePart, recordPartPurchase } from './services/inventoryService';
import { createRepair } from './services/repairService';
import { createExpense } from './services/expenseService';
import { updateSettings } from './services/settingsService';

function seedQaData(db: Database.Database): void {
  const existing = db.prepare('SELECT COUNT(*) AS cnt FROM customers').get() as { cnt: number };
  if (existing.cnt > 0) return;

  const c1 = createCustomer(db, { name: 'Ali Khan', phone: '0300-4521890' });
  const c2 = createCustomer(db, { name: 'Bilal Ahmed', phone: '0321-7789123' });
  const c3 = createCustomer(db, { name: 'Usman Tariq', phone: '0333-9901122' });
  const c4 = createCustomer(db, { name: 'Muhammad Hamza Raza', phone: '0345-8812345' });

  const p1 = createSparePart(db, {
    name: 'Samsung Galaxy A54 OLED Display',
    category: 'Display',
    compatibleModel: 'Galaxy A54 5G',
    minStockThreshold: 2
  });
  recordPartPurchase(db, {
    partId: p1.id,
    quantity: 5,
    unitCost: 14500,
    supplier: 'Hall Road Spares',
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
    purchaseDate: '2026-12-11'
  });

  createRepair(db, {
    customerId: c1.id,
    mobileBrand: 'Samsung',
    mobileModel: 'Galaxy A54',
    reportedIssue: 'Cracked OLED screen, touch not working',
    status: 'Delivered',
    repairCharges: 21000,
    initialPayment: 15000,
    parts: [{ partId: p1.id, quantityRequired: 1, quantityUsed: 1 }]
  });

  createRepair(db, {
    customerId: c2.id,
    mobileBrand: 'Apple',
    mobileModel: 'iPhone 13',
    reportedIssue: 'Battery health 68%, drains rapidly',
    status: 'Ready for Delivery',
    repairCharges: 9500,
    initialPayment: 5000,
    parts: [{ partId: p2.id, quantityRequired: 1, quantityUsed: 1 }]
  });

  createRepair(db, {
    customerId: c3.id,
    mobileBrand: 'Xiaomi',
    mobileModel: 'Redmi Note 12',
    reportedIssue: 'Fast charging not working',
    status: 'Repairing',
    repairCharges: 2200,
    initialPayment: 0,
    parts: [{ partId: p3.id, quantityRequired: 1, quantityUsed: 1 }]
  });

  createRepair(db, {
    customerId: c4.id,
    mobileBrand: 'Vivo',
    mobileModel: 'V27e',
    reportedIssue: 'No display after drop, needs LCD replacement',
    status: 'Waiting for Parts',
    repairCharges: 11500,
    initialPayment: 2000,
    parts: []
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
}

async function capture(win: BrowserWindow, outDir: string, fileName: string): Promise<void> {
  await new Promise((r) => setTimeout(r, 450));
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
    appearance: 'light'
  });

  await win.webContents.reload();
  await new Promise((r) => setTimeout(r, 700));

  const pages = [
    ['Dashboard', '01-dashboard.png'],
    ['Repairs', '02-repairs.png'],
    ['Customers', '03-customers.png'],
    ['Inventory', '04-inventory.png'],
    ['Khata', '05-khata.png'],
    ['Expenses', '06-expenses.png'],
    ['Reports', '07-reports.png'],
    ['Settings', '08-settings.png']
  ] as const;

  for (const [label, file] of pages) {
    await clickNav(win, label);
    await capture(win, outDir, file);
  }

  // Test Dark Green theme on Dashboard
  await win.webContents.executeJavaScript(`
    document.documentElement.setAttribute('data-theme', 'green');
    document.documentElement.setAttribute('data-mode', 'dark');
  `);
  await clickNav(win, 'Dashboard');
  await capture(win, outDir, '09-dashboard-green-dark.png');

  // Test Red Light theme on Repairs
  await win.webContents.executeJavaScript(`
    document.documentElement.setAttribute('data-theme', 'red');
    document.documentElement.setAttribute('data-mode', 'light');
  `);
  await clickNav(win, 'Repairs');
  await capture(win, outDir, '10-repairs-red-light.png');
}
