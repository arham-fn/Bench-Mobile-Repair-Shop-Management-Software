import { useEffect, useState } from 'react';
import { FileText, Ban, Banknote, User, ShieldCheck, Clock } from 'lucide-react';
import { REPAIR_STATUSES, type InvoiceRecord, type Repair } from '../../shared/types';
import { Button, Input, Modal, SourceBadge, StatusPill } from '../ui';
import { formatPKR, formatDate, formatDateTime, todayIso } from '../../utils/format';

export function RepairDetailModal({
  repairId,
  currencyPrefix,
  onClose,
  onOpenCustomer,
  onChanged,
  onNotifySuccess,
  onNotifyError
}: {
  repairId: number | null;
  currencyPrefix: string;
  onClose: () => void;
  onOpenCustomer?: (customerId: number) => void;
  onChanged: () => void;
  onNotifySuccess: (msg: string) => void;
  onNotifyError: (msg: string) => void;
}) {
  const [repair, setRepair] = useState<Repair | null>(null);
  const [invoices, setInvoices] = useState<InvoiceRecord[]>([]);
  const [payAmount, setPayAmount] = useState('');
  const [payNotes, setPayNotes] = useState('');

  const [showCancelBox, setShowCancelBox] = useState(false);
  const [cancelReason, setCancelReason] = useState('');
  const [refundAmount, setRefundAmount] = useState('0');
  const [returnParts, setReturnParts] = useState(true);

  const load = async (id: number) => {
    try {
      const [r, invs] = await Promise.all([
        window.posApi.getRepair(id),
        window.posApi.listInvoices(id)
      ]);
      setRepair(r);
      setInvoices(invs);
      if (r) {
        setPayAmount(r.outstandingBalance > 0 ? String(r.outstandingBalance) : '');
        setRefundAmount(String(r.paidAmount));
      }
    } catch (err) {
      onNotifyError(err instanceof Error ? err.message : 'Failed to load repair details.');
    }
  };

  useEffect(() => {
    if (repairId !== null) {
      setShowCancelBox(false);
      setCancelReason('');
      void load(repairId);
    } else {
      setRepair(null);
    }
  }, [repairId]);

  if (repairId === null || !repair) return null;

  const currentStageIndex = REPAIR_STATUSES.indexOf(repair.status);

  const handleRecordPayment = async () => {
    try {
      const amt = Number(payAmount);
      if (!amt || amt <= 0) throw new Error('Enter a valid payment amount.');
      await window.posApi.recordKhataPayment({
        customerId: repair.customerId,
        repairId: repair.id,
        amount: amt,
        paymentDate: todayIso(),
        notes: payNotes || null
      });
      setPayNotes('');
      onNotifySuccess(`Recorded payment of ${formatPKR(amt, currencyPrefix)}.`);
      await load(repair.id);
      onChanged();
    } catch (err) {
      onNotifyError(err instanceof Error ? err.message : 'Failed to record payment.');
    }
  };

  const handleGeneratePdf = async () => {
    try {
      const res = await window.posApi.generateInvoicePdf(repair.id);
      if (res) {
        onNotifySuccess(`Invoice ${res.record.invoiceNumber} saved.`);
        await load(repair.id);
      }
    } catch (err) {
      onNotifyError(err instanceof Error ? err.message : 'Failed to generate PDF invoice.');
    }
  };

  const handleCancelRepair = async () => {
    try {
      await window.posApi.cancelRepair(repair.id, {
        reason: cancelReason,
        refundAmount: Number(refundAmount) || 0,
        returnPartsToStock: returnParts
      });
      onNotifySuccess(`Repair ${repair.repairCode} cancelled.`);
      setShowCancelBox(false);
      await load(repair.id);
      onChanged();
    } catch (err) {
      onNotifyError(err instanceof Error ? err.message : 'Failed to cancel repair.');
    }
  };

  return (
    <Modal
      open={repairId !== null}
      title={`Repair Job — ${repair.repairCode}`}
      onClose={onClose}
      widthClass="max-w-3xl"
    >
      <div className="space-y-4 text-sm">
        {/* Header */}
        <div className="flex flex-wrap items-start justify-between gap-2">
          <div>
            <div className="text-base font-semibold">
              {repair.mobileBrand} {repair.mobileModel}
              {repair.imei ? (
                <span className="ml-2 font-mono text-xs font-normal" style={{ color: 'var(--text-muted)' }}>
                  IMEI: {repair.imei}
                </span>
              ) : null}
            </div>
            <div className="mt-0.5 flex flex-wrap items-center gap-2 text-xs" style={{ color: 'var(--text-muted)' }}>
              <span>
                Customer: <strong>{repair.customerName}</strong>{' '}
                {repair.customerPhone ? `(${repair.customerPhone})` : ''}
              </span>
              {onOpenCustomer && (
                <button
                  type="button"
                  onClick={() => {
                    onClose();
                    onOpenCustomer(repair.customerId);
                  }}
                  className="inline-flex items-center gap-1 font-medium hover:underline"
                  style={{ color: 'var(--accent-text)' }}
                >
                  <User className="h-3 w-3" /> Open Customer
                </button>
              )}
            </div>
          </div>
          <StatusPill status={repair.status} isCancelled={repair.isCancelled} />
        </div>

        {/* Visual Progress Timeline */}
        {!repair.isCancelled && (
          <div
            style={{ borderColor: 'var(--border-color)', backgroundColor: 'var(--bg-surface-muted)' }}
            className="rounded-md border p-3"
          >
            <div className="grid grid-cols-6 gap-1.5">
              {REPAIR_STATUSES.map((st, idx) => {
                const reached = idx <= currentStageIndex;
                return (
                  <div key={st} className="space-y-1">
                    <div
                      style={{
                        backgroundColor: reached ? 'var(--accent)' : 'var(--border-strong)',
                        transition: 'background-color 220ms ease'
                      }}
                      className="h-1.5 w-full rounded-full"
                    />
                    <div
                      className="truncate text-[10px] font-medium"
                      style={{ color: reached ? 'var(--text-primary)' : 'var(--text-muted)' }}
                    >
                      {st}
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        )}

        {/* Issue & Metadata */}
        <div
          style={{ borderColor: 'var(--border-color)', backgroundColor: 'var(--bg-surface-muted)' }}
          className="rounded-md border p-3 space-y-1.5"
        >
          <div>
            <span className="font-medium">Reported Issue:</span> {repair.reportedIssue}
          </div>
          {repair.diagnosisNotes && (
            <div style={{ color: 'var(--text-secondary)' }}>
              <span className="font-medium">Diagnosis / Notes:</span> {repair.diagnosisNotes}
            </div>
          )}
          <div className="flex flex-wrap items-center gap-4 pt-1 text-xs" style={{ color: 'var(--text-muted)' }}>
            <span>Created: {formatDateTime(repair.createdAt)}</span>
            {repair.estimatedCompletionDate && (
              <span className="inline-flex items-center gap-1">
                <Clock className="h-3 w-3" /> Est. Completion: {formatDate(repair.estimatedCompletionDate)}
              </span>
            )}
            {repair.warrantyDays > 0 && (
              <span className="inline-flex items-center gap-1" style={{ color: 'var(--success)' }}>
                <ShieldCheck className="h-3 w-3" /> Warranty: {repair.warrantyDays} days
              </span>
            )}
            {repair.deliveredAt && <span>Delivered: {formatDateTime(repair.deliveredAt)}</span>}
          </div>
        </div>

        {/* Financial Summary */}
        <div className="grid grid-cols-2 gap-3 sm:grid-cols-5">
          <div style={{ borderColor: 'var(--border-color)' }} className="rounded border p-2.5">
            <div className="text-[11px]" style={{ color: 'var(--text-muted)' }}>Estimated</div>
            <div className="mt-0.5 font-semibold tabular-nums">
              {formatPKR(repair.estimatedCharges, currencyPrefix)}
            </div>
          </div>
          <div style={{ borderColor: 'var(--border-color)' }} className="rounded border p-2.5">
            <div className="text-[11px]" style={{ color: 'var(--text-muted)' }}>Final Charges</div>
            <div className="mt-0.5 font-semibold tabular-nums">
              {formatPKR(repair.repairCharges, currencyPrefix)}
            </div>
          </div>
          <div style={{ borderColor: 'var(--border-color)' }} className="rounded border p-2.5">
            <div className="text-[11px]" style={{ color: 'var(--text-muted)' }}>Paid</div>
            <div className="mt-0.5 font-semibold tabular-nums" style={{ color: 'var(--success)' }}>
              {formatPKR(repair.paidAmount, currencyPrefix)}
            </div>
          </div>
          <div style={{ borderColor: 'var(--border-color)' }} className="rounded border p-2.5">
            <div className="text-[11px]" style={{ color: 'var(--text-muted)' }}>Balance Due</div>
            <div className="mt-0.5 font-semibold tabular-nums" style={{ color: 'var(--danger)' }}>
              {formatPKR(repair.outstandingBalance, currencyPrefix)}
            </div>
          </div>
          <div style={{ borderColor: 'var(--border-color)' }} className="rounded border p-2.5">
            <div className="text-[11px]" style={{ color: 'var(--text-muted)' }}>Parts COGS</div>
            <div className="mt-0.5 font-semibold tabular-nums">
              {formatPKR(repair.partsCost, currencyPrefix)}
            </div>
          </div>
        </div>

        {/* Parts Used */}
        {repair.parts && repair.parts.length > 0 && (
          <div>
            <div className="mb-1.5 text-xs font-semibold uppercase" style={{ color: 'var(--text-muted)' }}>
              Spare Parts Attached
            </div>
            <div style={{ borderColor: 'var(--border-color)' }} className="divide-y rounded border">
              {repair.parts.map((p, idx) => (
                <div
                  key={`${p.partId}-${p.sourceType}-${idx}`}
                  style={{ borderColor: 'var(--border-color)' }}
                  className="flex items-center justify-between px-3 py-2 text-xs"
                >
                  <div className="flex items-center gap-2">
                    <span className="font-medium">{p.partName}</span>
                    <SourceBadge source={p.sourceType || 'purchased'} />
                  </div>
                  <span className="tabular-nums">
                    Req: {p.quantityRequired} • Used: {p.quantityUsed} (
                    {formatPKR(p.totalCost, currencyPrefix)})
                  </span>
                </div>
              ))}
            </div>
          </div>
        )}

        {/* Quick Payment */}
        {!repair.isCancelled && repair.outstandingBalance > 0 && (
          <div
            style={{ borderColor: 'var(--border-color)', backgroundColor: 'var(--bg-surface-muted)' }}
            className="rounded-md border p-3"
          >
            <div className="mb-2 text-xs font-semibold uppercase" style={{ color: 'var(--text-secondary)' }}>
              Record Payment
            </div>
            <div className="flex flex-wrap items-end gap-2">
              <div className="w-36">
                <Input
                  label="Amount (PKR)"
                  type="number"
                  min={1}
                  max={repair.outstandingBalance}
                  value={payAmount}
                  onChange={(e) => setPayAmount(e.target.value)}
                />
              </div>
              <div className="min-w-[180px] flex-1">
                <Input
                  label="Notes (Optional)"
                  value={payNotes}
                  onChange={(e) => setPayNotes(e.target.value)}
                  placeholder="Cash received"
                />
              </div>
              <Button onClick={handleRecordPayment}>
                <Banknote className="h-4 w-4" />
                Save Payment
              </Button>
            </div>
          </div>
        )}

        {/* Payment & Status History */}
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          {repair.statusHistory && repair.statusHistory.length > 0 && (
            <div style={{ borderColor: 'var(--border-color)' }} className="rounded border p-3">
              <div className="mb-2 text-xs font-semibold uppercase" style={{ color: 'var(--text-muted)' }}>
                Status Timeline
              </div>
              <div className="space-y-1.5 text-xs">
                {repair.statusHistory.map((h) => (
                  <div key={h.id} className="flex items-center justify-between gap-2">
                    <span>
                      {h.fromStatus ? `${h.fromStatus} → ` : ''}
                      <strong>{h.toStatus}</strong>
                    </span>
                    <span className="font-mono text-[11px]" style={{ color: 'var(--text-muted)' }}>
                      {formatDateTime(h.changedAt)}
                    </span>
                  </div>
                ))}
              </div>
            </div>
          )}

          {repair.payments && repair.payments.length > 0 && (
            <div style={{ borderColor: 'var(--border-color)' }} className="rounded border p-3">
              <div className="mb-2 text-xs font-semibold uppercase" style={{ color: 'var(--text-muted)' }}>
                Payment History
              </div>
              <div className="space-y-1.5 text-xs">
                {repair.payments.map((p) => (
                  <div key={p.id} className="flex items-center justify-between gap-2">
                    <span>{formatDate(p.paymentDate)}</span>
                    <span
                      className="font-semibold tabular-nums"
                      style={{
                        color: p.paymentType === 'refund_reversal' ? 'var(--danger)' : 'var(--success)'
                      }}
                    >
                      {p.paymentType === 'refund_reversal' ? '-' : ''}
                      {formatPKR(p.amount, currencyPrefix)}
                    </span>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>

        {/* Cancel / Refund Box */}
        {showCancelBox && !repair.isCancelled && (
          <div
            style={{ borderColor: 'var(--danger)', backgroundColor: 'var(--danger-soft)' }}
            className="rounded-md border p-3.5 space-y-3"
          >
            <div className="text-xs font-semibold" style={{ color: 'var(--danger)' }}>
              Cancel & Refund Repair
            </div>
            <Input
              label="Cancellation Reason *"
              value={cancelReason}
              onChange={(e) => setCancelReason(e.target.value)}
              placeholder="e.g. Customer declined repair"
            />
            <div className="grid grid-cols-2 gap-3">
              <Input
                label={`Refund Amount (Max ${formatPKR(repair.paidAmount, currencyPrefix)})`}
                type="number"
                min={0}
                max={repair.paidAmount}
                value={refundAmount}
                onChange={(e) => setRefundAmount(e.target.value)}
              />
              <label className="flex items-center gap-2 pt-5 text-xs">
                <input
                  type="checkbox"
                  checked={returnParts}
                  onChange={(e) => setReturnParts(e.target.checked)}
                />
                Return consumed parts to stock batches
              </label>
            </div>
            <div className="flex justify-end gap-2">
              <Button size="sm" variant="secondary" onClick={() => setShowCancelBox(false)}>
                Keep Repair
              </Button>
              <Button size="sm" variant="danger" onClick={handleCancelRepair}>
                Confirm Cancellation
              </Button>
            </div>
          </div>
        )}

        {invoices.length > 0 && (
          <div className="text-xs" style={{ color: 'var(--text-muted)' }}>
            Invoices generated:{' '}
            {invoices.map((inv) => `${inv.invoiceNumber} (${formatDateTime(inv.generatedAt)})`).join(', ')}
          </div>
        )}

        <div className="flex items-center justify-between border-t pt-3" style={{ borderColor: 'var(--border-color)' }}>
          <div>
            {!repair.isCancelled && !showCancelBox && (
              <Button variant="ghost" onClick={() => setShowCancelBox(true)}>
                <Ban className="h-4 w-4" style={{ color: 'var(--danger)' }} />
                <span style={{ color: 'var(--danger)' }}>Cancel / Refund</span>
              </Button>
            )}
          </div>
          <div className="flex gap-2">
            <Button variant="secondary" onClick={handleGeneratePdf}>
              <FileText className="h-4 w-4" />
              Download PDF Invoice
            </Button>
            <Button onClick={onClose}>Done</Button>
          </div>
        </div>
      </div>
    </Modal>
  );
}
