import React, { useCallback, useEffect, useState } from 'react';
import { Pencil, Plus, Search, ShoppingBag, SlidersHorizontal } from 'lucide-react';
import type {
  PartConsumption,
  PartPurchase,
  SparePart,
  StockAdjustment
} from '../shared/types';
import { Button, Card, EmptyState, Input, Modal, Select, StatCard } from '../components/ui';
import { formatPKR, formatDateTime, todayIso } from '../utils/format';

export function InventoryPage({
  currencyPrefix,
  onNotifySuccess,
  onNotifyError
}: {
  currencyPrefix: string;
  onNotifySuccess: (msg: string) => void;
  onNotifyError: (msg: string) => void;
}) {
  const [tab, setTab] = useState<'parts' | 'purchases' | 'consumption'>('parts');
  const [parts, setParts] = useState<SparePart[]>([]);
  const [purchases, setPurchases] = useState<PartPurchase[]>([]);
  const [consumption, setConsumption] = useState<PartConsumption[]>([]);
  const [adjustments, setAdjustments] = useState<StockAdjustment[]>([]);
  const [search, setSearch] = useState('');

  // Part modal
  const [partModalOpen, setPartModalOpen] = useState(false);
  const [editingPart, setEditingPart] = useState<SparePart | null>(null);
  const [pName, setPName] = useState('');
  const [pCategory, setPCategory] = useState('Display');
  const [pModel, setPModel] = useState('');
  const [pMinStock, setPMinStock] = useState('2');
  const [pInitQty, setPInitQty] = useState('0');
  const [pInitCost, setPInitCost] = useState('0');

  // Purchase modal
  const [purchaseModalOpen, setPurchaseModalOpen] = useState(false);
  const [purPartId, setPurPartId] = useState('');
  const [purQty, setPurQty] = useState('1');
  const [purUnitCost, setPurUnitCost] = useState('0');
  const [purSupplier, setPurSupplier] = useState('');
  const [purDate, setPurDate] = useState(todayIso());
  const [purNotes, setPurNotes] = useState('');

  // Adjust modal
  const [adjustPart, setAdjustPart] = useState<SparePart | null>(null);
  const [adjDelta, setAdjDelta] = useState('0');
  const [adjReason, setAdjReason] = useState('');

  const load = useCallback(async () => {
    try {
      const [sp, pur, con, adj] = await Promise.all([
        window.posApi.listSpareParts(search),
        window.posApi.listPartPurchases(),
        window.posApi.listPartConsumption(),
        window.posApi.listStockAdjustments()
      ]);
      setParts(sp);
      setPurchases(pur);
      setConsumption(con);
      setAdjustments(adj);
    } catch (err) {
      onNotifyError(err instanceof Error ? err.message : 'Failed to load inventory.');
    }
  }, [search, onNotifyError]);

  useEffect(() => {
    void load();
  }, [load]);

  const lowStockCount = parts.filter((p) => p.quantityAvailable <= p.minStockThreshold).length;
  const totalUnits = parts.reduce((s, p) => s + p.quantityAvailable, 0);
  const totalStockValue = parts.reduce((s, p) => s + p.quantityAvailable * p.avgUnitCost, 0);

  const openNewPart = () => {
    setEditingPart(null);
    setPName('');
    setPCategory('Display');
    setPModel('');
    setPMinStock('2');
    setPInitQty('0');
    setPInitCost('0');
    setPartModalOpen(true);
  };

  const openEditPart = (p: SparePart) => {
    setEditingPart(p);
    setPName(p.name);
    setPCategory(p.category);
    setPModel(p.compatibleModel || '');
    setPMinStock(String(p.minStockThreshold));
    setPartModalOpen(true);
  };

  const savePart = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      if (editingPart) {
        await window.posApi.updateSparePart(editingPart.id, {
          name: pName,
          category: pCategory,
          compatibleModel: pModel || null,
          minStockThreshold: Number(pMinStock) || 0
        });
        onNotifySuccess('Spare part updated.');
      } else {
        await window.posApi.createSparePart({
          name: pName,
          category: pCategory,
          compatibleModel: pModel || null,
          minStockThreshold: Number(pMinStock) || 0,
          initialQuantity: Number(pInitQty) || 0,
          initialUnitCost: Number(pInitCost) || 0
        });
        onNotifySuccess('Spare part added.');
      }
      setPartModalOpen(false);
      await load();
    } catch (err) {
      onNotifyError(err instanceof Error ? err.message : 'Failed to save part.');
    }
  };

  const openPurchaseModal = (defaultPartId?: number) => {
    setPurPartId(String(defaultPartId || parts[0]?.id || ''));
    setPurQty('1');
    const target = parts.find((p) => p.id === (defaultPartId || parts[0]?.id));
    setPurUnitCost(String(target?.lastPurchaseCost || 0));
    setPurSupplier('');
    setPurDate(todayIso());
    setPurNotes('');
    setPurchaseModalOpen(true);
  };

  const savePurchase = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      await window.posApi.recordPartPurchase({
        partId: Number(purPartId),
        quantity: Number(purQty),
        unitCost: Number(purUnitCost),
        supplier: purSupplier || null,
        purchaseDate: purDate,
        notes: purNotes || null
      });
      onNotifySuccess('Purchase recorded and stock updated.');
      setPurchaseModalOpen(false);
      await load();
    } catch (err) {
      onNotifyError(err instanceof Error ? err.message : 'Failed to record purchase.');
    }
  };

  const saveAdjustment = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!adjustPart) return;
    try {
      await window.posApi.adjustStock({
        partId: adjustPart.id,
        quantityDelta: Number(adjDelta),
        reason: adjReason
      });
      onNotifySuccess('Stock adjustment saved.');
      setAdjustPart(null);
      await load();
    } catch (err) {
      onNotifyError(err instanceof Error ? err.message : 'Failed to adjust stock.');
    }
  };

  return (
    <div className="space-y-5">
      {/* Overview Cards */}
      <div className="grid grid-cols-2 gap-4 lg:grid-cols-4">
        <StatCard label="Total Spare Parts" value={String(parts.length)} />
        <StatCard label="Total Units in Stock" value={String(totalUnits)} />
        <StatCard
          label="Inventory Value (Avg Cost)"
          value={formatPKR(totalStockValue, currencyPrefix)}
          tone="accent"
        />
        <StatCard
          label="Low-Stock Items"
          value={String(lowStockCount)}
          tone={lowStockCount > 0 ? 'danger' : 'default'}
        />
      </div>

      {/* Tabs & Actions */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-1 rounded-md border p-1" style={{ borderColor: 'var(--border-color)', backgroundColor: 'var(--bg-surface)' }}>
          {(
            [
              ['parts', 'Spare Parts'],
              ['purchases', 'Purchase History'],
              ['consumption', 'Consumption & Adjustments']
            ] as const
          ).map(([id, label]) => (
            <button
              key={id}
              type="button"
              onClick={() => setTab(id)}
              style={{
                backgroundColor: tab === id ? 'var(--accent)' : 'transparent',
                color: tab === id ? 'var(--accent-contrast)' : 'var(--text-secondary)'
              }}
              className="h-7 rounded px-3 text-xs font-medium transition-colors"
            >
              {label}
            </button>
          ))}
        </div>

        <div className="flex items-center gap-2">
          <Button variant="secondary" onClick={() => openPurchaseModal()} disabled={parts.length === 0}>
            <ShoppingBag className="h-4 w-4" />
            Record Purchase
          </Button>
          <Button onClick={openNewPart}>
            <Plus className="h-4 w-4" />
            Add Spare Part
          </Button>
        </div>
      </div>

      {tab === 'parts' && (
        <>
          <div className="relative w-72">
            <Search
              className="pointer-events-none absolute left-3 top-2.5 h-4 w-4"
              style={{ color: 'var(--text-muted)' }}
            />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search part, category, model..."
              style={{
                backgroundColor: 'var(--bg-surface)',
                color: 'var(--text-primary)',
                borderColor: 'var(--border-strong)'
              }}
              className="h-9 w-full rounded-md border pl-9 pr-3 text-sm outline-none"
            />
          </div>

          <Card className="overflow-hidden">
            {parts.length === 0 ? (
              <EmptyState
                title="No spare parts yet"
                description="Add mobile spare parts to track stock, purchases, and repair consumption."
                action={
                  <Button onClick={openNewPart}>
                    <Plus className="h-4 w-4" />
                    Add Spare Part
                  </Button>
                }
              />
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full border-collapse text-left text-[13px]">
                  <thead>
                    <tr
                      style={{
                        backgroundColor: 'var(--bg-surface-muted)',
                        borderColor: 'var(--border-color)',
                        color: 'var(--text-secondary)'
                      }}
                      className="border-b text-xs font-semibold"
                    >
                      <th className="px-4 py-2.5">Part Name</th>
                      <th className="px-4 py-2.5">Category</th>
                      <th className="px-4 py-2.5">Compatible Model</th>
                      <th className="px-4 py-2.5 text-right">Available</th>
                      <th className="px-4 py-2.5 text-right">Avg Unit Cost</th>
                      <th className="px-4 py-2.5 text-right">Last Cost</th>
                      <th className="px-4 py-2.5 text-right">Actions</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y" style={{ borderColor: 'var(--border-color)' }}>
                    {parts.map((p) => {
                      const isLow = p.quantityAvailable <= p.minStockThreshold;
                      return (
                        <tr key={p.id} style={{ borderColor: 'var(--border-color)' }}>
                          <td className="px-4 py-2.5 font-medium">{p.name}</td>
                          <td className="px-4 py-2.5" style={{ color: 'var(--text-secondary)' }}>
                            {p.category}
                          </td>
                          <td className="px-4 py-2.5" style={{ color: 'var(--text-muted)' }}>
                            {p.compatibleModel || '—'}
                          </td>
                          <td
                            className="px-4 py-2.5 text-right font-semibold tabular-nums"
                            style={{ color: isLow ? 'var(--danger)' : 'var(--text-primary)' }}
                          >
                            {p.quantityAvailable} {isLow ? `(Low ≤ ${p.minStockThreshold})` : ''}
                          </td>
                          <td className="px-4 py-2.5 text-right tabular-nums">
                            {formatPKR(p.avgUnitCost, currencyPrefix)}
                          </td>
                          <td className="px-4 py-2.5 text-right tabular-nums">
                            {formatPKR(p.lastPurchaseCost, currencyPrefix)}
                          </td>
                          <td className="px-4 py-2.5 text-right whitespace-nowrap">
                            <div className="inline-flex items-center gap-1">
                              <Button
                                size="sm"
                                variant="secondary"
                                onClick={() => openPurchaseModal(p.id)}
                              >
                                + Buy
                              </Button>
                              <Button
                                size="sm"
                                variant="ghost"
                                onClick={() => {
                                  setAdjustPart(p);
                                  setAdjDelta('0');
                                  setAdjReason('');
                                }}
                                title="Manual Stock Adjustment"
                              >
                                <SlidersHorizontal className="h-3.5 w-3.5" />
                              </Button>
                              <Button size="sm" variant="ghost" onClick={() => openEditPart(p)}>
                                <Pencil className="h-3.5 w-3.5" />
                              </Button>
                            </div>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            )}
          </Card>
        </>
      )}

      {tab === 'purchases' && (
        <Card className="overflow-hidden">
          {purchases.length === 0 ? (
            <EmptyState
              title="No purchases recorded"
              description="Record a part purchase to increase inventory and calculate weighted average cost."
            />
          ) : (
            <table className="w-full border-collapse text-left text-[13px]">
              <thead>
                <tr
                  style={{
                    backgroundColor: 'var(--bg-surface-muted)',
                    borderColor: 'var(--border-color)',
                    color: 'var(--text-secondary)'
                  }}
                  className="border-b text-xs font-semibold"
                >
                  <th className="px-4 py-2.5">Date</th>
                  <th className="px-4 py-2.5">Part</th>
                  <th className="px-4 py-2.5">Supplier</th>
                  <th className="px-4 py-2.5 text-right">Qty</th>
                  <th className="px-4 py-2.5 text-right">Unit Cost</th>
                  <th className="px-4 py-2.5 text-right">Total Cost</th>
                </tr>
              </thead>
              <tbody className="divide-y" style={{ borderColor: 'var(--border-color)' }}>
                {purchases.map((pur) => (
                  <tr key={pur.id} style={{ borderColor: 'var(--border-color)' }}>
                    <td className="px-4 py-2.5">{pur.purchaseDate}</td>
                    <td className="px-4 py-2.5 font-medium">{pur.partName}</td>
                    <td className="px-4 py-2.5" style={{ color: 'var(--text-muted)' }}>
                      {pur.supplier || '—'}
                    </td>
                    <td className="px-4 py-2.5 text-right tabular-nums">{pur.quantity}</td>
                    <td className="px-4 py-2.5 text-right tabular-nums">
                      {formatPKR(pur.unitCost, currencyPrefix)}
                    </td>
                    <td className="px-4 py-2.5 text-right font-medium tabular-nums">
                      {formatPKR(pur.totalCost, currencyPrefix)}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </Card>
      )}

      {tab === 'consumption' && (
        <div className="space-y-4">
          <Card className="overflow-hidden">
            <div className="border-b px-4 py-2.5 text-xs font-semibold uppercase" style={{ borderColor: 'var(--border-color)', color: 'var(--text-secondary)' }}>
              Parts Used in Repairs
            </div>
            {consumption.length === 0 ? (
              <div className="p-6 text-center text-xs" style={{ color: 'var(--text-muted)' }}>
                No parts consumed in repairs yet.
              </div>
            ) : (
              <table className="w-full border-collapse text-left text-[13px]">
                <thead>
                  <tr
                    style={{ backgroundColor: 'var(--bg-surface-muted)', borderColor: 'var(--border-color)', color: 'var(--text-secondary)' }}
                    className="border-b text-xs font-semibold"
                  >
                    <th className="px-4 py-2">Time</th>
                    <th className="px-4 py-2">Repair</th>
                    <th className="px-4 py-2">Part</th>
                    <th className="px-4 py-2 text-right">Qty Delta</th>
                    <th className="px-4 py-2 text-right">Total Cost</th>
                    <th className="px-4 py-2">Reason</th>
                  </tr>
                </thead>
                <tbody className="divide-y" style={{ borderColor: 'var(--border-color)' }}>
                  {consumption.map((c) => (
                    <tr key={c.id} style={{ borderColor: 'var(--border-color)' }}>
                      <td className="px-4 py-2 text-xs">{formatDateTime(c.createdAt)}</td>
                      <td className="px-4 py-2 font-medium">{c.repairCode}</td>
                      <td className="px-4 py-2">{c.partName}</td>
                      <td className="px-4 py-2 text-right tabular-nums">{c.quantityDelta}</td>
                      <td className="px-4 py-2 text-right tabular-nums">
                        {formatPKR(c.totalCost, currencyPrefix)}
                      </td>
                      <td className="px-4 py-2 text-xs" style={{ color: 'var(--text-muted)' }}>
                        {c.reason}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            )}
          </Card>

          {adjustments.length > 0 && (
            <Card className="overflow-hidden">
              <div className="border-b px-4 py-2.5 text-xs font-semibold uppercase" style={{ borderColor: 'var(--border-color)', color: 'var(--text-secondary)' }}>
                Manual Stock Adjustments
              </div>
              <table className="w-full border-collapse text-left text-[13px]">
                <thead>
                  <tr
                    style={{ backgroundColor: 'var(--bg-surface-muted)', borderColor: 'var(--border-color)', color: 'var(--text-secondary)' }}
                    className="border-b text-xs font-semibold"
                  >
                    <th className="px-4 py-2">Time</th>
                    <th className="px-4 py-2">Part</th>
                    <th className="px-4 py-2 text-right">Delta</th>
                    <th className="px-4 py-2">Reason</th>
                  </tr>
                </thead>
                <tbody className="divide-y" style={{ borderColor: 'var(--border-color)' }}>
                  {adjustments.map((a) => (
                    <tr key={a.id} style={{ borderColor: 'var(--border-color)' }}>
                      <td className="px-4 py-2 text-xs">{formatDateTime(a.createdAt)}</td>
                      <td className="px-4 py-2 font-medium">{a.partName}</td>
                      <td className="px-4 py-2 text-right tabular-nums">{a.quantityDelta}</td>
                      <td className="px-4 py-2 text-xs">{a.reason}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </Card>
          )}
        </div>
      )}

      {/* Add/Edit Part Modal */}
      <Modal
        open={partModalOpen}
        title={editingPart ? 'Edit Spare Part' : 'Add Spare Part'}
        onClose={() => setPartModalOpen(false)}
        widthClass="max-w-md"
      >
        <form onSubmit={savePart} className="space-y-3.5">
          <Input label="Part Name *" value={pName} onChange={(e) => setPName(e.target.value)} required />
          <div className="grid grid-cols-2 gap-3">
            <Input
              label="Category *"
              value={pCategory}
              onChange={(e) => setPCategory(e.target.value)}
              placeholder="Display, Battery, IC..."
              required
            />
            <Input
              label="Min Stock Alert"
              type="number"
              min={0}
              value={pMinStock}
              onChange={(e) => setPMinStock(e.target.value)}
            />
          </div>
          <Input
            label="Compatible Mobile Model (Optional)"
            value={pModel}
            onChange={(e) => setPModel(e.target.value)}
            placeholder="e.g. Samsung A54"
          />
          {!editingPart && (
            <div className="grid grid-cols-2 gap-3">
              <Input
                label="Opening Qty"
                type="number"
                min={0}
                value={pInitQty}
                onChange={(e) => setPInitQty(e.target.value)}
              />
              <Input
                label="Opening Unit Cost (PKR)"
                type="number"
                min={0}
                value={pInitCost}
                onChange={(e) => setPInitCost(e.target.value)}
              />
            </div>
          )}
          <div className="flex justify-end gap-2 pt-2">
            <Button type="button" variant="secondary" onClick={() => setPartModalOpen(false)}>
              Cancel
            </Button>
            <Button type="submit">Save Part</Button>
          </div>
        </form>
      </Modal>

      {/* Record Purchase Modal */}
      <Modal
        open={purchaseModalOpen}
        title="Record Spare Part Purchase"
        onClose={() => setPurchaseModalOpen(false)}
        widthClass="max-w-md"
      >
        <form onSubmit={savePurchase} className="space-y-3.5">
          <Select label="Spare Part *" value={purPartId} onChange={(e) => setPurPartId(e.target.value)}>
            {parts.map((p) => (
              <option key={p.id} value={p.id}>
                {p.name} (Current: {p.quantityAvailable})
              </option>
            ))}
          </Select>
          <div className="grid grid-cols-2 gap-3">
            <Input
              label="Quantity Purchased *"
              type="number"
              min={1}
              value={purQty}
              onChange={(e) => setPurQty(e.target.value)}
              required
            />
            <Input
              label="Unit Cost (PKR) *"
              type="number"
              min={0}
              value={purUnitCost}
              onChange={(e) => setPurUnitCost(e.target.value)}
              required
            />
          </div>
          <div className="text-xs font-medium" style={{ color: 'var(--text-secondary)' }}>
            Total Purchase Cost:{' '}
            {formatPKR((Number(purQty) || 0) * (Number(purUnitCost) || 0), currencyPrefix)}
          </div>
          <div className="grid grid-cols-2 gap-3">
            <Input
              label="Supplier (Optional)"
              value={purSupplier}
              onChange={(e) => setPurSupplier(e.target.value)}
            />
            <Input
              label="Purchase Date *"
              type="date"
              value={purDate}
              onChange={(e) => setPurDate(e.target.value)}
              required
            />
          </div>
          <Input
            label="Notes (Optional)"
            value={purNotes}
            onChange={(e) => setPurNotes(e.target.value)}
          />
          <div className="flex justify-end gap-2 pt-2">
            <Button type="button" variant="secondary" onClick={() => setPurchaseModalOpen(false)}>
              Cancel
            </Button>
            <Button type="submit">Save Purchase</Button>
          </div>
        </form>
      </Modal>

      {/* Stock Adjustment Modal */}
      <Modal
        open={adjustPart !== null}
        title={`Adjust Stock — ${adjustPart?.name || ''}`}
        onClose={() => setAdjustPart(null)}
        widthClass="max-w-md"
      >
        <form onSubmit={saveAdjustment} className="space-y-3.5">
          <div className="text-xs" style={{ color: 'var(--text-secondary)' }}>
            Current available stock: <strong>{adjustPart?.quantityAvailable}</strong>. Use positive
            numbers to add or negative numbers to deduct (cannot go below 0).
          </div>
          <Input
            label="Quantity Change (e.g. -1 or +2) *"
            type="number"
            value={adjDelta}
            onChange={(e) => setAdjDelta(e.target.value)}
            required
          />
          <Input
            label="Reason for Adjustment *"
            value={adjReason}
            onChange={(e) => setAdjReason(e.target.value)}
            placeholder="e.g. Damaged during testing, Physical count correction"
            required
          />
          <div className="flex justify-end gap-2 pt-2">
            <Button type="button" variant="secondary" onClick={() => setAdjustPart(null)}>
              Cancel
            </Button>
            <Button type="submit">Confirm Adjustment</Button>
          </div>
        </form>
      </Modal>
    </div>
  );
}
