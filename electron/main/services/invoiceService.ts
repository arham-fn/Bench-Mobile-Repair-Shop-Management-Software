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

  const statusColor = repair.isCancelled
    ? { bg: '#FEF2F2', fg: '#DC2626', bd: '#FECACA' }
    : repair.outstandingBalance <= 0
      ? { bg: '#ECFDF5', fg: '#059669', bd: '#A7F3D0' }
      : repair.paidAmount > 0
        ? { bg: '#FFFBEB', fg: '#D97706', bd: '#FDE68A' }
        : { bg: '#FEF2F2', fg: '#DC2626', bd: '#FECACA' };

  const partsRows = (repair.parts || [])
    .filter((p) => p.quantityUsed > 0)
    .map(
      (p) => `
        <tr>
          <td>${escapeHtml(p.partName || `Part #${p.partId}`)}</td>
          <td style="text-align:right; font-variant-numeric: tabular-nums;">${p.quantityUsed}</td>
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
      padding: 0;
      font-size: 13px;
      line-height: 1.5;
      background: #ffffff;
    }
    .top-stripe {
      height: 6px;
      background: #315CE8;
      width: 100%;
    }
    .page {
      padding: 28px 36px 56px 36px;
    }
    .header {
      display: flex;
      justify-content: space-between;
      align-items: flex-start;
      border-bottom: 1px solid #e2e7f0;
      padding-bottom: 18px;
      margin-bottom: 20px;
    }
    .brand-row {
      display: flex;
      align-items: center;
      gap: 10px;
      margin-bottom: 6px;
    }
    .shop-name {
      font-size: 20px;
      font-weight: 700;
      color: #111827;
      margin: 0;
      letter-spacing: -0.01em;
    }
    .muted { color: #4b5563; font-size: 12px; margin: 2px 0; }
    .invoice-meta {
      text-align: right;
      background: #f8fafc;
      border: 1px solid #e2e7f0;
      border-radius: 8px;
      padding: 10px 14px;
      min-width: 215px;
    }
    .invoice-title {
      font-size: 12px;
      font-weight: 700;
      letter-spacing: 0.08em;
      color: #315CE8;
      margin: 0 0 6px 0;
    }
    .meta-line {
      font-size: 12px;
      color: #374151;
      margin: 2px 0;
      font-variant-numeric: tabular-nums;
    }
    .grid {
      display: grid;
      grid-template-columns: 1fr 1fr;
      gap: 14px;
      margin-bottom: 20px;
    }
    .box {
      border: 1px solid #e2e7f0;
      border-radius: 8px;
      padding: 12px 14px;
      background: #f8fafc;
    }
    .box-label {
      font-size: 10px;
      text-transform: uppercase;
      letter-spacing: 0.08em;
      color: #64748b;
      margin-bottom: 5px;
      font-weight: 700;
    }
    .status-pill {
      display: inline-block;
      margin-top: 6px;
      padding: 2px 8px;
      border-radius: 4px;
      font-size: 11px;
      font-weight: 600;
      background: ${statusColor.bg};
      color: ${statusColor.fg};
      border: 1px solid ${statusColor.bd};
    }
    table {
      width: 100%;
      border-collapse: collapse;
      margin-bottom: 18px;
      border: 1px solid #e2e7f0;
      border-radius: 8px;
      overflow: hidden;
    }
    th {
      text-align: left;
      background: #f1f5f9;
      border-bottom: 1px solid #cbd5e1;
      padding: 9px 12px;
      font-size: 11px;
      text-transform: uppercase;
      letter-spacing: 0.05em;
      color: #334155;
    }
    td {
      border-bottom: 1px solid #e2e7f0;
      padding: 10px 12px;
      vertical-align: top;
    }
    tr:last-child td { border-bottom: none; }
    .bottom-row {
      display: flex;
      justify-content: space-between;
      align-items: flex-end;
      gap: 20px;
      margin-top: 8px;
    }
    .warranty-note {
      font-size: 11px;
      color: #475569;
      background: #f8fafc;
      border: 1px solid #e2e7f0;
      border-radius: 6px;
      padding: 8px 12px;
    }
    .totals {
      width: 280px;
      margin-left: auto;
      border: 1px solid #cbd5e1;
      border-radius: 8px;
      padding: 12px 14px;
      background: #f8fafc;
    }
    .total-row {
      display: flex;
      justify-content: space-between;
      padding: 4px 0;
      font-variant-numeric: tabular-nums;
    }
    .total-row.grand {
      border-top: 1px solid #cbd5e1;
      margin-top: 6px;
      padding-top: 8px;
      font-weight: 700;
      font-size: 14px;
      color: #111827;
    }
    .footer {
      position: fixed;
      bottom: 16px;
      left: 36px;
      right: 36px;
      display: flex;
      justify-content: space-between;
      align-items: center;
      border-top: 1px solid #e2e7f0;
      padding-top: 8px;
      font-size: 9.5px;
      color: #94a3b8;
    }
  </style>
</head>
<body>
  <div class="top-stripe"></div>
  <div class="page">
    <div class="header">
      <div>
        <div class="brand-row">
          <svg width="24" height="24" viewBox="0 0 64 64" fill="none" xmlns="http://www.w3.org/2000/svg">
            <rect x="2" y="2" width="60" height="60" rx="14" fill="#315CE8"/>
            <path d="M 32 10.3 L 41.7 15.9 L 41.7 27.1 L 32 32.7 L 22.3 27.1 L 22.3 15.9 Z" fill="#FFFFFF" stroke="#FFFFFF" stroke-width="2.5" stroke-linejoin="round"/>
            <path d="M 20.8 30.0 L 30.5 35.6 L 30.5 46.8 L 20.8 52.4 L 11.1 46.8 L 11.1 35.6 Z" fill="#FFFFFF" stroke="#FFFFFF" stroke-width="2.5" stroke-linejoin="round"/>
            <path d="M 43.2 30.0 L 52.9 35.6 L 52.9 46.8 L 43.2 52.4 L 33.5 46.8 L 33.5 35.6 Z" fill="#FFFFFF" stroke="#FFFFFF" stroke-width="2.5" stroke-linejoin="round"/>
          </svg>
          <h1 class="shop-name">${escapeHtml(settings.shopName)}</h1>
        </div>
        ${settings.shopPhone ? `<div class="muted">Phone: ${escapeHtml(settings.shopPhone)}</div>` : ''}
        ${settings.shopAddress ? `<div class="muted">${escapeHtml(settings.shopAddress)}</div>` : ''}
      </div>
      <div class="invoice-meta">
        <div class="invoice-title">REPAIR INVOICE</div>
        <div class="meta-line"><strong>Invoice #:</strong> ${escapeHtml(record.invoiceNumber)}</div>
        <div class="meta-line"><strong>Repair #:</strong> ${escapeHtml(repair.repairCode)}</div>
        <div class="meta-line"><strong>Date:</strong> ${escapeHtml(record.generatedAt.slice(0, 10))}</div>
      </div>
    </div>

    <div class="grid">
      <div class="box">
        <div class="box-label">Customer Details</div>
        <div style="font-size:14px;"><strong>${escapeHtml(repair.customerName)}</strong></div>
        <div class="muted">${repair.customerPhone ? escapeHtml(repair.customerPhone) : 'No phone provided'}</div>
      </div>
      <div class="box">
        <div class="box-label">Device & Status</div>
        <div style="font-size:14px;"><strong>${escapeHtml(repair.mobileBrand)} ${escapeHtml(repair.mobileModel)}</strong></div>
        ${repair.imei ? `<div class="muted">IMEI: ${escapeHtml(repair.imei)}</div>` : ''}
        <div class="muted">Repair Status: ${escapeHtml(repair.status)}</div>
        <span class="status-pill">${escapeHtml(paymentStatus)}</span>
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
          <td style="text-align:right; font-weight:600; font-variant-numeric: tabular-nums;">${formatPKR(repair.repairCharges)}</td>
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

    <div class="bottom-row">
      <div>
        ${
          repair.warrantyDays > 0
            ? `<div class="warranty-note"><strong>Service Warranty:</strong> ${repair.warrantyDays} days from delivery</div>`
            : ''
        }
      </div>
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
    </div>
  </div>

  <div class="footer">
    <span>Thank you for your business.</span>
    <span>BENCH &bull; Developed by PERDURA LABS &bull; M Arham Rehan</span>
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
