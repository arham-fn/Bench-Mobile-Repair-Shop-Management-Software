import { useCallback, useEffect, useState } from 'react';
import type { AppSettings } from './shared/types';
import { AppShell, type NavPage } from './components/Layout/AppShell';
import { DashboardPage } from './pages/DashboardPage';
import { RepairsPage } from './pages/RepairsPage';
import { CustomersPage } from './pages/CustomersPage';
import { InventoryPage } from './pages/InventoryPage';
import { KhataPage } from './pages/KhataPage';
import { ExpensesPage } from './pages/ExpensesPage';
import { ReportsPage } from './pages/ReportsPage';
import { SettingsPage } from './pages/SettingsPage';

const PAGE_TITLES: Record<NavPage, string> = {
  dashboard: 'Dashboard',
  repairs: 'Repairs',
  customers: 'Customers',
  inventory: 'Inventory',
  khata: 'Khata & Balances',
  expenses: 'Expenses',
  reports: 'Financial Reports',
  settings: 'Settings'
};

export default function App() {
  const [page, setPage] = useState<NavPage>('dashboard');
  const [settings, setSettings] = useState<AppSettings | null>(null);
  const [toast, setToast] = useState<{ type: 'success' | 'error'; text: string } | null>(null);
  const [newRepairSignal, setNewRepairSignal] = useState(0);
  const [khataCustomerId, setKhataCustomerId] = useState<number | null>(null);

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
    window.posApi
      .getSettings()
      .then((s) => setSettings(s))
      .catch((err) => notifyError(err instanceof Error ? err.message : 'Failed to load settings.'));
  }, [notifyError]);

  useEffect(() => {
    if (!settings) return;
    document.documentElement.setAttribute('data-theme', settings.theme);
    document.documentElement.setAttribute('data-mode', settings.appearance);
  }, [settings]);

  const currencyPrefix = settings?.currencyDisplay || 'Rs.';

  return (
    <>
      <AppShell
        activePage={page}
        onNavigate={setPage}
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
            onNotifyError={notifyError}
          />
        )}
        {page === 'repairs' && (
          <RepairsPage
            currencyPrefix={currencyPrefix}
            openNewModalSignal={newRepairSignal}
            onNotifySuccess={notifySuccess}
            onNotifyError={notifyError}
          />
        )}
        {page === 'customers' && (
          <CustomersPage
            currencyPrefix={currencyPrefix}
            onOpenKhataCustomer={(cid) => {
              setKhataCustomerId(cid);
              setPage('khata');
            }}
            onNotifySuccess={notifySuccess}
            onNotifyError={notifyError}
          />
        )}
        {page === 'inventory' && (
          <InventoryPage
            currencyPrefix={currencyPrefix}
            onNotifySuccess={notifySuccess}
            onNotifyError={notifyError}
          />
        )}
        {page === 'khata' && (
          <KhataPage
            currencyPrefix={currencyPrefix}
            initialCustomerId={khataCustomerId}
            onClearInitialCustomer={() => setKhataCustomerId(null)}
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

      {toast && (
        <div
          style={{
            backgroundColor: toast.type === 'error' ? 'var(--danger)' : 'var(--bg-sidebar)',
            color: '#ffffff'
          }}
          className="fixed bottom-5 right-5 z-50 max-w-sm rounded-md px-4 py-2.5 text-sm font-medium shadow-lg"
        >
          {toast.text}
        </div>
      )}
    </>
  );
}
