import { createContext, useContext, useEffect, useState, type ReactNode } from 'react';
import { NavLink, Outlet, useLocation } from 'react-router';
import clsx from 'clsx';
import { ArrowLeftRight, BarChart3, FileText, LayoutDashboard, LogOut, Menu, PiggyBank, Plus, Settings, Wallet, X } from 'lucide-react';
import { useAuth } from '../hooks/useAuth';
import { NotificationBell } from './NotificationBell';
import { TransactionForm } from './TransactionForm';
import type { Transaction, TxType } from '../lib/types';

const NAV = [
  { to: '/dashboard', label: 'Dashboard', icon: LayoutDashboard },
  { to: '/transactions', label: 'Transactions', icon: ArrowLeftRight },
  { to: '/budgets', label: 'Budgets', icon: Wallet },
  { to: '/goals', label: 'Savings goals', icon: PiggyBank },
  { to: '/analytics', label: 'Analytics & insights', icon: BarChart3 },
  { to: '/reports', label: 'Monthly reports', icon: FileText },
  { to: '/settings', label: 'Settings', icon: Settings },
];

/** Lets any page open the shared "Add / edit transaction" dialog. */
const TxDialogContext = createContext<(opts?: { transaction?: Transaction; type?: TxType }) => void>(() => {});
export const useTransactionDialog = () => useContext(TxDialogContext);

export function Logo({ light }: { light?: boolean }) {
  return (
    <span className="flex items-center gap-2.5">
      <img src="/favicon.svg" alt="" className="h-8 w-8" />
      <span className={clsx('font-display text-lg font-semibold tracking-tight', light ? 'text-white' : 'text-ink')}>Smart Finance</span>
    </span>
  );
}

function Sidebar({ onNavigate }: { onNavigate?: () => void }) {
  const { user, logout } = useAuth();
  return (
    <div className="flex h-full flex-col bg-forest-900 px-4 py-6 text-forest-100">
      <div className="px-2">
        <Logo light />
      </div>
      <nav className="mt-10 flex-1 space-y-1" aria-label="Main">
        {NAV.map(({ to, label, icon: Icon }) => (
          <NavLink
            key={to}
            to={to}
            onClick={onNavigate}
            className={({ isActive }) =>
              clsx(
                'flex items-center gap-3 rounded-lg px-3 py-2.5 text-sm font-medium transition-colors',
                isActive ? 'bg-forest-800 text-white shadow-[inset_3px_0_0_var(--color-saffron)]' : 'text-forest-100/75 hover:bg-forest-800/60 hover:text-white',
              )
            }
          >
            <Icon size={18} />
            {label}
          </NavLink>
        ))}
      </nav>
      <div className="mt-6 border-t border-forest-800 pt-4">
        <div className="flex items-center gap-3 px-2">
          <span className="flex h-9 w-9 items-center justify-center rounded-full bg-saffron font-display font-semibold text-forest-950">
            {user?.name.charAt(0).toUpperCase()}
          </span>
          <div className="min-w-0 flex-1">
            <p className="truncate text-sm font-medium text-white">{user?.name}</p>
            <p className="truncate text-xs text-forest-100/60">{user?.email}</p>
          </div>
          <button onClick={logout} className="rounded-lg p-2 text-forest-100/70 hover:bg-forest-800 hover:text-white" aria-label="Log out" title="Log out">
            <LogOut size={17} />
          </button>
        </div>
      </div>
    </div>
  );
}

export function AppLayout() {
  const [drawer, setDrawer] = useState(false);
  const [dialog, setDialog] = useState<{ open: boolean; transaction?: Transaction; type?: TxType }>({ open: false });
  const location = useLocation();

  useEffect(() => setDrawer(false), [location.pathname]);

  const openDialog = (opts?: { transaction?: Transaction; type?: TxType }) => setDialog({ open: true, ...opts });

  return (
    <TxDialogContext.Provider value={openDialog}>
      <a href="#main" className="sr-only focus:not-sr-only focus:fixed focus:top-2 focus:left-2 focus:z-50 focus:rounded focus:bg-white focus:px-3 focus:py-2">
        Skip to content
      </a>
      <div className="min-h-screen lg:grid lg:grid-cols-[260px_1fr]">
        <aside className="hidden bg-forest-900 lg:block">
          <div className="sticky top-0 h-screen"><Sidebar /></div>
        </aside>

        {drawer && (
          <div className="fixed inset-0 z-40 lg:hidden">
            <div className="absolute inset-0 bg-forest-950/50" onClick={() => setDrawer(false)} />
            <div className="absolute inset-y-0 left-0 w-72">
              <Sidebar onNavigate={() => setDrawer(false)} />
              <button className="absolute top-5 right-3 rounded p-1 text-white" onClick={() => setDrawer(false)} aria-label="Close menu">
                <X size={20} />
              </button>
            </div>
          </div>
        )}

        <div className="min-w-0">
          <header className="sticky top-0 z-30 flex items-center justify-between gap-3 border-b border-line bg-paper/90 px-4 py-3 backdrop-blur sm:px-8">
            <div className="flex items-center gap-2 lg:hidden">
              <button className="rounded-lg p-2 hover:bg-forest-50" onClick={() => setDrawer(true)} aria-label="Open menu">
                <Menu size={20} />
              </button>
              <Logo />
            </div>
            <div className="hidden lg:block" />
            <div className="flex items-center gap-2">
              <NotificationBell />
              <button className="btn-primary hidden sm:inline-flex" onClick={() => openDialog()}>
                <Plus size={16} /> Add transaction
              </button>
            </div>
          </header>

          <main id="main" className="mx-auto max-w-7xl px-4 py-6 pb-24 sm:px-8 sm:py-8">
            <Outlet />
          </main>
        </div>
      </div>

      {/* Floating add button on small screens */}
      <button
        className="fixed right-5 bottom-5 z-30 flex h-14 w-14 items-center justify-center rounded-full bg-forest-900 text-white shadow-lg sm:hidden"
        onClick={() => openDialog()}
        aria-label="Add transaction"
      >
        <Plus size={24} />
      </button>

      <TransactionForm open={dialog.open} transaction={dialog.transaction} defaultType={dialog.type} onClose={() => setDialog({ open: false })} />
    </TxDialogContext.Provider>
  );
}

export function AuthShell({ children }: { children: ReactNode }) {
  return <div className="min-h-screen bg-paper">{children}</div>;
}
