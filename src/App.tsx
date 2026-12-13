import { useCallback, useEffect, useState } from 'react';
import type { AppSettings, RepairStatus } from './shared/types';
import { AppShell, type NavPage } from './components/Layout/AppShell';
import { GlobalSearchModal } from './components/GlobalSearchModal';
import { DashboardPage } from './pages/DashboardPage';
import { RepairsPage } from './pages/RepairsPage';
import { CustomersPage } from './pages/CustomersPage';
import { InventoryPage } from './pages/InventoryPage';
import { KhataPage } from './pages/KhataPage';
import { CashbookPage } from './pages/CashbookPage';
import { ExpensesPage } from './pages/ExpensesPage';
import { ReportsPage } from './pages/ReportsPage';
import { SettingsPage } from './pages/SettingsPage';

const PAGE_TITLES: Record<NavPage, string> = {
  dashboard: 'Dashboard',
  repairs: 'Repairs',
  customers: 'Customers',
  inventory: 'Inventory',
  khata: 'Khata & Balances',
  cashbook: 'Business Cashbook',
  expenses: 'Expenses',
  reports: 'Financial & Workshop Reports',
  settings: 'Settings'
};

export default function App() {
  const [page, setPage] = useState<NavPage>('dashboard');
  const [settings, setSettings] = useState<AppSettings | null>(null);
  const [toast, setToast] = useState<{ type: 'success' | 'error'; text: string } | null>(null);
  const [searchOpen, setSearchOpen] = useState(false);

  const [newRepairSignal, setNewRepairSignal] = useState(0);
  const [repairStatusFilter, setRepairStatusFilter] = useState<RepairStatus | null>(null);
  const [detailRepairId, setDetailRepairId] = useState<number | null>(null);
  const [customerProfileId, setCustomerProfileId] = useState<number | null>(null);
  const [khataCustomerId, setKhataCustomerId] = useState<number | null>(null);
  const [inventoryTab, setInventoryTab] = useState<'all' | 'donors' | null>(null);

  const notifySuccess = useCallback((text: string) => {
    setToast({ type: 'success', text });
  }, []);

  const notifyError = useCallback((text: string) => {
    setToast({ type: 'error', text });
  }, []);

  useEffect(() => {
    if (!toast) return;
    const timer = setTimeout(() => setToast(null), 4000);
    return () => clearTimeout(timer);
  }, [toast]);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        setSearchOpen((prev) => !prev);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, []);

  useEffect(() => {
    window.posApi
      .getSettings()
      .then((s) => setSettings(s))
      .catch((err) => notifyError(err instanceof Error ? err.message : 'Failed to load settings.'));
  }, [notifyError]);

  useEffect(() => {
    if (!settings) return;
    document.documentElement.setAttribute('data-theme', settings.theme);
    document.documentElement.setAttribute('data-mode', settings.appearance);
    document.documentElement.setAttribute('data-reduced-motion', String(settings.reducedMotion));
  }, [settings]);

  const currencyPrefix = settings?.currencyDisplay || 'Rs.';

  return (
    <>
      <AppShell
        activePage={page}
        onNavigate={setPage}
        onOpenSearch={() => setSearchOpen(true)}
        shopName={settings?.shopName || 'Kaarvan Labs POS'}
        pageTitle={PAGE_TITLES[page]}
      >
        {page === 'dashboard' && (
          <DashboardPage
            currencyPrefix={currencyPrefix}
            onNavigate={setPage}
            onNewRepair={() => {
              setPage('repairs');
              setNewRepairSignal((n) => n + 1);
            }}
            onFilterRepairsByStatus={(status) => {
              setRepairStatusFilter(status);
              setPage('repairs');
            }}
            onOpenInventoryDonors={() => {
              setInventoryTab('donors');
              setPage('inventory');
            }}
            onNotifyError={notifyError}
          />
        )}
        {page === 'repairs' && (
          <RepairsPage
            currencyPrefix={currencyPrefix}
            openNewModalSignal={newRepairSignal}
            initialStatusFilter={repairStatusFilter}
            onClearInitialStatus={() => setRepairStatusFilter(null)}
            initialDetailRepairId={detailRepairId}
            onClearInitialDetailRepair={() => setDetailRepairId(null)}
            onOpenCustomer={(cid) => {
              setCustomerProfileId(cid);
              setPage('customers');
            }}
            onNotifySuccess={notifySuccess}
            onNotifyError={notifyError}
          />
        )}
        {page === 'customers' && (
          <CustomersPage
            currencyPrefix={currencyPrefix}
            initialCustomerId={customerProfileId}
            onClearInitialCustomer={() => setCustomerProfileId(null)}
            onOpenKhataCustomer={(cid) => {
              setKhataCustomerId(cid);
              setPage('khata');
            }}
            onOpenRepairDetail={(rid) => {
              setDetailRepairId(rid);
              setPage('repairs');
            }}
            onNotifySuccess={notifySuccess}
            onNotifyError={notifyError}
          />
        )}
        {page === 'inventory' && (
          <InventoryPage
            currencyPrefix={currencyPrefix}
            initialTab={inventoryTab}
            onClearInitialTab={() => setInventoryTab(null)}
            onNotifySuccess={notifySuccess}
            onNotifyError={notifyError}
          />
        )}
        {page === 'khata' && (
          <KhataPage
            currencyPrefix={currencyPrefix}
            initialCustomerId={khataCustomerId}
            onClearInitialCustomer={() => setKhataCustomerId(null)}
            onOpenCustomerProfile={(cid) => {
              setCustomerProfileId(cid);
              setPage('customers');
            }}
            onNotifySuccess={notifySuccess}
            onNotifyError={notifyError}
          />
        )}
        {page === 'cashbook' && (
          <CashbookPage
            currencyPrefix={currencyPrefix}
            onNotifySuccess={notifySuccess}
            onNotifyError={notifyError}
          />
        )}
        {page === 'expenses' && (
          <ExpensesPage
            currencyPrefix={currencyPrefix}
            onNotifySuccess={notifySuccess}
            onNotifyError={notifyError}
          />
        )}
        {page === 'reports' && (
          <ReportsPage
            currencyPrefix={currencyPrefix}
            onNotifySuccess={notifySuccess}
            onNotifyError={notifyError}
          />
        )}
        {page === 'settings' && settings && (
          <SettingsPage
            settings={settings}
            onSettingsUpdated={setSettings}
            onNotifySuccess={notifySuccess}
            onNotifyError={notifyError}
          />
        )}
      </AppShell>

      <GlobalSearchModal
        open={searchOpen}
        currencyPrefix={currencyPrefix}
        onClose={() => setSearchOpen(false)}
        onSelectRepair={(rid) => {
          setDetailRepairId(rid);
          setPage('repairs');
        }}
        onSelectCustomer={(cid) => {
          setCustomerProfileId(cid);
          setPage('customers');
        }}
        onSelectPart={() => {
          setInventoryTab('all');
          setPage('inventory');
        }}
        onSelectDonor={() => {
          setInventoryTab('donors');
          setPage('inventory');
        }}
      />

      {toast && (
        <div
          style={{
            backgroundColor: toast.type === 'error' ? 'var(--danger)' : 'var(--bg-sidebar)',
            color: '#ffffff'
          }}
          className="kl-toast-enter fixed bottom-5 right-5 z-50 max-w-sm rounded-md px-4 py-2.5 text-sm font-medium shadow-lg"
        >
          {toast.text}
        </div>
      )}
    </>
  );
}
