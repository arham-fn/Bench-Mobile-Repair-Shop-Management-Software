import React, { useEffect, useState } from 'react';
import { Plus, Trash2 } from 'lucide-react';
import {
  REPAIR_STATUSES,
  type CustomerSummary,
  type Repair,
  type RepairStatus,
  type SparePart
} from '../../shared/types';
import { Button, Input, Modal, Select, Textarea } from '../ui';
import { formatPKR } from '../../utils/format';

interface PartRowState {
  partId: number;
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

  const [customerMode, setCustomerMode] = useState<'existing' | 'new'>('existing');
  const [customerId, setCustomerId] = useState<string>('');
  const [newCustomerName, setNewCustomerName] = useState('');
  const [newCustomerPhone, setNewCustomerPhone] = useState('');

  const [mobileBrand, setMobileBrand] = useState('');
  const [mobileModel, setMobileModel] = useState('');
  const [reportedIssue, setReportedIssue] = useState('');
  const [diagnosisNotes, setDiagnosisNotes] = useState('');
  const [status, setStatus] = useState<RepairStatus>('Received');
  const [repairCharges, setRepairCharges] = useState('0');
  const [initialPayment, setInitialPayment] = useState('0');
  const [parts, setParts] = useState<PartRowState[]>([]);
  const [saving, setSaving] = useState(false);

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
          setReportedIssue(repair.reportedIssue);
          setDiagnosisNotes(repair.diagnosisNotes || '');
          setStatus(repair.status);
          setRepairCharges(String(repair.repairCharges));
          setInitialPayment(String(repair.paidAmount));
          setParts(
            (repair.parts || []).map((p) => ({
              partId: p.partId,
              quantityRequired: p.quantityRequired,
              quantityUsed: p.quantityUsed
            }))
          );
        } else {
          setCustomerMode(custs.length > 0 ? 'existing' : 'new');
          setCustomerId(custs[0] ? String(custs[0].id) : '');
          setNewCustomerName('');
          setNewCustomerPhone('');
          setMobileBrand('');
          setMobileModel('');
          setReportedIssue('');
          setDiagnosisNotes('');
          setStatus('Received');
          setRepairCharges('0');
          setInitialPayment('0');
          setParts([]);
        }
      })
      .catch((err) => onNotifyError(err instanceof Error ? err.message : 'Failed to load form data.'));
  }, [open, repair, onNotifyError]);

  const addPartRow = () => {
    if (partsCatalog.length === 0) return;
    const unused = partsCatalog.find((sp) => !parts.some((p) => p.partId === sp.id));
    const target = unused || partsCatalog[0];
    setParts([...parts, { partId: target.id, quantityRequired: 1, quantityUsed: 0 }]);
  };

  const getAvailabilityBadge = (partId: number, qtyRequired: number, qtyUsed: number) => {
    const sp = partsCatalog.find((p) => p.id === partId);
    if (!sp) return null;
    const oldUsed = repair?.parts?.find((op) => op.partId === partId)?.quantityUsed ?? 0;
    const effectiveAvail = sp.quantityAvailable + oldUsed;
    const needed = Math.max(qtyRequired, qtyUsed);

    if (effectiveAvail >= needed) {
      return (
        <span className="text-[11px] font-medium" style={{ color: 'var(--success)' }}>
          Available ({sp.quantityAvailable} in stock)
        </span>
      );
    }
    if (effectiveAvail > 0) {
      return (
        <span className="text-[11px] font-medium" style={{ color: 'var(--warning)' }}>
          Partially available ({sp.quantityAvailable} in stock)
        </span>
      );
    }
    return (
      <span className="text-[11px] font-medium" style={{ color: 'var(--danger)' }}>
        Unavailable (0 in stock)
      </span>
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
      const initialPayNum = Number(initialPayment) || 0;

      if (repair) {
        await window.posApi.updateRepair(repair.id, {
          customerId: resolvedCustomerId,
          mobileBrand,
          mobileModel,
          reportedIssue,
          diagnosisNotes: diagnosisNotes || null,
          status,
          repairCharges: chargesNum,
          parts
        });
      } else {
        await window.posApi.createRepair({
          customerId: resolvedCustomerId,
          mobileBrand,
          mobileModel,
          reportedIssue,
          diagnosisNotes: diagnosisNotes || null,
          status,
          repairCharges: chargesNum,
          initialPayment: initialPayNum,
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

        {/* Device & Issue */}
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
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

        {/* Spare Parts */}
        <div
          style={{ borderColor: 'var(--border-color)' }}
          className="rounded-md border p-3.5"
        >
          <div className="mb-2.5 flex items-center justify-between">
            <span className="text-xs font-semibold uppercase tracking-wide" style={{ color: 'var(--text-secondary)' }}>
              Spare Parts Required & Used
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
              {parts.map((row, idx) => (
                <div
                  key={`${row.partId}-${idx}`}
                  style={{ backgroundColor: 'var(--bg-surface-muted)', borderColor: 'var(--border-color)' }}
                  className="grid grid-cols-12 items-end gap-2 rounded border p-2.5"
                >
                  <div className="col-span-6">
                    <Select
                      label="Part"
                      value={String(row.partId)}
                      onChange={(e) => {
                        const next = [...parts];
                        next[idx] = { ...row, partId: Number(e.target.value) };
                        setParts(next);
                      }}
                    >
                      {partsCatalog.map((sp) => (
                        <option key={sp.id} value={sp.id}>
                          {sp.name} (Stock: {sp.quantityAvailable})
                        </option>
                      ))}
                    </Select>
                    <div className="mt-1">
                      {getAvailabilityBadge(row.partId, row.quantityRequired, row.quantityUsed)}
                    </div>
                  </div>
                  <div className="col-span-2">
                    <Input
                      label="Required"
                      type="number"
                      min={0}
                      value={row.quantityRequired}
                      onChange={(e) => {
                        const next = [...parts];
                        next[idx] = { ...row, quantityRequired: Math.max(0, Number(e.target.value) || 0) };
                        setParts(next);
                      }}
                    />
                  </div>
                  <div className="col-span-3">
                    <Input
                      label="Actually Used"
                      type="number"
                      min={0}
                      value={row.quantityUsed}
                      onChange={(e) => {
                        const next = [...parts];
                        next[idx] = { ...row, quantityUsed: Math.max(0, Number(e.target.value) || 0) };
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
              ))}
            </div>
          )}
        </div>

        {/* Charges & Payment */}
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
          <Input
            label="Repair Charges (PKR) *"
            type="number"
            min={0}
            value={repairCharges}
            onChange={(e) => setRepairCharges(e.target.value)}
            required
          />
          {!repair ? (
            <Input
              label="Amount Paid Now (PKR)"
              type="number"
              min={0}
              value={initialPayment}
              onChange={(e) => setInitialPayment(e.target.value)}
            />
          ) : (
            <Input label="Paid So Far" value={formatPKR(repair.paidAmount, currencyPrefix)} disabled />
          )}
          <Input
            label="Remaining Balance"
            value={formatPKR(balanceVal, currencyPrefix)}
            disabled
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
