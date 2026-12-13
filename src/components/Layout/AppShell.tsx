import React from 'react';
import {
  LayoutDashboard,
  Wrench,
  Users,
  Package,
  BookOpen,
  Receipt,
  BarChart3,
  Settings as SettingsIcon
} from 'lucide-react';

export type NavPage =
  | 'dashboard'
  | 'repairs'
  | 'customers'
  | 'inventory'
  | 'khata'
  | 'expenses'
  | 'reports'
  | 'settings';

const NAV_ITEMS: Array<{ id: NavPage; label: string; icon: React.ComponentType<{ className?: string }> }> = [
  { id: 'dashboard', label: 'Dashboard', icon: LayoutDashboard },
  { id: 'repairs', label: 'Repairs', icon: Wrench },
  { id: 'customers', label: 'Customers', icon: Users },
  { id: 'inventory', label: 'Inventory', icon: Package },
  { id: 'khata', label: 'Khata', icon: BookOpen },
  { id: 'expenses', label: 'Expenses', icon: Receipt },
  { id: 'reports', label: 'Reports', icon: BarChart3 },
  { id: 'settings', label: 'Settings', icon: SettingsIcon }
];

export function AppShell({
  activePage,
  onNavigate,
  shopName,
  pageTitle,
  headerActions,
  children
}: {
  activePage: NavPage;
  onNavigate: (page: NavPage) => void;
  shopName: string;
  pageTitle: string;
  headerActions?: React.ReactNode;
  children: React.ReactNode;
}) {
  return (
    <div className="flex h-screen w-screen overflow-hidden" style={{ backgroundColor: 'var(--bg-app)' }}>
      {/* Sidebar */}
      <aside
        style={{ backgroundColor: 'var(--bg-sidebar)' }}
        className="flex w-[228px] shrink-0 flex-col justify-between select-none"
      >
        <div>
          <div className="border-b border-white/10 px-4 py-4">
            <div className="truncate text-sm font-semibold text-white">{shopName}</div>
            <div className="mt-0.5 truncate text-[11px] text-white/55">
              Mobile Repairing POS
            </div>
          </div>

          <nav className="space-y-1 p-2.5">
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
                  className="flex h-9 w-full items-center gap-2.5 rounded-md px-3 text-left text-[13px] font-medium transition-colors hover:bg-white/10"
                >
                  <Icon className="h-4 w-4 shrink-0" />
                  <span className="truncate">{item.label}</span>
                </button>
              );
            })}
          </nav>
        </div>

        <div className="border-t border-white/10 px-4 py-3 text-[11px] text-white/45">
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
          className="flex h-14 shrink-0 items-center justify-between border-b px-6"
        >
          <h1 className="truncate text-lg font-semibold" style={{ color: 'var(--text-primary)' }}>
            {pageTitle}
          </h1>
          <div className="flex items-center gap-2">{headerActions}</div>
        </header>

        <main className="flex-1 overflow-y-auto p-6">{children}</main>
      </div>
    </div>
  );
}
