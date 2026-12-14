import React, { useEffect, useState } from 'react';
import { Plus, Trash2 } from 'lucide-react';
import {
  REPAIR_STATUSES,
  type CustomerSummary,
  type InventorySourceType,
  type PartBatch,
  type Repair,
  type RepairStatus,
  type SparePart
} from '../../shared/types';
import { Button, Input, Modal, Select, SourceBadge, Textarea } from '../ui';
import { formatPKR } from '../../utils/format';

interface PartRowState {
  partId: number;
  sourceType: InventorySourceType;
  sourceBatchId: number | null;
  quantityRequired: number;
  quantityUsed: number;
}

export function RepairFormModal({
  open,
  repair,
  currencyPrefix,
  onClose,
  onSaved,
  onNotifyError
}: {
  open: boolean;
  repair: Repair | null;
  currencyPrefix: string;
  onClose: () => void;
  onSaved: () => void;
  onNotifyError: (msg: string) => void;
}) {
  const [customers, setCustomers] = useState<CustomerSummary[]>([]);
  const [partsCatalog, setPartsCatalog] = useState<SparePart[]>([]);
  const [batchesByPart, setBatchesByPart] = useState<Record<number, PartBatch[]>>({});

  const [customerMode, setCustomerMode] = useState<'existing' | 'new'>('existing');
  const [customerId, setCustomerId] = useState<string>('');
  const [newCustomerName, setNewCustomerName] = useState('');
  const [newCustomerPhone, setNewCustomerPhone] = useState('');

  const [mobileBrand, setMobileBrand] = useState('');
  const [mobileModel, setMobileModel] = useState('');
  const [imei, setImei] = useState('');
  const [reportedIssue, setReportedIssue] = useState('');
  const [diagnosisNotes, setDiagnosisNotes] = useState('');
  const [status, setStatus] = useState<RepairStatus>('Received');
  const [estimatedCharges, setEstimatedCharges] = useState('0');
  const [repairCharges, setRepairCharges] = useState('0');
  const [initialPayment, setInitialPayment] = useState('0');
  const [estimatedCompletionDate, setEstimatedCompletionDate] = useState('');
  const [warrantyDays, setWarrantyDays] = useState('0');
  const [parts, setParts] = useState<PartRowState[]>([]);
  const [saving, setSaving] = useState(false);

  const loadBatchesForPart = async (partId: number) => {
    try {
      const batches = await window.posApi.listPartBatches(partId);
      setBatchesByPart((prev) => ({ ...prev, [partId]: batches }));
    } catch {
      // ignore
    }
  };

  useEffect(() => {
    if (!open) return;
    Promise.all([window.posApi.listCustomers(), window.posApi.listSpareParts()])
      .then(([custs, spares]) => {
        setCustomers(custs);
        setPartsCatalog(spares);

        if (repair) {
          setCustomerMode('existing');
          setCustomerId(String(repair.customerId));
          setMobileBrand(repair.mobileBrand);
          setMobileModel(repair.mobileModel);
          setImei(repair.imei || '');
          setReportedIssue(repair.reportedIssue);
          setDiagnosisNotes(repair.diagnosisNotes || '');
          setStatus(repair.status);
          setEstimatedCharges(String(repair.estimatedCharges ?? repair.repairCharges));
          setRepairCharges(String(repair.repairCharges));
          setInitialPayment(String(repair.paidAmount));
          setEstimatedCompletionDate(repair.estimatedCompletionDate || '');
          setWarrantyDays(String(repair.warrantyDays ?? 0));
          const mapped = (repair.parts || []).map((p) => ({
            partId: p.partId,
            sourceType: p.sourceType || ('purchased' as InventorySourceType),
            sourceBatchId: p.sourceBatchId ?? null,
            quantityRequired: p.quantityRequired,
            quantityUsed: p.quantityUsed
          }));
          setParts(mapped);
          mapped.forEach((m) => void loadBatchesForPart(m.partId));
        } else {
          setCustomerMode(custs.length > 0 ? 'existing' : 'new');
          setCustomerId(custs[0] ? String(custs[0].id) : '');
          setNewCustomerName('');
          setNewCustomerPhone('');
          setMobileBrand('');
          setMobileModel('');
          setImei('');
          setReportedIssue('');
          setDiagnosisNotes('');
          setStatus('Received');
          setEstimatedCharges('0');
          setRepairCharges('0');
          setInitialPayment('0');
          setEstimatedCompletionDate('');
          setWarrantyDays('0');
          setParts([]);
        }
      })
      .catch((err) => onNotifyError(err instanceof Error ? err.message : 'Failed to load form data.'));
  }, [open, repair, onNotifyError]);

  const addPartRow = () => {
    if (partsCatalog.length === 0) return;
    const target = partsCatalog[0];
    const defaultSource: InventorySourceType =
      target.purchasedQuantity > 0
        ? 'purchased'
        : target.recoveredQuantity > 0
          ? 'recovered'
          : 'purchased';
    setParts([
      ...parts,
      {
        partId: target.id,
        sourceType: defaultSource,
        sourceBatchId: null,
        quantityRequired: 1,
        quantityUsed: 0
      }
    ]);
    void loadBatchesForPart(target.id);
  };

  const getSourceAvailabilityText = (row: PartRowState) => {
    const sp = partsCatalog.find((p) => p.id === row.partId);
    if (!sp) return null;
    const avail = row.sourceType === 'recovered' ? sp.recoveredQuantity : sp.purchasedQuantity;
    const unitCost = row.sourceType === 'recovered' ? sp.recoveredAvgCost : sp.purchasedAvgCost;
    const oldUsed =
      repair?.parts?.find(
        (op) =>
          op.partId === row.partId &&
          (op.sourceType || 'purchased') === row.sourceType &&
          (op.sourceBatchId ?? null) === (row.sourceBatchId ?? null)
      )?.quantityUsed ?? 0;
    const effective = avail + oldUsed;
    const needed = Math.max(row.quantityRequired, row.quantityUsed);

    return (
      <div className="mt-1 flex flex-wrap items-center gap-2 text-[11px]">
        <SourceBadge source={row.sourceType} />
        <span style={{ color: effective >= needed ? 'var(--success)' : effective > 0 ? 'var(--warning)' : 'var(--danger)' }}>
          {avail} in {row.sourceType} stock
        </span>
        <span style={{ color: 'var(--text-muted)' }}>
          • Est. Unit: {formatPKR(unitCost, currencyPrefix)}
        </span>
      </div>
    );
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    try {
      let resolvedCustomerId = Number(customerId);
      if (customerMode === 'new') {
        const created = await window.posApi.createCustomer({
          name: newCustomerName,
          phone: newCustomerPhone || null
        });
        resolvedCustomerId = created.id;
      }

      if (!resolvedCustomerId) {
        throw new Error('Please select or create a customer.');
      }

      const chargesNum = Number(repairCharges) || 0;
      const estNum = Number(estimatedCharges) || chargesNum;
      const initialPayNum = Number(initialPayment) || 0;
      const warrantyNum = Math.max(0, Math.floor(Number(warrantyDays) || 0));

      if (repair) {
        await window.posApi.updateRepair(repair.id, {
          customerId: resolvedCustomerId,
          mobileBrand,
          mobileModel,
          imei: imei || null,
          reportedIssue,
          diagnosisNotes: diagnosisNotes || null,
          status,
          estimatedCharges: estNum,
          repairCharges: chargesNum,
          estimatedCompletionDate: estimatedCompletionDate || null,
          warrantyDays: warrantyNum,
          parts
        });
      } else {
        await window.posApi.createRepair({
          customerId: resolvedCustomerId,
          mobileBrand,
          mobileModel,
          imei: imei || null,
          reportedIssue,
          diagnosisNotes: diagnosisNotes || null,
          status,
          estimatedCharges: estNum,
          repairCharges: chargesNum,
          initialPayment: initialPayNum,
          estimatedCompletionDate: estimatedCompletionDate || null,
          warrantyDays: warrantyNum,
          parts
        });
      }
      onSaved();
      onClose();
    } catch (err) {
      onNotifyError(err instanceof Error ? err.message : 'Failed to save repair.');
    } finally {
      setSaving(false);
    }
  };

  const chargesVal = Number(repairCharges) || 0;
  const paidVal = repair ? repair.paidAmount : Number(initialPayment) || 0;
  const balanceVal = Math.max(0, chargesVal - paidVal);

  return (
    <Modal
      open={open}
      title={repair ? `Edit Repair ${repair.repairCode}` : 'New Repair Job'}
      onClose={onClose}
      widthClass="max-w-3xl"
    >
      <form onSubmit={handleSubmit} className="space-y-4">
        {/* Customer Section */}
        <div
          style={{ borderColor: 'var(--border-color)', backgroundColor: 'var(--bg-surface-muted)' }}
          className="rounded-md border p-3.5"
        >
          <div className="mb-2.5 flex items-center justify-between">
            <span className="text-xs font-semibold uppercase tracking-wide" style={{ color: 'var(--text-secondary)' }}>
              Customer Information
            </span>
            {!repair && (
              <div className="flex gap-2 text-xs">
                <button
                  type="button"
                  onClick={() => setCustomerMode('existing')}
                  className="font-medium underline"
                  style={{ color: customerMode === 'existing' ? 'var(--accent-text)' : 'var(--text-muted)' }}
                >
                  Existing Customer
                </button>
                <button
                  type="button"
                  onClick={() => setCustomerMode('new')}
                  className="font-medium underline"
                  style={{ color: customerMode === 'new' ? 'var(--accent-text)' : 'var(--text-muted)' }}
                >
                  + New Customer
                </button>
              </div>
            )}
          </div>

          {customerMode === 'existing' ? (
            <Select
              label="Select Customer"
              value={customerId}
              onChange={(e) => setCustomerId(e.target.value)}
              required
            >
              <option value="">-- Choose customer --</option>
              {customers.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.name} {c.phone ? `(${c.phone})` : ''}
                </option>
              ))}
            </Select>
          ) : (
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <Input
                label="Customer Name *"
                value={newCustomerName}
                onChange={(e) => setNewCustomerName(e.target.value)}
                placeholder="e.g. Ali Khan"
                required
              />
              <Input
                label="Phone Number"
                value={newCustomerPhone}
                onChange={(e) => setNewCustomerPhone(e.target.value)}
                placeholder="e.g. 0300-1234567"
              />
            </div>
          )}
        </div>

        {/* Device & Schedule */}
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-5">
          <Input
            label="Mobile Brand *"
            value={mobileBrand}
            onChange={(e) => setMobileBrand(e.target.value)}
            placeholder="e.g. Samsung"
            required
          />
          <Input
            label="Mobile Model *"
            value={mobileModel}
            onChange={(e) => setMobileModel(e.target.value)}
            placeholder="e.g. Galaxy A54"
            required
          />
          <Input
            label="IMEI (Optional)"
            value={imei}
            onChange={(e) => setImei(e.target.value)}
            placeholder="Leave blank if N/A"
          />
          <Select
            label="Repair Status"
            value={status}
            onChange={(e) => setStatus(e.target.value as RepairStatus)}
          >
            {REPAIR_STATUSES.map((s) => (
              <option key={s} value={s}>
                {s}
              </option>
            ))}
          </Select>
          <Input
            label="Est. Completion"
            type="date"
            value={estimatedCompletionDate}
            onChange={(e) => setEstimatedCompletionDate(e.target.value)}
          />
        </div>

        <Input
          label="Reported Issue *"
          value={reportedIssue}
          onChange={(e) => setReportedIssue(e.target.value)}
          placeholder="e.g. Broken LCD, no display"
          required
        />

        <Textarea
          label="Diagnosis / Repair Notes (Optional)"
          rows={2}
          value={diagnosisNotes}
          onChange={(e) => setDiagnosisNotes(e.target.value)}
          placeholder="Optional technician notes..."
        />

        {/* Source-Aware Spare Parts */}
        <div style={{ borderColor: 'var(--border-color)' }} className="rounded-md border p-3.5">
          <div className="mb-2.5 flex items-center justify-between">
            <span className="text-xs font-semibold uppercase tracking-wide" style={{ color: 'var(--text-secondary)' }}>
              Spare Parts Required & Used (Purchased vs. Recovered)
            </span>
            <Button
              type="button"
              size="sm"
              variant="secondary"
              onClick={addPartRow}
              disabled={partsCatalog.length === 0}
            >
              <Plus className="h-3.5 w-3.5" />
              Add Part
            </Button>
          </div>

          {parts.length === 0 ? (
            <div className="text-xs" style={{ color: 'var(--text-muted)' }}>
              {partsCatalog.length === 0
                ? 'No spare parts in inventory yet. Add parts in the Inventory module.'
                : 'No spare parts attached to this repair.'}
            </div>
          ) : (
            <div className="space-y-2.5">
              {parts.map((row, idx) => {
                const batches = (batchesByPart[row.partId] || []).filter(
                  (b) => b.sourceType === row.sourceType
                );
                return (
                  <div
                    key={`${row.partId}-${idx}`}
                    style={{ backgroundColor: 'var(--bg-surface-muted)', borderColor: 'var(--border-color)' }}
                    className="space-y-2 rounded border p-2.5"
                  >
                    <div className="grid grid-cols-12 items-end gap-2">
                      <div className="col-span-5">
                        <Select
                          label="Part"
                          value={String(row.partId)}
                          onChange={(e) => {
                            const newPartId = Number(e.target.value);
                            const next = [...parts];
                            next[idx] = { ...row, partId: newPartId, sourceBatchId: null };
                            setParts(next);
                            void loadBatchesForPart(newPartId);
                          }}
                        >
                          {partsCatalog.map((sp) => (
                            <option key={sp.id} value={sp.id}>
                              {sp.name} (Pur: {sp.purchasedQuantity} | Rec: {sp.recoveredQuantity})
                            </option>
                          ))}
                        </Select>
                      </div>
                      <div className="col-span-3">
                        <Select
                          label="Source"
                          value={row.sourceType}
                          onChange={(e) => {
                            const next = [...parts];
                            next[idx] = {
                              ...row,
                              sourceType: e.target.value as InventorySourceType,
                              sourceBatchId: null
                            };
                            setParts(next);
                          }}
                        >
                          <option value="purchased">Purchased</option>
                          <option value="recovered">Recovered</option>
                        </Select>
                      </div>
                      <div className="col-span-2">
                        <Input
                          label="Req."
                          type="number"
                          min={0}
                          value={row.quantityRequired}
                          onChange={(e) => {
                            const next = [...parts];
                            next[idx] = {
                              ...row,
                              quantityRequired: Math.max(0, Number(e.target.value) || 0)
                            };
                            setParts(next);
                          }}
                        />
                      </div>
                      <div className="col-span-1">
                        <Input
                          label="Used"
                          type="number"
                          min={0}
                          value={row.quantityUsed}
                          onChange={(e) => {
                            const next = [...parts];
                            next[idx] = {
                              ...row,
                              quantityUsed: Math.max(0, Number(e.target.value) || 0)
                            };
                            setParts(next);
                          }}
                        />
                      </div>
                      <div className="col-span-1 flex justify-end pb-1">
                        <button
                          type="button"
                          onClick={() => setParts(parts.filter((_, i) => i !== idx))}
                          className="rounded p-1.5 hover:opacity-75"
                          style={{ color: 'var(--danger)' }}
                          title="Remove part"
                        >
                          <Trash2 className="h-4 w-4" />
                        </button>
                      </div>
                    </div>

                    {batches.length > 0 && (
                      <Select
                        label="Stock Batch (Optional — FIFO if Auto)"
                        value={row.sourceBatchId ? String(row.sourceBatchId) : ''}
                        onChange={(e) => {
                          const next = [...parts];
                          next[idx] = {
                            ...row,
                            sourceBatchId: e.target.value ? Number(e.target.value) : null
                          };
                          setParts(next);
                        }}
                      >
                        <option value="">Auto (Oldest batch FIFO)</option>
                        {batches.map((b) => (
                          <option key={`${b.sourceType}-${b.batchId}`} value={b.batchId}>
                            {b.label} — {b.quantityRemaining} avail @ {formatPKR(b.unitCost, currencyPrefix)}
                            {b.conditionStatus ? ` [${b.conditionStatus}]` : ''}
                          </option>
                        ))}
                      </Select>
                    )}

                    {getSourceAvailabilityText(row)}
                  </div>
                );
              })}
            </div>
          )}
        </div>

        {/* Charges, Warranty & Payment */}
        <div className="grid grid-cols-2 gap-3 sm:grid-cols-5">
          <Input
            label="Est. Charges"
            type="number"
            min={0}
            value={estimatedCharges}
            onChange={(e) => setEstimatedCharges(e.target.value)}
          />
          <Input
            label="Final Charges *"
            type="number"
            min={0}
            value={repairCharges}
            onChange={(e) => setRepairCharges(e.target.value)}
            required
          />
          {!repair ? (
            <Input
              label="Advance Paid"
              type="number"
              min={0}
              value={initialPayment}
              onChange={(e) => setInitialPayment(e.target.value)}
            />
          ) : (
            <Input label="Paid So Far" value={formatPKR(repair.paidAmount, currencyPrefix)} disabled />
          )}
          <Input label="Balance Due" value={formatPKR(balanceVal, currencyPrefix)} disabled />
          <Input
            label="Warranty (Days)"
            type="number"
            min={0}
            value={warrantyDays}
            onChange={(e) => setWarrantyDays(e.target.value)}
          />
        </div>

        <div className="flex justify-end gap-2 pt-2">
          <Button type="button" variant="secondary" onClick={onClose}>
            Cancel
          </Button>
          <Button type="submit" disabled={saving}>
            {saving ? 'Saving...' : repair ? 'Save Changes' : 'Create Repair'}
          </Button>
        </div>
      </form>
    </Modal>
  );
}
