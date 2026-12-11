import { useEffect, useRef, type ReactNode } from 'react';
import clsx from 'clsx';
import {
  AlertTriangle, Briefcase, Car, ChevronLeft, ChevronRight, CircleAlert, CircleCheck, Film, Gift, GraduationCap,
  HeartPulse, Home, Info, Laptop, Loader2, PlusCircle, Receipt, ShoppingBag, Tag, TrendingUp, Utensils, X, Zap,
  PiggyBank, Plane, Dumbbell, Baby, PawPrint, Coffee, Smartphone, Wrench, type LucideIcon,
} from 'lucide-react';
import type { Severity } from '../lib/types';
import { currentMonth, monthLabel, shiftMonth } from '../lib/format';

/* ---------- Category icons ---------- */
export const ICONS: Record<string, LucideIcon> = {
  utensils: Utensils, car: Car, home: Home, zap: Zap, 'shopping-bag': ShoppingBag, 'heart-pulse': HeartPulse,
  film: Film, 'graduation-cap': GraduationCap, receipt: Receipt, tag: Tag, briefcase: Briefcase, laptop: Laptop,
  'trending-up': TrendingUp, gift: Gift, 'plus-circle': PlusCircle, 'piggy-bank': PiggyBank, plane: Plane,
  dumbbell: Dumbbell, baby: Baby, 'paw-print': PawPrint, coffee: Coffee, smartphone: Smartphone, wrench: Wrench,
};

export function CategoryIcon({ icon, color, size = 'md' }: { icon?: string | null; color?: string | null; size?: 'sm' | 'md' }) {
  const Icon = ICONS[icon ?? 'tag'] ?? Tag;
  const c = color ?? '#94a3b8';
  return (
    <span
      className={clsx('inline-flex shrink-0 items-center justify-center rounded-lg', size === 'sm' ? 'h-7 w-7' : 'h-9 w-9')}
      style={{ backgroundColor: `${c}1f`, color: c }}
      aria-hidden
    >
      <Icon size={size === 'sm' ? 14 : 17} strokeWidth={2} />
    </span>
  );
}

/* ---------- Modal ---------- */
export function Modal({ open, onClose, title, children, wide }: { open: boolean; onClose: () => void; title: string; children: ReactNode; wide?: boolean }) {
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && onClose();
    document.addEventListener('keydown', onKey);
    const prev = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    ref.current?.querySelector<HTMLElement>('input, select, textarea, button')?.focus();
    return () => {
      document.removeEventListener('keydown', onKey);
      document.body.style.overflow = prev;
    };
  }, [open, onClose]);
  if (!open) return null;
  return (
    <div className="fixed inset-0 z-50 flex items-end justify-center bg-forest-950/40 p-0 sm:items-center sm:p-4" onMouseDown={onClose}>
      <div
        ref={ref}
        role="dialog"
        aria-modal="true"
        aria-label={title}
        className={clsx('max-h-[92vh] w-full overflow-y-auto rounded-t-2xl bg-white p-6 shadow-xl sm:rounded-2xl', wide ? 'sm:max-w-2xl' : 'sm:max-w-md')}
        onMouseDown={(e) => e.stopPropagation()}
      >
        <div className="mb-5 flex items-center justify-between">
          <h2 className="text-xl font-semibold">{title}</h2>
          <button className="btn-ghost -mr-2 p-2" onClick={onClose} aria-label="Close">
            <X size={18} />
          </button>
        </div>
        {children}
      </div>
    </div>
  );
}

export function ConfirmDialog({ open, title, message, confirmLabel, onConfirm, onClose, busy }: {
  open: boolean; title: string; message: string; confirmLabel: string; onConfirm: () => void; onClose: () => void; busy?: boolean;
}) {
  return (
    <Modal open={open} onClose={onClose} title={title}>
      <p className="text-muted">{message}</p>
      <div className="mt-6 flex justify-end gap-2">
        <button className="btn-secondary" onClick={onClose}>Cancel</button>
        <button className="btn-danger" onClick={onConfirm} disabled={busy}>
          {busy && <Loader2 size={16} className="animate-spin" />} {confirmLabel}
        </button>
      </div>
    </Modal>
  );
}

/* ---------- Form field ---------- */
export function Field({ label, error, hint, children, htmlFor }: { label: string; error?: string; hint?: string; children: ReactNode; htmlFor?: string }) {
  return (
    <div>
      <label className="label" htmlFor={htmlFor}>{label}</label>
      {children}
      {error ? <p className="mt-1 text-xs text-coral" role="alert">{error}</p> : hint ? <p className="mt-1 text-xs text-muted">{hint}</p> : null}
    </div>
  );
}

/* ---------- Progress bar ---------- */
export function Progress({ percent, color, status }: { percent: number; color?: string; status?: 'ok' | 'warning' | 'exceeded' }) {
  const bg = status === 'exceeded' ? 'var(--color-coral)' : status === 'warning' ? 'var(--color-saffron)' : color ?? 'var(--color-leaf)';
  return (
    <div className="h-2 w-full overflow-hidden rounded-full bg-forest-50" role="progressbar" aria-valuenow={Math.round(percent)} aria-valuemin={0} aria-valuemax={100}>
      <div className="h-full rounded-full transition-[width] duration-500" style={{ width: `${Math.min(100, Math.max(percent, 1.5))}%`, backgroundColor: bg }} />
    </div>
  );
}

/* ---------- Severity ---------- */
export const SEVERITY: Record<Severity, { icon: LucideIcon; text: string; bg: string }> = {
  danger: { icon: CircleAlert, text: 'text-coral', bg: 'bg-coral-soft' },
  warning: { icon: AlertTriangle, text: 'text-amber', bg: 'bg-amber-soft' },
  success: { icon: CircleCheck, text: 'text-leaf', bg: 'bg-leaf-soft' },
  info: { icon: Info, text: 'text-forest-700', bg: 'bg-forest-50' },
};

export function SeverityIcon({ severity }: { severity: Severity }) {
  const s = SEVERITY[severity];
  return (
    <span className={clsx('inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-full', s.bg, s.text)}>
      <s.icon size={16} />
    </span>
  );
}

/* ---------- Month picker ---------- */
export function MonthPicker({ month, onChange }: { month: string; onChange: (m: string) => void }) {
  const isCurrent = month >= currentMonth();
  return (
    <div className="inline-flex items-center rounded-lg border border-line bg-white">
      <button className="p-2 text-muted hover:text-ink" onClick={() => onChange(shiftMonth(month, -1))} aria-label="Previous month">
        <ChevronLeft size={18} />
      </button>
      <span className="min-w-32 text-center text-sm font-medium">{monthLabel(month)}</span>
      <button className="p-2 text-muted hover:text-ink disabled:opacity-30" onClick={() => onChange(shiftMonth(month, 1))} disabled={isCurrent} aria-label="Next month">
        <ChevronRight size={18} />
      </button>
    </div>
  );
}

/* ---------- Misc ---------- */
export function PageHeader({ title, description, actions }: { title: string; description?: string; actions?: ReactNode }) {
  return (
    <div className="mb-6 flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
      <div>
        <h1 className="text-[28px] font-semibold">{title}</h1>
        {description && <p className="mt-1 text-muted">{description}</p>}
      </div>
      {actions && <div className="flex flex-wrap items-center gap-2">{actions}</div>}
    </div>
  );
}

export function EmptyState({ icon: Icon, title, message, action }: { icon: LucideIcon; title: string; message: string; action?: ReactNode }) {
  return (
    <div className="flex flex-col items-center px-6 py-12 text-center">
      <span className="mb-4 inline-flex h-12 w-12 items-center justify-center rounded-full bg-forest-50 text-forest-700">
        <Icon size={22} />
      </span>
      <h3 className="text-lg font-semibold">{title}</h3>
      <p className="mt-1 max-w-sm text-sm text-muted">{message}</p>
      {action && <div className="mt-5">{action}</div>}
    </div>
  );
}

export function Spinner({ label = 'Loading' }: { label?: string }) {
  return (
    <div className="flex items-center justify-center py-16 text-muted" role="status">
      <Loader2 className="animate-spin" size={22} />
      <span className="sr-only">{label}</span>
    </div>
  );
}

export function Skeleton({ className }: { className?: string }) {
  return <div className={clsx('animate-pulse rounded-lg bg-forest-50', className)} />;
}

export function ErrorState({ message, onRetry }: { message: string; onRetry?: () => void }) {
  return (
    <div className="panel flex flex-col items-center gap-3 p-8 text-center">
      <CircleAlert className="text-coral" />
      <p className="text-sm text-muted">{message}</p>
      {onRetry && <button className="btn-secondary" onClick={onRetry}>Try again</button>}
    </div>
  );
}
