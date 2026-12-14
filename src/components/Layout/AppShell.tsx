import React, { useState } from 'react';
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
  Search,
  Menu,
  X
} from 'lucide-react';
import { BenchIcon, BenchLogo, PerduraLogo } from '../BrandLogos';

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
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);

  const handleSelectPage = (page: NavPage) => {
    onNavigate(page);
    setMobileMenuOpen(false);
  };

  const renderSidebarContent = () => (
    <div className="flex h-full flex-col justify-between">
      <div>
        <div
          style={{ borderBottom: '1px solid var(--bg-sidebar-border)' }}
          className="px-4 py-4"
        >
          <BenchLogo variant="dark" compact />
          {shopName && shopName !== 'BENCH' && (
            <div className="mt-2 truncate rounded bg-white/5 px-2 py-1 text-[11px] font-medium text-white/75">
              {shopName}
            </div>
          )}
        </div>

        <nav className="space-y-0.5 p-2.5">
          {NAV_ITEMS.map((item) => {
            const Icon = item.icon;
            const isActive = activePage === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => handleSelectPage(item.id)}
                style={{
                  backgroundColor: isActive ? 'var(--bg-sidebar-active)' : 'transparent',
                  color: isActive ? 'var(--text-sidebar-active)' : 'var(--text-sidebar)'
                }}
                className="kl-interactive relative flex h-10 w-full items-center gap-2.5 rounded-md px-3 text-left text-[13px] font-medium hover:bg-white/10 focus:outline-none focus-visible:ring-2 focus-visible:ring-white/40 md:h-9"
              >
                {isActive && (
                  <span className="absolute left-0 top-1.5 bottom-1.5 w-1 rounded-r bg-white/90" />
                )}
                <Icon className="h-4 w-4 shrink-0" />
                <span className="truncate">{item.label}</span>
              </button>
            );
          })}
        </nav>
      </div>

      <div
        style={{ borderTop: '1px solid var(--bg-sidebar-border)' }}
        className="px-4 py-3.5"
      >
        <PerduraLogo variant="dark" size="sm" />
      </div>
    </div>
  );

  return (
    <div
      className="flex h-screen w-screen overflow-hidden"
      style={{ backgroundColor: 'var(--bg-app)' }}
    >
      {/* Desktop / Laptop Sidebar */}
      <aside
        style={{
          backgroundColor: 'var(--bg-sidebar)',
          borderRight: '1px solid var(--bg-sidebar-border)'
        }}
        className="hidden w-[228px] shrink-0 select-none md:block"
      >
        {renderSidebarContent()}
      </aside>

      {/* Mobile / Tablet Slide-over Drawer */}
      {mobileMenuOpen && (
        <div className="fixed inset-0 z-50 flex md:hidden">
          <div
            className="fixed inset-0 bg-black/50 backdrop-blur-[1px]"
            onClick={() => setMobileMenuOpen(false)}
          />
          <aside
            style={{
              backgroundColor: 'var(--bg-sidebar)',
              borderRight: '1px solid var(--bg-sidebar-border)'
            }}
            className="kl-drawer-enter relative z-10 h-full w-64 max-w-[80vw] select-none shadow-2xl"
          >
            <button
              type="button"
              onClick={() => setMobileMenuOpen(false)}
              className="absolute right-3 top-3.5 rounded p-1.5 text-white/70 hover:bg-white/10 hover:text-white"
              aria-label="Close navigation"
            >
              <X className="h-4 w-4" />
            </button>
            {renderSidebarContent()}
          </aside>
        </div>
      )}

      {/* Main Content Area */}
      <div className="flex min-w-0 flex-1 flex-col overflow-hidden">
        <header
          style={{
            backgroundColor: 'var(--bg-surface)',
            borderColor: 'var(--border-color)'
          }}
          className="flex h-14 shrink-0 items-center justify-between gap-3 border-b px-4 sm:px-6"
        >
          <div className="flex min-w-0 items-center gap-2.5">
            <button
              type="button"
              onClick={() => setMobileMenuOpen(true)}
              style={{
                borderColor: 'var(--border-strong)',
                color: 'var(--text-primary)'
              }}
              className="kl-interactive flex h-9 w-9 shrink-0 items-center justify-center rounded-md border md:hidden"
              aria-label="Open navigation menu"
            >
              <Menu className="h-4 w-4" />
            </button>
            <BenchIcon variant="badge" size={24} className="shrink-0 md:hidden" />
            <h1
              className="truncate text-base font-semibold tracking-tight"
              style={{ color: 'var(--text-primary)', fontFamily: "'Sora', 'Inter', sans-serif" }}
            >
              {pageTitle}
            </h1>
          </div>

          <div className="flex shrink-0 items-center gap-2">
            {headerActions}
            <button
              type="button"
              onClick={onOpenSearch}
              style={{
                backgroundColor: 'var(--bg-surface-muted)',
                borderColor: 'var(--border-strong)',
                color: 'var(--text-muted)'
              }}
              className="kl-interactive flex h-9 items-center gap-2 rounded-md border px-2.5 text-xs hover:opacity-85 md:h-8"
              title="Global Search (Ctrl+K)"
            >
              <Search className="h-3.5 w-3.5" />
              <span className="hidden sm:inline">Search...</span>
              <kbd className="hidden rounded border border-black/15 px-1 font-mono text-[10px] sm:inline">
                Ctrl+K
              </kbd>
            </button>
          </div>
        </header>

        <main key={activePage} className="kl-page-enter flex-1 overflow-y-auto p-4 sm:p-6">
          {children}
        </main>
      </div>
    </div>
  );
}
