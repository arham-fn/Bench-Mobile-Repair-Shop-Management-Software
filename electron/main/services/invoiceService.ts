import type Database from 'better-sqlite3';
import { BrowserWindow } from 'electron';
import fs from 'node:fs';
import type { AppSettings, InvoiceRecord, Repair } from '../../../src/shared/types';
import { getRepairById } from './repairService';
import { getSettings } from './settingsService';

function formatPKR(amount: number): string {
  return `Rs. ${Math.round(amount).toLocaleString('en-US')}`;
}

function escapeHtml(text: string): string {
  return text
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

export function createInvoiceRecord(db: Database.Database, repair: Repair): InvoiceRecord {
  const row = db
    .prepare(`SELECT COALESCE(MAX(id), 0) + 1 AS nextId FROM invoice_records`)
    .get() as { nextId: number };
  const invoiceNumber = `INV-${new Date().getFullYear()}-${String(row.nextId).padStart(4, '0')}`;

  const info = db
    .prepare(
      `INSERT INTO invoice_records
        (invoice_number, repair_id, customer_name, customer_phone, total_amount, paid_amount, balance_due)
       VALUES (?, ?, ?, ?, ?, ?, ?)`
    )
    .run(
      invoiceNumber,
      repair.id,
      repair.customerName,
      repair.customerPhone,
      repair.repairCharges,
      repair.paidAmount,
      repair.outstandingBalance
    );

  return db
    .prepare(
      `SELECT
        id,
        invoice_number AS invoiceNumber,
        repair_id AS repairId,
        customer_name AS customerName,
        customer_phone AS customerPhone,
        total_amount AS totalAmount,
        paid_amount AS paidAmount,
        balance_due AS balanceDue,
        generated_at AS generatedAt
       FROM invoice_records WHERE id = ?`
    )
    .get(Number(info.lastInsertRowid)) as InvoiceRecord;
}

export function listInvoiceRecords(db: Database.Database, repairId?: number): InvoiceRecord[] {
  return db
    .prepare(
      `SELECT
        id,
        invoice_number AS invoiceNumber,
        repair_id AS repairId,
        customer_name AS customerName,
        customer_phone AS customerPhone,
        total_amount AS totalAmount,
        paid_amount AS paidAmount,
        balance_due AS balanceDue,
        generated_at AS generatedAt
       FROM invoice_records
       WHERE (? IS NULL OR repair_id = ?)
       ORDER BY id DESC`
    )
    .all(repairId ?? null, repairId ?? null) as InvoiceRecord[];
}

export function buildInvoiceHtml(
  repair: Repair,
  record: InvoiceRecord,
  settings: AppSettings
): string {
  const paymentStatus = repair.isCancelled
    ? 'Cancelled'
    : repair.outstandingBalance <= 0
      ? 'Paid in Full'
      : repair.paidAmount > 0
        ? 'Partially Paid'
        : 'Unpaid';

  const partsRows = (repair.parts || [])
    .filter((p) => p.quantityUsed > 0)
    .map(
      (p) => `
        <tr>
          <td>${escapeHtml(p.partName || `Part #${p.partId}`)}</td>
          <td style="text-align:right">${p.quantityUsed}</td>
        </tr>`
    )
    .join('');

  return `<!doctype html>
<html>
<head>
  <meta charset="utf-8" />
  <style>
    * { box-sizing: border-box; }
    body {
      font-family: "Segoe UI", Arial, sans-serif;
      color: #111827;
      margin: 0;
      padding: 32px 36px;
      font-size: 13px;
      line-height: 1.5;
    }
    .header {
      display: flex;
      justify-content: space-between;
      align-items: flex-start;
      border-bottom: 2px solid #315CE8;
      padding-bottom: 16px;
      margin-bottom: 20px;
    }
    .shop-name {
      font-size: 20px;
      font-weight: 700;
      color: #111827;
      margin: 0 0 4px 0;
    }
    .muted { color: #4b5563; font-size: 12px; margin: 2px 0; }
    .invoice-meta { text-align: right; }
    .invoice-title { font-size: 18px; font-weight: 700; letter-spacing: 0.04em; color: #111827; margin: 0 0 6px 0; }
    .grid {
      display: grid;
      grid-template-columns: 1fr 1fr;
      gap: 16px;
      margin-bottom: 20px;
    }
    .box {
      border: 1px solid #e5e7eb;
      border-radius: 6px;
      padding: 12px 14px;
      background: #f9fafb;
    }
    .box-label {
      font-size: 11px;
      text-transform: uppercase;
      letter-spacing: 0.05em;
      color: #6b7280;
      margin-bottom: 4px;
      font-weight: 600;
    }
    table {
      width: 100%;
      border-collapse: collapse;
      margin-bottom: 20px;
    }
    th {
      text-align: left;
      background: #f3f4f6;
      border-bottom: 1px solid #d1d5db;
      padding: 9px 10px;
      font-size: 12px;
      color: #374151;
    }
    td {
      border-bottom: 1px solid #e5e7eb;
      padding: 9px 10px;
      vertical-align: top;
    }
    .totals {
      width: 280px;
      margin-left: auto;
      border: 1px solid #e5e7eb;
      border-radius: 6px;
      padding: 12px 14px;
    }
    .total-row {
      display: flex;
      justify-content: space-between;
      padding: 4px 0;
    }
    .total-row.grand {
      border-top: 1px solid #d1d5db;
      margin-top: 6px;
      padding-top: 8px;
      font-weight: 700;
      font-size: 14px;
    }
    .footer {
      position: fixed;
      bottom: 18px;
      left: 36px;
      right: 36px;
      display: flex;
      justify-content: space-between;
      align-items: center;
      border-top: 1px solid #e5e7eb;
      padding-top: 8px;
      font-size: 10px;
      color: #9ca3af;
    }
  </style>
</head>
<body>
  <div class="header">
    <div>
      <h1 class="shop-name">${escapeHtml(settings.shopName)}</h1>
      ${settings.shopPhone ? `<div class="muted">Phone: ${escapeHtml(settings.shopPhone)}</div>` : ''}
      ${settings.shopAddress ? `<div class="muted">${escapeHtml(settings.shopAddress)}</div>` : ''}
    </div>
    <div class="invoice-meta">
      <div class="invoice-title">REPAIR INVOICE</div>
      <div class="muted"><strong>Invoice #:</strong> ${escapeHtml(record.invoiceNumber)}</div>
      <div class="muted"><strong>Repair #:</strong> ${escapeHtml(repair.repairCode)}</div>
      <div class="muted"><strong>Date:</strong> ${escapeHtml(record.generatedAt.slice(0, 10))}</div>
    </div>
  </div>

  <div class="grid">
    <div class="box">
      <div class="box-label">Customer Details</div>
      <div><strong>${escapeHtml(repair.customerName)}</strong></div>
      <div class="muted">${repair.customerPhone ? escapeHtml(repair.customerPhone) : 'No phone provided'}</div>
    </div>
    <div class="box">
      <div class="box-label">Device & Status</div>
      <div><strong>${escapeHtml(repair.mobileBrand)} ${escapeHtml(repair.mobileModel)}</strong></div>
      <div class="muted">Status: ${escapeHtml(repair.status)} &bull; Payment: ${escapeHtml(paymentStatus)}</div>
    </div>
  </div>

  <table>
    <thead>
      <tr>
        <th>Repair Description</th>
        <th style="text-align:right; width: 150px;">Amount</th>
      </tr>
    </thead>
    <tbody>
      <tr>
        <td>
          <strong>Reported Issue:</strong> ${escapeHtml(repair.reportedIssue)}
          ${repair.diagnosisNotes ? `<div class="muted" style="margin-top:4px;">Notes: ${escapeHtml(repair.diagnosisNotes)}</div>` : ''}
        </td>
        <td style="text-align:right; font-weight:600;">${formatPKR(repair.repairCharges)}</td>
      </tr>
    </tbody>
  </table>

  ${
    partsRows
      ? `<table>
          <thead>
            <tr>
              <th>Spare Parts Used</th>
              <th style="text-align:right; width: 120px;">Quantity</th>
            </tr>
          </thead>
          <tbody>${partsRows}</tbody>
        </table>`
      : ''
  }

  <div class="totals">
    <div class="total-row">
      <span>Total Charges</span>
      <span>${formatPKR(repair.repairCharges)}</span>
    </div>
    <div class="total-row">
      <span>Amount Paid</span>
      <span>${formatPKR(repair.paidAmount)}</span>
    </div>
    <div class="total-row grand">
      <span>Remaining Balance</span>
      <span>${formatPKR(repair.outstandingBalance)}</span>
    </div>
  </div>

  <div class="footer">
    <span>Thank you for your business.</span>
    <span>BENCH &bull; Developed by PERDURA LABS</span>
  </div>
</body>
</html>`;
}

export async function generateRepairInvoicePdf(
  db: Database.Database,
  repairId: number,
  outputPath: string
): Promise<{ record: InvoiceRecord; outputPath: string }> {
  const repair = getRepairById(db, repairId);
  if (!repair) throw new Error('Repair not found.');

  const settings = getSettings(db);
  const record = createInvoiceRecord(db, repair);
  const html = buildInvoiceHtml(repair, record, settings);

  const win = new BrowserWindow({
    show: false,
    webPreferences: {
      contextIsolation: true,
      nodeIntegration: false
    }
  });

  try {
    await win.loadURL(`data:text/html;charset=utf-8,${encodeURIComponent(html)}`);
    const pdfBuffer = await win.webContents.printToPDF({
      printBackground: true,
      pageSize: 'A4',
      margins: { top: 0.4, bottom: 0.4, left: 0.4, right: 0.4 }
    });
    fs.writeFileSync(outputPath, pdfBuffer);
    return { record, outputPath };
  } finally {
    win.destroy();
  }
}
