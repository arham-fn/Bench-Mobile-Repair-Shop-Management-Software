import React from 'react';
import {
  LayoutDashboard,
  Wrench,
  Users,
  Package,
  BookOpen,
  Wallet,
  Receipt,
  BarChart3,
  Settings as SettingsIcon,
  Search
} from 'lucide-react';

export type NavPage =
  | 'dashboard'
  | 'repairs'
  | 'customers'
  | 'inventory'
  | 'khata'
  | 'cashbook'
  | 'expenses'
  | 'reports'
  | 'settings';

const NAV_ITEMS: Array<{
  id: NavPage;
  label: string;
  icon: React.ComponentType<{ className?: string }>;
}> = [
  { id: 'dashboard', label: 'Dashboard', icon: LayoutDashboard },
  { id: 'repairs', label: 'Repairs', icon: Wrench },
  { id: 'customers', label: 'Customers', icon: Users },
  { id: 'inventory', label: 'Inventory', icon: Package },
  { id: 'khata', label: 'Khata', icon: BookOpen },
  { id: 'cashbook', label: 'Cashbook', icon: Wallet },
  { id: 'expenses', label: 'Expenses', icon: Receipt },
  { id: 'reports', label: 'Reports', icon: BarChart3 },
  { id: 'settings', label: 'Settings', icon: SettingsIcon }
];

export function AppShell({
  activePage,
  onNavigate,
  onOpenSearch,
  shopName,
  pageTitle,
  headerActions,
  children
}: {
  activePage: NavPage;
  onNavigate: (page: NavPage) => void;
  onOpenSearch: () => void;
  shopName: string;
  pageTitle: string;
  headerActions?: React.ReactNode;
  children: React.ReactNode;
}) {
  return (
    <div
      className="flex h-screen w-screen overflow-hidden"
      style={{ backgroundColor: 'var(--bg-app)' }}
    >
      {/* Sidebar */}
      <aside
        style={{
          backgroundColor: 'var(--bg-sidebar)',
          borderRight: '1px solid var(--bg-sidebar-border)'
        }}
        className="flex w-[224px] shrink-0 flex-col justify-between select-none"
      >
        <div>
          <div
            style={{ borderBottom: '1px solid var(--bg-sidebar-border)' }}
            className="flex items-center gap-2.5 px-4 py-3.5"
          >
            <div
              style={{ backgroundColor: 'var(--bg-sidebar-active)' }}
              className="flex h-8 w-8 shrink-0 items-center justify-center rounded-md font-mono text-xs font-bold text-white"
            >
              KL
            </div>
            <div className="min-w-0">
              <div className="truncate text-[13px] font-semibold text-white">{shopName}</div>
              <div className="truncate text-[10px] uppercase tracking-wider text-white/50">
                Workshop POS
              </div>
            </div>
          </div>

          <nav className="space-y-0.5 p-2.5">
            {NAV_ITEMS.map((item) => {
              const Icon = item.icon;
              const isActive = activePage === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => onNavigate(item.id)}
                  style={{
                    backgroundColor: isActive ? 'var(--bg-sidebar-active)' : 'transparent',
                    color: isActive ? 'var(--text-sidebar-active)' : 'var(--text-sidebar)'
                  }}
                  className="kl-interactive flex h-9 w-full items-center gap-2.5 rounded-md px-3 text-left text-[13px] font-medium hover:bg-white/10"
                >
                  <Icon className="h-4 w-4 shrink-0" />
                  <span className="truncate">{item.label}</span>
                </button>
              );
            })}
          </nav>
        </div>

        <div
          style={{ borderTop: '1px solid var(--bg-sidebar-border)' }}
          className="px-4 py-3 text-[11px] text-white/45"
        >
          Developed by Kaarvan Labs
        </div>
      </aside>

      {/* Main Content Area */}
      <div className="flex min-w-0 flex-1 flex-col overflow-hidden">
        <header
          style={{
            backgroundColor: 'var(--bg-surface)',
            borderColor: 'var(--border-color)'
          }}
          className="flex h-14 shrink-0 items-center justify-between gap-4 border-b px-6"
        >
          <h1 className="truncate text-base font-semibold tracking-tight" style={{ color: 'var(--text-primary)' }}>
            {pageTitle}
          </h1>
          <div className="flex items-center gap-2.5">
            {headerActions}
            <button
              type="button"
              onClick={onOpenSearch}
              style={{
                backgroundColor: 'var(--bg-surface-muted)',
                borderColor: 'var(--border-strong)',
                color: 'var(--text-muted)'
              }}
              className="kl-interactive flex h-8 items-center gap-2 rounded-md border px-2.5 text-xs hover:opacity-85"
              title="Global Search (Ctrl+K)"
            >
              <Search className="h-3.5 w-3.5" />
              <span className="hidden sm:inline">Search...</span>
              <kbd className="rounded border border-black/15 px-1 font-mono text-[10px]">Ctrl+K</kbd>
            </button>
          </div>
        </header>

        <main key={activePage} className="kl-page-enter flex-1 overflow-y-auto p-6">
          {children}
        </main>
      </div>
    </div>
  );
}
