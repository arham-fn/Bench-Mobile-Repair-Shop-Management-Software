import { useEffect, useState } from 'react';
import { Search, Wrench, Users, Package, Smartphone } from 'lucide-react';
import type { GlobalSearchResult } from '../shared/types';
import { Modal } from './ui';
import { formatPKR } from '../utils/format';

export function GlobalSearchModal({
  open,
  currencyPrefix,
  onClose,
  onSelectRepair,
  onSelectCustomer,
  onSelectPart,
  onSelectDonor
}: {
  open: boolean;
  currencyPrefix: string;
  onClose: () => void;
  onSelectRepair: (repairId: number) => void;
  onSelectCustomer: (customerId: number) => void;
  onSelectPart: () => void;
  onSelectDonor: () => void;
}) {
  const [query, setQuery] = useState('');
  const [results, setResults] = useState<GlobalSearchResult>({
    repairs: [],
    customers: [],
    parts: [],
    donors: []
  });

  useEffect(() => {
    if (!open) {
      setQuery('');
      return;
    }
    const timer = setTimeout(() => {
      if (!query.trim()) {
        setResults({ repairs: [], customers: [], parts: [], donors: [] });
        return;
      }
      window.posApi
        .globalSearch(query)
        .then(setResults)
        .catch(() => {});
    }, 120);
    return () => clearTimeout(timer);
  }, [query, open]);

  const hasAny =
    results.repairs.length > 0 ||
    results.customers.length > 0 ||
    results.parts.length > 0 ||
    results.donors.length > 0;

  return (
    <Modal open={open} title="Quick Search (Ctrl+K)" onClose={onClose} widthClass="max-w-xl">
      <div className="space-y-4">
        <div className="relative">
          <Search
            className="pointer-events-none absolute left-3 top-2.5 h-4 w-4"
            style={{ color: 'var(--text-muted)' }}
          />
          <input
            autoFocus
            type="text"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Search repairs (REP-...), customers, phones, spare parts, or donor IMEI..."
            style={{
              backgroundColor: 'var(--bg-surface)',
              color: 'var(--text-primary)',
              borderColor: 'var(--border-strong)'
            }}
            className="h-10 w-full rounded-md border pl-9 pr-3 text-sm outline-none"
          />
        </div>

        {!query.trim() ? (
          <div className="py-6 text-center text-xs" style={{ color: 'var(--text-muted)' }}>
            Type a repair code, customer name, phone number, mobile model, or spare part name.
          </div>
        ) : !hasAny ? (
          <div className="py-6 text-center text-xs" style={{ color: 'var(--text-muted)' }}>
            No matching records found for "{query}".
          </div>
        ) : (
          <div className="max-h-[55vh] space-y-3 overflow-y-auto pr-1">
            {results.repairs.length > 0 && (
              <div>
                <div className="mb-1 flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-wider" style={{ color: 'var(--text-muted)' }}>
                  <Wrench className="h-3.5 w-3.5" /> Repairs
                </div>
                <div className="space-y-1">
                  {results.repairs.map((r) => (
                    <button
                      key={r.id}
                      type="button"
                      onClick={() => {
                        onSelectRepair(r.id);
                        onClose();
                      }}
                      style={{ borderColor: 'var(--border-color)', backgroundColor: 'var(--bg-surface-muted)' }}
                      className="flex w-full items-center justify-between rounded border px-3 py-2 text-left text-xs hover:opacity-85"
                    >
                      <div>
                        <span className="font-mono font-semibold">{r.repairCode}</span> • {r.title}
                      </div>
                      <span style={{ color: 'var(--text-muted)' }}>{r.subtitle}</span>
                    </button>
                  ))}
                </div>
              </div>
            )}

            {results.customers.length > 0 && (
              <div>
                <div className="mb-1 flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-wider" style={{ color: 'var(--text-muted)' }}>
                  <Users className="h-3.5 w-3.5" /> Customers
                </div>
                <div className="space-y-1">
                  {results.customers.map((c) => (
                    <button
                      key={c.id}
                      type="button"
                      onClick={() => {
                        onSelectCustomer(c.id);
                        onClose();
                      }}
                      style={{ borderColor: 'var(--border-color)', backgroundColor: 'var(--bg-surface-muted)' }}
                      className="flex w-full items-center justify-between rounded border px-3 py-2 text-left text-xs hover:opacity-85"
                    >
                      <div>
                        <span className="font-medium">{c.name}</span>{' '}
                        <span style={{ color: 'var(--text-muted)' }}>{c.phone || ''}</span>
                      </div>
                      <span className="tabular-nums" style={{ color: c.outstandingBalance > 0 ? 'var(--danger)' : 'var(--success)' }}>
                        Due: {formatPKR(c.outstandingBalance, currencyPrefix)}
                      </span>
                    </button>
                  ))}
                </div>
              </div>
            )}

            {results.parts.length > 0 && (
              <div>
                <div className="mb-1 flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-wider" style={{ color: 'var(--text-muted)' }}>
                  <Package className="h-3.5 w-3.5" /> Spare Parts
                </div>
                <div className="space-y-1">
                  {results.parts.map((p) => (
                    <button
                      key={p.id}
                      type="button"
                      onClick={() => {
                        onSelectPart();
                        onClose();
                      }}
                      style={{ borderColor: 'var(--border-color)', backgroundColor: 'var(--bg-surface-muted)' }}
                      className="flex w-full items-center justify-between rounded border px-3 py-2 text-left text-xs hover:opacity-85"
                    >
                      <div>
                        <span className="font-medium">{p.name}</span>{' '}
                        <span style={{ color: 'var(--text-muted)' }}>({p.category})</span>
                      </div>
                      <span className="tabular-nums">Stock: {p.quantityAvailable}</span>
                    </button>
                  ))}
                </div>
              </div>
            )}

            {results.donors.length > 0 && (
              <div>
                <div className="mb-1 flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-wider" style={{ color: 'var(--text-muted)' }}>
                  <Smartphone className="h-3.5 w-3.5" /> Donor Phones
                </div>
                <div className="space-y-1">
                  {results.donors.map((d) => (
                    <button
                      key={d.id}
                      type="button"
                      onClick={() => {
                        onSelectDonor();
                        onClose();
                      }}
                      style={{ borderColor: 'var(--border-color)', backgroundColor: 'var(--bg-surface-muted)' }}
                      className="flex w-full items-center justify-between rounded border px-3 py-2 text-left text-xs hover:opacity-85"
                    >
                      <div>
                        <span className="font-mono font-semibold">{d.donorCode}</span> • {d.device}
                      </div>
                      <span style={{ color: 'var(--text-muted)' }}>{d.imeiOrSerial || '—'}</span>
                    </button>
                  ))}
                </div>
              </div>
            )}
          </div>
        )}
      </div>
    </Modal>
  );
}
