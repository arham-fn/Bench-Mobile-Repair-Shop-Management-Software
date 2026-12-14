import React, { useCallback, useEffect, useState } from 'react';
import {
  Pencil,
  Plus,
  Search,
  ShoppingBag,
  SlidersHorizontal,
  Smartphone,
  Trash2,
  Wrench
} from 'lucide-react';
import type {
  DonorPhone,
  PartPurchase,
  RecoveredCondition,
  RecoveredPart,
  SparePart,
  StockMovement
} from '../shared/types';
import {
  Button,
  Card,
  ConditionBadge,
  ConfirmDialog,
  EmptyState,
  Input,
  Modal,
  Select,
  SourceBadge,
  StatCard
} from '../components/ui';
import { formatPKR, formatDateTime, todayIso } from '../utils/format';

type InventoryTab = 'all' | 'purchased' | 'recovered' | 'low' | 'donors' | 'history';

export function InventoryPage({
  currencyPrefix,
  initialTab,
  onClearInitialTab,
  onNotifySuccess,
  onNotifyError
}: {
  currencyPrefix: string;
  initialTab?: InventoryTab | null;
  onClearInitialTab?: () => void;
  onNotifySuccess: (msg: string) => void;
  onNotifyError: (msg: string) => void;
}) {
  const [tab, setTab] = useState<InventoryTab>('all');
  const [parts, setParts] = useState<SparePart[]>([]);
  const [purchases, setPurchases] = useState<PartPurchase[]>([]);
  const [donors, setDonors] = useState<DonorPhone[]>([]);
  const [recovered, setRecovered] = useState<RecoveredPart[]>([]);
  const [movements, setMovements] = useState<StockMovement[]>([]);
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
  const [purRef, setPurRef] = useState('');
  const [purDate, setPurDate] = useState(todayIso());
  const [purNotes, setPurNotes] = useState('');

  // Donor Phone modal
  const [donorModalOpen, setDonorModalOpen] = useState(false);
  const [dBrand, setDBrand] = useState('');
  const [dModel, setDModel] = useState('');
  const [dImei, setDImei] = useState('');
  const [dDate, setDDate] = useState(todayIso());
  const [dSource, setDSource] = useState('');
  const [dCost, setDCost] = useState('0');
  const [dNotes, setDNotes] = useState('');

  // Recover Component modal
  const [recoverModalDonor, setRecoverModalDonor] = useState<DonorPhone | null>(null);
  const [recPartId, setRecPartId] = useState('');
  const [recQty, setRecQty] = useState('1');
  const [recCond, setRecCond] = useState<RecoveredCondition>('Tested');
  const [recUnitCost, setRecUnitCost] = useState('0');
  const [recDate, setRecDate] = useState(todayIso());
  const [recNotes, setRecNotes] = useState('');

  // Adjust modal
  const [adjustPart, setAdjustPart] = useState<SparePart | null>(null);
  const [adjDelta, setAdjDelta] = useState('0');
  const [adjReason, setAdjReason] = useState('');

  // Delete confirmations
  const [confirmDeletePart, setConfirmDeletePart] = useState<SparePart | null>(null);
  const [confirmDeleteDonor, setConfirmDeleteDonor] = useState<DonorPhone | null>(null);

  useEffect(() => {
    if (initialTab) {
      setTab(initialTab);
      onClearInitialTab?.();
    }
  }, [initialTab, onClearInitialTab]);

  const load = useCallback(async () => {
    try {
      const [sp, pur, don, rec, mov] = await Promise.all([
        window.posApi.listSpareParts(search),
        window.posApi.listPartPurchases(),
        window.posApi.listDonorPhones(),
        window.posApi.listRecoveredParts(),
        window.posApi.listStockMovements()
      ]);
      setParts(sp);
      setPurchases(pur);
      setDonors(don);
      setRecovered(rec);
      setMovements(mov);
    } catch (err) {
      onNotifyError(err instanceof Error ? err.message : 'Failed to load inventory.');
    }
  }, [search, onNotifyError]);

  useEffect(() => {
    void load();
  }, [load]);

  const lowStockCount = parts.filter((p) => p.quantityAvailable <= p.minStockThreshold).length;
  const totalPurchasedUnits = parts.reduce((s, p) => s + p.purchasedQuantity, 0);
  const totalRecoveredUnits = parts.reduce((s, p) => s + p.recoveredQuantity, 0);
  const totalStockValue = parts.reduce(
    (s, p) =>
      s +
      p.purchasedQuantity * p.purchasedAvgCost +
      p.recoveredQuantity * p.recoveredAvgCost,
    0
  );

  const filteredParts = parts.filter((p) => {
    if (tab === 'purchased') return p.purchasedQuantity > 0;
    if (tab === 'recovered') return p.recoveredQuantity > 0;
    if (tab === 'low') return p.quantityAvailable <= p.minStockThreshold;
    return true;
  });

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
    const pid = defaultPartId || parts[0]?.id || 0;
    setPurPartId(pid ? String(pid) : '');
    setPurQty('1');
    const target = parts.find((p) => p.id === pid);
    setPurUnitCost(String(target?.lastPurchaseCost || 0));
    setPurSupplier('');
    setPurRef('');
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
        purchaseReference: purRef || null,
        purchaseDate: purDate,
        notes: purNotes || null
      });
      onNotifySuccess('Purchased stock batch recorded.');
      setPurchaseModalOpen(false);
      await load();
    } catch (err) {
      onNotifyError(err instanceof Error ? err.message : 'Failed to record purchase.');
    }
  };

  const saveDonorPhone = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      await window.posApi.createDonorPhone({
        mobileBrand: dBrand,
        mobileModel: dModel,
        imeiOrSerial: dImei || null,
        acquisitionDate: dDate,
        acquisitionSource: dSource || null,
        acquisitionCost: Number(dCost) || 0,
        notes: dNotes || null
      });
      onNotifySuccess('Donor phone registered.');
      setDonorModalOpen(false);
      setDBrand('');
      setDModel('');
      setDImei('');
      setDSource('');
      setDCost('0');
      setDNotes('');
      await load();
    } catch (err) {
      onNotifyError(err instanceof Error ? err.message : 'Failed to register donor phone.');
    }
  };

  const openRecoverModal = (donor: DonorPhone) => {
    setRecoverModalDonor(donor);
    setRecPartId(parts[0] ? String(parts[0].id) : '');
    setRecQty('1');
    setRecCond('Tested');
    const unallocated = Math.max(0, donor.acquisitionCost - donor.allocatedCost);
    setRecUnitCost(String(unallocated));
    setRecDate(todayIso());
    setRecNotes('');
  };

  const saveRecovery = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!recoverModalDonor) return;
    try {
      await window.posApi.recoverPartFromDonor({
        donorPhoneId: recoverModalDonor.id,
        partId: Number(recPartId),
        quantityRecovered: Number(recQty),
        conditionStatus: recCond,
        assignedUnitCost: Number(recUnitCost) || 0,
        dateRecovered: recDate,
        notes: recNotes || null
      });
      onNotifySuccess(
        recCond === 'Faulty'
          ? 'Faulty component logged (excluded from usable stock).'
          : 'Recovered component added to inventory.'
      );
      setRecoverModalDonor(null);
      await load();
    } catch (err) {
      onNotifyError(err instanceof Error ? err.message : 'Failed to recover component.');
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
      onNotifySuccess('Stock adjustment recorded.');
      setAdjustPart(null);
      await load();
    } catch (err) {
      onNotifyError(err instanceof Error ? err.message : 'Failed to adjust stock.');
    }
  };

  const handleDeletePart = async () => {
    if (!confirmDeletePart) return;
    try {
      await window.posApi.deleteSparePart(confirmDeletePart.id);
      onNotifySuccess(`Spare part "${confirmDeletePart.name}" deleted.`);
      setConfirmDeletePart(null);
      await load();
    } catch (err) {
      onNotifyError(err instanceof Error ? err.message : 'Failed to delete spare part.');
    }
  };

  const handleDeleteDonor = async () => {
    if (!confirmDeleteDonor) return;
    try {
      await window.posApi.deleteDonorPhone(confirmDeleteDonor.id);
      onNotifySuccess(`Donor phone ${confirmDeleteDonor.donorCode} deleted.`);
      setConfirmDeleteDonor(null);
      await load();
    } catch (err) {
      onNotifyError(err instanceof Error ? err.message : 'Failed to delete donor phone.');
    }
  };

  return (
    <div className="space-y-5">
      {/* Overview Cards */}
      <div className="grid grid-cols-2 gap-4 lg:grid-cols-4">
        <StatCard
          label="Purchased Stock"
          value={`${totalPurchasedUnits} units`}
          tone="accent"
        />
        <StatCard
          label="Recovered Stock"
          value={`${totalRecoveredUnits} units`}
          subtext={`${donors.length} donor phones`}
          tone="warning"
        />
        <StatCard
          label="Stock Valuation"
          value={formatPKR(totalStockValue, currencyPrefix)}
        />
        <StatCard
          label="Low-Stock Alerts"
          value={String(lowStockCount)}
          tone={lowStockCount > 0 ? 'danger' : 'success'}
        />
      </div>

      {/* Tabs & Actions */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div
          className="flex flex-wrap items-center gap-1 rounded-md border p-1"
          style={{ borderColor: 'var(--border-color)', backgroundColor: 'var(--bg-surface)' }}
        >
          {(
            [
              ['all', 'All Parts'],
              ['purchased', 'Purchased'],
              ['recovered', 'Recovered'],
              ['low', 'Low Stock'],
              ['donors', 'Donor Phones'],
              ['history', 'Stock History']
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
              className="h-7 rounded px-2.5 text-xs font-medium transition-colors"
            >
              {label}
            </button>
          ))}
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <Button variant="secondary" onClick={() => setDonorModalOpen(true)}>
            <Smartphone className="h-4 w-4" />
            Register Donor Phone
          </Button>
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

      {/* Parts Views (All, Purchased, Recovered, Low Stock) */}
      {(tab === 'all' || tab === 'purchased' || tab === 'recovered' || tab === 'low') && (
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
            {filteredParts.length === 0 ? (
              <EmptyState
                title="No matching spare parts"
                description="Add a spare part, record a purchase, or recover components from a donor phone."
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
                      <th className="px-4 py-2.5 text-right">Purchased</th>
                      <th className="px-4 py-2.5 text-right">Recovered</th>
                      <th className="px-4 py-2.5 text-right">Total Avail.</th>
                      <th className="px-4 py-2.5 text-right">Avg Cost</th>
                      <th className="px-4 py-2.5">Status</th>
                      <th className="px-4 py-2.5 text-right">Actions</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y" style={{ borderColor: 'var(--border-color)' }}>
                    {filteredParts.map((p) => {
                      const isLow = p.quantityAvailable <= p.minStockThreshold;
                      return (
                        <tr key={p.id} style={{ borderColor: 'var(--border-color)' }}>
                          <td className="px-4 py-2.5">
                            <div className="font-medium">{p.name}</div>
                            <div className="text-xs" style={{ color: 'var(--text-muted)' }}>
                              {p.category} {p.compatibleModel ? `• ${p.compatibleModel}` : ''}
                            </div>
                          </td>
                          <td className="px-4 py-2.5 text-right tabular-nums">
                            <div className="inline-flex items-center gap-1.5">
                              <SourceBadge source="purchased" />
                              <span className="font-medium">{p.purchasedQuantity}</span>
                            </div>
                            {p.purchasedQuantity > 0 && (
                              <div className="text-[11px]" style={{ color: 'var(--text-muted)' }}>
                                {formatPKR(p.purchasedAvgCost, currencyPrefix)}
                              </div>
                            )}
                          </td>
                          <td className="px-4 py-2.5 text-right tabular-nums">
                            <div className="inline-flex items-center gap-1.5">
                              <SourceBadge source="recovered" />
                              <span className="font-medium">{p.recoveredQuantity}</span>
                            </div>
                            {p.recoveredQuantity > 0 && (
                              <div className="text-[11px]" style={{ color: 'var(--text-muted)' }}>
                                {formatPKR(p.recoveredAvgCost, currencyPrefix)}
                              </div>
                            )}
                          </td>
                          <td className="px-4 py-2.5 text-right font-semibold tabular-nums">
                            {p.quantityAvailable}
                          </td>
                          <td className="px-4 py-2.5 text-right tabular-nums">
                            {formatPKR(p.avgUnitCost, currencyPrefix)}
                          </td>
                          <td className="px-4 py-2.5 text-xs">
                            {p.quantityAvailable === 0 ? (
                              <span className="font-medium" style={{ color: 'var(--danger)' }}>
                                Out of Stock
                              </span>
                            ) : isLow ? (
                              <span className="font-medium" style={{ color: 'var(--warning)' }}>
                                Low (≤ {p.minStockThreshold})
                              </span>
                            ) : (
                              <span style={{ color: 'var(--success)' }}>In Stock</span>
                            )}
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
                              <Button
                                size="sm"
                                variant="ghost"
                                onClick={() => setConfirmDeletePart(p)}
                                title="Delete Spare Part"
                              >
                                <Trash2 className="h-3.5 w-3.5" style={{ color: 'var(--danger)' }} />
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

          {tab === 'purchased' && purchases.length > 0 && (
            <Card className="overflow-hidden">
              <div className="border-b px-4 py-2.5 text-xs font-semibold uppercase tracking-wider" style={{ borderColor: 'var(--border-color)', color: 'var(--text-secondary)' }}>
                Purchased Stock Batches
              </div>
              <div className="overflow-x-auto">
                <table className="w-full border-collapse text-left text-[13px]">
                  <thead>
                    <tr
                      style={{ backgroundColor: 'var(--bg-surface-muted)', borderColor: 'var(--border-color)', color: 'var(--text-secondary)' }}
                      className="border-b text-xs font-semibold"
                    >
                      <th className="px-4 py-2">Date</th>
                      <th className="px-4 py-2">Ref</th>
                      <th className="px-4 py-2">Part</th>
                      <th className="px-4 py-2">Supplier</th>
                      <th className="px-4 py-2 text-right">Bought / Rem</th>
                      <th className="px-4 py-2 text-right">Unit Cost</th>
                      <th className="px-4 py-2 text-right">Total</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y" style={{ borderColor: 'var(--border-color)' }}>
                    {purchases.map((pur) => (
                      <tr key={pur.id} style={{ borderColor: 'var(--border-color)' }}>
                        <td className="px-4 py-2 text-xs">{pur.purchaseDate}</td>
                        <td className="px-4 py-2 font-mono text-xs">{pur.purchaseReference || '—'}</td>
                        <td className="px-4 py-2 font-medium">{pur.partName}</td>
                        <td className="px-4 py-2 text-xs" style={{ color: 'var(--text-muted)' }}>
                          {pur.supplier || '—'}
                        </td>
                        <td className="px-4 py-2 text-right tabular-nums">
                          {pur.quantity} / <strong>{pur.quantityRemaining}</strong>
                        </td>
                        <td className="px-4 py-2 text-right tabular-nums">
                          {formatPKR(pur.unitCost, currencyPrefix)}
                        </td>
                        <td className="px-4 py-2 text-right font-medium tabular-nums">
                          {formatPKR(pur.totalCost, currencyPrefix)}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </Card>
          )}

          {tab === 'recovered' && recovered.length > 0 && (
            <Card className="overflow-hidden">
              <div className="border-b px-4 py-2.5 text-xs font-semibold uppercase tracking-wider" style={{ borderColor: 'var(--border-color)', color: 'var(--text-secondary)' }}>
                Recovered Component Batches
              </div>
              <div className="overflow-x-auto">
                <table className="w-full border-collapse text-left text-[13px]">
                  <thead>
                    <tr
                      style={{ backgroundColor: 'var(--bg-surface-muted)', borderColor: 'var(--border-color)', color: 'var(--text-secondary)' }}
                      className="border-b text-xs font-semibold"
                    >
                      <th className="px-4 py-2">Date</th>
                      <th className="px-4 py-2">Donor Phone</th>
                      <th className="px-4 py-2">Part</th>
                      <th className="px-4 py-2">Condition</th>
                      <th className="px-4 py-2 text-right">Rec. / Rem</th>
                      <th className="px-4 py-2 text-right">Assigned Cost</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y" style={{ borderColor: 'var(--border-color)' }}>
                    {recovered.map((r) => (
                      <tr key={r.id} style={{ borderColor: 'var(--border-color)' }}>
                        <td className="px-4 py-2 text-xs">{r.dateRecovered}</td>
                        <td className="px-4 py-2 text-xs">
                          <span className="font-mono font-semibold">{r.donorCode}</span> • {r.donorDevice}
                        </td>
                        <td className="px-4 py-2 font-medium">{r.partName}</td>
                        <td className="px-4 py-2">
                          <ConditionBadge condition={r.conditionStatus} />
                        </td>
                        <td className="px-4 py-2 text-right tabular-nums">
                          {r.quantityRecovered} / <strong>{r.quantityRemaining}</strong>
                        </td>
                        <td className="px-4 py-2 text-right tabular-nums">
                          {formatPKR(r.assignedUnitCost, currencyPrefix)}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </Card>
          )}
        </>
      )}

      {/* Donor Phones Tab */}
      {tab === 'donors' && (
        <div className="space-y-4">
          <Card className="overflow-hidden">
            {donors.length === 0 ? (
              <EmptyState
                title="No donor phones registered"
                description="Register an old or damaged phone acquired for parts, then recover components from it with allocated costs."
                action={
                  <Button onClick={() => setDonorModalOpen(true)}>
                    <Smartphone className="h-4 w-4" />
                    Register Donor Phone
                  </Button>
                }
              />
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full border-collapse text-left text-[13px]">
                  <thead>
                    <tr
                      style={{ backgroundColor: 'var(--bg-surface-muted)', borderColor: 'var(--border-color)', color: 'var(--text-secondary)' }}
                      className="border-b text-xs font-semibold"
                    >
                      <th className="px-4 py-2.5">Code</th>
                      <th className="px-4 py-2.5">Device & IMEI</th>
                      <th className="px-4 py-2.5">Acquired</th>
                      <th className="px-4 py-2.5 text-right">Acq. Cost</th>
                      <th className="px-4 py-2.5 text-right">Allocated</th>
                      <th className="px-4 py-2.5 text-right">Parts</th>
                      <th className="px-4 py-2.5 text-right">Action</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y" style={{ borderColor: 'var(--border-color)' }}>
                    {donors.map((d) => {
                      const unallocated = d.acquisitionCost > 0 && d.allocatedCost === 0;
                      return (
                        <tr key={d.id} style={{ borderColor: 'var(--border-color)' }}>
                          <td className="px-4 py-2.5 font-mono text-xs font-semibold">{d.donorCode}</td>
                          <td className="px-4 py-2.5">
                            <div className="font-medium">
                              {d.mobileBrand} {d.mobileModel}
                            </div>
                            <div className="text-xs" style={{ color: 'var(--text-muted)' }}>
                              {d.imeiOrSerial ? `IMEI: ${d.imeiOrSerial}` : 'No IMEI'}
                            </div>
                          </td>
                          <td className="px-4 py-2.5 text-xs">
                            <div>{d.acquisitionDate}</div>
                            <div style={{ color: 'var(--text-muted)' }}>{d.acquisitionSource || '—'}</div>
                          </td>
                          <td className="px-4 py-2.5 text-right tabular-nums">
                            {formatPKR(d.acquisitionCost, currencyPrefix)}
                          </td>
                          <td className="px-4 py-2.5 text-right tabular-nums">
                            <div>{formatPKR(d.allocatedCost, currencyPrefix)}</div>
                            {unallocated && (
                              <div className="text-[11px] font-medium" style={{ color: 'var(--warning)' }}>
                                Valuation incomplete
                              </div>
                            )}
                          </td>
                          <td className="px-4 py-2.5 text-right tabular-nums">{d.recoveredCount}</td>
                          <td className="px-4 py-2.5 text-right whitespace-nowrap">
                            <div className="inline-flex items-center gap-1">
                              <Button
                                size="sm"
                                variant="secondary"
                                onClick={() => openRecoverModal(d)}
                                disabled={parts.length === 0}
                              >
                                <Wrench className="h-3.5 w-3.5" />
                                Recover Parts
                              </Button>
                              <Button
                                size="sm"
                                variant="ghost"
                                onClick={() => setConfirmDeleteDonor(d)}
                                title="Delete Donor Phone"
                              >
                                <Trash2 className="h-3.5 w-3.5" style={{ color: 'var(--danger)' }} />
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
        </div>
      )}

      {/* Unified Stock History Tab */}
      {tab === 'history' && (
        <Card className="overflow-hidden">
          {movements.length === 0 ? (
            <EmptyState
              title="No stock movements yet"
              description="Purchases, recoveries, repair consumptions, and manual adjustments will appear here."
            />
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full border-collapse text-left text-[13px]">
                <thead>
                  <tr
                    style={{ backgroundColor: 'var(--bg-surface-muted)', borderColor: 'var(--border-color)', color: 'var(--text-secondary)' }}
                    className="border-b text-xs font-semibold"
                  >
                    <th className="px-4 py-2.5">Timestamp</th>
                    <th className="px-4 py-2.5">Type</th>
                    <th className="px-4 py-2.5">Part</th>
                    <th className="px-4 py-2.5">Source</th>
                    <th className="px-4 py-2.5">Reference</th>
                    <th className="px-4 py-2.5 text-right">Qty Delta</th>
                    <th className="px-4 py-2.5 text-right">Unit Cost</th>
                  </tr>
                </thead>
                <tbody className="divide-y" style={{ borderColor: 'var(--border-color)' }}>
                  {movements.map((m) => (
                    <tr key={m.id} style={{ borderColor: 'var(--border-color)' }}>
                      <td className="px-4 py-2 text-xs">{formatDateTime(m.createdAt)}</td>
                      <td className="px-4 py-2 text-xs capitalize">{m.movementType}</td>
                      <td className="px-4 py-2 font-medium">{m.partName}</td>
                      <td className="px-4 py-2">
                        {m.sourceType ? <SourceBadge source={m.sourceType} /> : '—'}
                      </td>
                      <td className="px-4 py-2 text-xs">
                        <div>{m.reference}</div>
                        {m.notes && (
                          <div style={{ color: 'var(--text-muted)' }}>{m.notes}</div>
                        )}
                      </td>
                      <td
                        className="px-4 py-2 text-right font-mono font-semibold tabular-nums"
                        style={{ color: m.quantityDelta >= 0 ? 'var(--success)' : 'var(--danger)' }}
                      >
                        {m.quantityDelta > 0 ? `+${m.quantityDelta}` : m.quantityDelta}
                      </td>
                      <td className="px-4 py-2 text-right tabular-nums">
                        {formatPKR(m.unitCost, currencyPrefix)}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </Card>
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
                label="Opening Purchased Qty"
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
        title="Record Purchased Spare Parts"
        onClose={() => setPurchaseModalOpen(false)}
        widthClass="max-w-md"
      >
        <form onSubmit={savePurchase} className="space-y-3.5">
          <Select label="Spare Part *" value={purPartId} onChange={(e) => setPurPartId(e.target.value)}>
            {parts.map((p) => (
              <option key={p.id} value={p.id}>
                {p.name} (Purchased: {p.purchasedQuantity}, Recovered: {p.recoveredQuantity})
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
              label="Purchase Ref (Optional)"
              value={purRef}
              onChange={(e) => setPurRef(e.target.value)}
              placeholder="e.g. BILL-402"
            />
          </div>
          <div className="grid grid-cols-2 gap-3">
            <Input
              label="Purchase Date *"
              type="date"
              value={purDate}
              onChange={(e) => setPurDate(e.target.value)}
              required
            />
            <Input
              label="Notes (Optional)"
              value={purNotes}
              onChange={(e) => setPurNotes(e.target.value)}
            />
          </div>
          <div className="flex justify-end gap-2 pt-2">
            <Button type="button" variant="secondary" onClick={() => setPurchaseModalOpen(false)}>
              Cancel
            </Button>
            <Button type="submit">Save Purchase</Button>
          </div>
        </form>
      </Modal>

      {/* Register Donor Phone Modal */}
      <Modal
        open={donorModalOpen}
        title="Register Donor Phone for Salvage"
        onClose={() => setDonorModalOpen(false)}
        widthClass="max-w-md"
      >
        <form onSubmit={saveDonorPhone} className="space-y-3.5">
          <div className="grid grid-cols-2 gap-3">
            <Input
              label="Mobile Brand *"
              value={dBrand}
              onChange={(e) => setDBrand(e.target.value)}
              placeholder="e.g. Samsung"
              required
            />
            <Input
              label="Mobile Model *"
              value={dModel}
              onChange={(e) => setDModel(e.target.value)}
              placeholder="e.g. Galaxy A52"
              required
            />
          </div>
          <div className="grid grid-cols-2 gap-3">
            <Input
              label="IMEI / Serial (Optional)"
              value={dImei}
              onChange={(e) => setDImei(e.target.value)}
            />
            <Input
              label="Acquisition Date *"
              type="date"
              value={dDate}
              onChange={(e) => setDDate(e.target.value)}
              required
            />
          </div>
          <div className="grid grid-cols-2 gap-3">
            <Input
              label="Acquisition Source"
              value={dSource}
              onChange={(e) => setDSource(e.target.value)}
              placeholder="e.g. Walk-in seller"
            />
            <Input
              label="Acquisition Cost (PKR) *"
              type="number"
              min={0}
              value={dCost}
              onChange={(e) => setDCost(e.target.value)}
              required
            />
          </div>
          <Input label="Notes (Optional)" value={dNotes} onChange={(e) => setDNotes(e.target.value)} />
          <div className="flex justify-end gap-2 pt-2">
            <Button type="button" variant="secondary" onClick={() => setDonorModalOpen(false)}>
              Cancel
            </Button>
            <Button type="submit">Register Donor Phone</Button>
          </div>
        </form>
      </Modal>

      {/* Recover Component Modal */}
      <Modal
        open={recoverModalDonor !== null}
        title={`Recover Component — ${recoverModalDonor?.donorCode || ''}`}
        onClose={() => setRecoverModalDonor(null)}
        widthClass="max-w-md"
      >
        {recoverModalDonor && (
          <form onSubmit={saveRecovery} className="space-y-3.5">
            <div
              style={{ backgroundColor: 'var(--bg-surface-muted)', borderColor: 'var(--border-color)' }}
              className="rounded border p-3 text-xs space-y-1"
            >
              <div className="font-semibold">
                {recoverModalDonor.mobileBrand} {recoverModalDonor.mobileModel}
              </div>
              <div style={{ color: 'var(--text-secondary)' }}>
                Acquisition Cost: {formatPKR(recoverModalDonor.acquisitionCost, currencyPrefix)} •
                Allocated So Far: {formatPKR(recoverModalDonor.allocatedCost, currencyPrefix)}
              </div>
            </div>

            <Select
              label="Target Spare Part *"
              value={recPartId}
              onChange={(e) => setRecPartId(e.target.value)}
            >
              {parts.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.name} ({p.category})
                </option>
              ))}
            </Select>

            <div className="grid grid-cols-2 gap-3">
              <Input
                label="Quantity Recovered *"
                type="number"
                min={1}
                value={recQty}
                onChange={(e) => setRecQty(e.target.value)}
                required
              />
              <Select
                label="Condition *"
                value={recCond}
                onChange={(e) => setRecCond(e.target.value as RecoveredCondition)}
              >
                <option value="Tested">Tested (Usable)</option>
                <option value="Untested">Untested (Usable)</option>
                <option value="Faulty">Faulty (Do NOT add to stock)</option>
              </Select>
            </div>

            {recCond === 'Faulty' && (
              <div
                style={{ backgroundColor: 'var(--danger-soft)', color: 'var(--danger)' }}
                className="rounded px-3 py-2 text-xs font-medium"
              >
                Faulty parts are logged for donor history and will NOT enter usable inventory.
              </div>
            )}

            <div className="grid grid-cols-2 gap-3">
              <Input
                label="Assigned Unit Cost (PKR) *"
                type="number"
                min={0}
                value={recUnitCost}
                onChange={(e) => setRecUnitCost(e.target.value)}
                required
              />
              <Input
                label="Date Recovered *"
                type="date"
                value={recDate}
                onChange={(e) => setRecDate(e.target.value)}
                required
              />
            </div>
            <Input
              label="Notes (Optional)"
              value={recNotes}
              onChange={(e) => setRecNotes(e.target.value)}
            />
            <div className="flex justify-end gap-2 pt-2">
              <Button type="button" variant="secondary" onClick={() => setRecoverModalDonor(null)}>
                Cancel
              </Button>
              <Button type="submit">Save Recovered Part</Button>
            </div>
          </form>
        )}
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

      <ConfirmDialog
        open={confirmDeletePart !== null}
        title="Delete Spare Part"
        message={`Are you sure you want to delete "${confirmDeletePart?.name}"? Parts used in repairs or donor recoveries cannot be deleted.`}
        confirmLabel="Delete Part"
        danger
        onConfirm={handleDeletePart}
        onCancel={() => setConfirmDeletePart(null)}
      />

      <ConfirmDialog
        open={confirmDeleteDonor !== null}
        title={`Delete Donor Phone ${confirmDeleteDonor?.donorCode || ''}`}
        message="Are you sure you want to delete this donor phone? Any unused recovered components from it will be removed from stock."
        confirmLabel="Delete Donor Phone"
        danger
        onConfirm={handleDeleteDonor}
        onCancel={() => setConfirmDeleteDonor(null)}
      />
    </div>
  );
}
