import { useState, type FormEvent } from 'react';
import clsx from 'clsx';
import { toast } from 'sonner';
import { Copy, Loader2, Pencil, Plus, Trash2, Wallet } from 'lucide-react';
import { useBudgets, useCategories, useCategoryBreakdown, useCopyBudgets, useDeleteBudget, useSaveBudget } from '../hooks/queries';
import { useCurrency } from '../hooks/useAuth';
import { CategoryIcon, ConfirmDialog, EmptyState, ErrorState, Field, Modal, MonthPicker, PageHeader, Progress, Skeleton } from '../components/ui';
import { ApiError } from '../lib/api';
import { currentMonth, formatMoney, monthLabel, shiftMonth } from '../lib/format';
import type { Budget } from '../lib/types';

function BudgetForm({ open, onClose, month, budget, presetCategory, usedCategoryIds }: {
  open: boolean; onClose: () => void; month: string; budget: Budget | null; presetCategory?: number | null; usedCategoryIds: (number | null)[];
}) {
  const currency = useCurrency();
  const { data: categories = [] } = useCategories();
  const save = useSaveBudget();
  const [categoryId, setCategoryId] = useState<string>('');
  const [amount, setAmount] = useState('');
  const [error, setError] = useState('');
  const [lastOpen, setLastOpen] = useState(false);

  // Reset when the dialog opens (derived state pattern, avoids an extra effect).
  if (open !== lastOpen) {
    setLastOpen(open);
    if (open) {
      setCategoryId(budget ? String(budget.categoryId ?? '') : presetCategory !== undefined ? String(presetCategory ?? '') : '');
      setAmount(budget ? String(budget.amount) : '');
      setError('');
    }
  }

  const options = categories.filter((c) => c.type === 'expense' && (!usedCategoryIds.includes(c.id) || budget?.categoryId === c.id));
  const overallTaken = usedCategoryIds.includes(null) && budget?.categoryId !== null;

  async function submit(e: FormEvent) {
    e.preventDefault();
    const n = Number(amount);
    if (!n || n <= 0) return setError('Enter an amount greater than 0');
    try {
      await save.mutateAsync({ id: budget?.id, month, amount: n, categoryId: categoryId ? Number(categoryId) : null });
      toast.success(budget ? 'Budget updated' : 'Budget created');
      onClose();
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Could not save the budget');
    }
  }

  return (
    <Modal open={open} onClose={onClose} title={budget ? 'Edit budget' : `New budget for ${monthLabel(month)}`}>
      <form onSubmit={submit} className="space-y-4" noValidate>
        <Field label="Applies to" htmlFor="b-cat" hint="An overall budget covers all expenses in the month.">
          <select id="b-cat" className="input" value={categoryId} disabled={!!budget} onChange={(e) => setCategoryId(e.target.value)}>
            {(!overallTaken || budget?.categoryId === null) && <option value="">All expenses (overall budget)</option>}
            {options.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
          </select>
        </Field>
        <Field label={`Monthly limit (${currency})`} error={error} htmlFor="b-amount">
          <input id="b-amount" className="input num" type="number" min="0" step="0.01" inputMode="decimal" value={amount} onChange={(e) => setAmount(e.target.value)} />
        </Field>
        <div className="flex justify-end gap-2 pt-2">
          <button type="button" className="btn-secondary" onClick={onClose}>Cancel</button>
          <button className="btn-primary" disabled={save.isPending}>{save.isPending && <Loader2 size={16} className="animate-spin" />} {budget ? 'Save changes' : 'Create budget'}</button>
        </div>
      </form>
    </Modal>
  );
}

const STATUS_TEXT = { ok: 'On track', warning: 'Nearly used', exceeded: 'Over budget' } as const;

export default function Budgets() {
  const currency = useCurrency();
  const [month, setMonth] = useState(currentMonth());
  const { data: budgets, isLoading, isError, refetch } = useBudgets(month);
  const { data: spending = [] } = useCategoryBreakdown(month, 'expense');
  const copy = useCopyBudgets();
  const del = useDeleteBudget();
  const [form, setForm] = useState<{ open: boolean; budget: Budget | null; preset?: number | null }>({ open: false, budget: null });
  const [toDelete, setToDelete] = useState<Budget | null>(null);

  const overall = budgets?.find((b) => b.categoryId === null);
  const perCategory = budgets?.filter((b) => b.categoryId !== null) ?? [];
  const used = budgets?.map((b) => b.categoryId) ?? [];
  const unbudgeted = spending.filter((s) => s.categoryId && !used.includes(s.categoryId));
  const totalPlanned = perCategory.reduce((s, b) => s + b.amount, 0);

  async function copyPrevious() {
    try {
      const r = await copy.mutateAsync(month);
      toast.success(r.copied ? `Copied ${r.copied} budget${r.copied > 1 ? 's' : ''} from ${monthLabel(shiftMonth(month, -1))}` : `No budgets to copy from ${monthLabel(shiftMonth(month, -1))}`);
    } catch {
      toast.error('Could not copy budgets');
    }
  }

  return (
    <div>
      <PageHeader
        title="Budgets"
        description="Set monthly limits. You'll get an alert at 80% and when a limit is passed."
        actions={
          <>
            <MonthPicker month={month} onChange={setMonth} />
            <button className="btn-secondary" onClick={copyPrevious} disabled={copy.isPending}><Copy size={16} /> Copy last month</button>
            <button className="btn-primary" onClick={() => setForm({ open: true, budget: null })}><Plus size={16} /> New budget</button>
          </>
        }
      />

      {isError ? (
        <ErrorState message="We couldn't load your budgets." onRetry={() => refetch()} />
      ) : isLoading || !budgets ? (
        <div className="grid gap-4 md:grid-cols-2">{Array.from({ length: 4 }, (_, i) => <Skeleton key={i} className="h-32" />)}</div>
      ) : budgets.length === 0 ? (
        <div className="panel">
          <EmptyState
            icon={Wallet}
            title={`No budgets for ${monthLabel(month)}`}
            message="Start with one overall limit for the month, then add limits for the categories you want to watch."
            action={<div className="flex flex-wrap justify-center gap-2"><button className="btn-secondary" onClick={copyPrevious}>Copy last month</button><button className="btn-primary" onClick={() => setForm({ open: true, budget: null, preset: null })}>Set overall budget</button></div>}
          />
        </div>
      ) : (
        <div className="space-y-6">
          {overall ? (
            <section className="panel p-6">
              <div className="flex flex-wrap items-start justify-between gap-4">
                <div>
                  <p className="text-sm text-muted">Overall budget · {monthLabel(month)}</p>
                  <p className="num mt-1 font-display text-3xl font-semibold">
                    {formatMoney(overall.spent, currency)} <span className="text-lg font-normal text-muted">of {formatMoney(overall.amount, currency)}</span>
                  </p>
                  <p className={clsx('mt-1 text-sm', overall.remaining < 0 ? 'text-coral' : 'text-muted')}>
                    {overall.remaining >= 0 ? `${formatMoney(overall.remaining, currency)} left` : `${formatMoney(-overall.remaining, currency)} over`}
                    {totalPlanned > overall.amount && <span className="text-amber"> · category limits add up to {formatMoney(totalPlanned, currency)}, more than the overall budget</span>}
                  </p>
                </div>
                <div className="flex gap-1">
                  <button className="btn-ghost p-2" onClick={() => setForm({ open: true, budget: overall })} aria-label="Edit overall budget"><Pencil size={16} /></button>
                  <button className="btn-ghost p-2 hover:text-coral" onClick={() => setToDelete(overall)} aria-label="Delete overall budget"><Trash2 size={16} /></button>
                </div>
              </div>
              <div className="mt-4"><Progress percent={overall.percent} status={overall.status} color="var(--color-forest-700)" /></div>
            </section>
          ) : (
            <button className="w-full rounded-xl border border-dashed border-line p-4 text-sm text-muted hover:border-forest-700 hover:text-ink" onClick={() => setForm({ open: true, budget: null, preset: null })}>
              + Add an overall limit for all expenses this month
            </button>
          )}

          {perCategory.length > 0 && (
            <ul className="grid gap-4 md:grid-cols-2">
              {perCategory.map((b) => (
                <li key={b.id} className="panel p-5">
                  <div className="flex items-start gap-3">
                    <CategoryIcon icon={b.categoryIcon} color={b.categoryColor} />
                    <div className="min-w-0 flex-1">
                      <div className="flex items-center justify-between gap-2">
                        <h3 className="truncate font-sans text-base font-semibold">{b.categoryName}</h3>
                        <span className={clsx('rounded-full px-2 py-0.5 text-xs font-medium', b.status === 'exceeded' ? 'bg-coral-soft text-coral' : b.status === 'warning' ? 'bg-amber-soft text-amber' : 'bg-leaf-soft text-leaf')}>
                          {STATUS_TEXT[b.status]}
                        </span>
                      </div>
                      <p className="num mt-0.5 text-sm text-muted">{formatMoney(b.spent, currency)} of {formatMoney(b.amount, currency)} · {b.percent}%</p>
                    </div>
                  </div>
                  <div className="mt-4"><Progress percent={b.percent} status={b.status} color={b.categoryColor ?? undefined} /></div>
                  <div className="mt-3 flex items-center justify-between">
                    <span className={clsx('num text-sm', b.remaining < 0 ? 'text-coral' : 'text-muted')}>
                      {b.remaining >= 0 ? `${formatMoney(b.remaining, currency)} left` : `${formatMoney(-b.remaining, currency)} over`}
                    </span>
                    <div className="flex gap-1">
                      <button className="btn-ghost p-1.5" onClick={() => setForm({ open: true, budget: b })} aria-label={`Edit ${b.categoryName} budget`}><Pencil size={15} /></button>
                      <button className="btn-ghost p-1.5 hover:text-coral" onClick={() => setToDelete(b)} aria-label={`Delete ${b.categoryName} budget`}><Trash2 size={15} /></button>
                    </div>
                  </div>
                </li>
              ))}
            </ul>
          )}

          {unbudgeted.length > 0 && (
            <section className="panel p-5">
              <h2 className="text-lg font-semibold">Spending without a budget</h2>
              <p className="mt-1 text-sm text-muted">These categories have expenses this month but no limit.</p>
              <ul className="mt-4 divide-y divide-line">
                {unbudgeted.map((s) => (
                  <li key={s.name} className="flex items-center gap-3 py-2.5">
                    <CategoryIcon icon={s.icon} color={s.color} size="sm" />
                    <span className="flex-1 text-sm">{s.name}</span>
                    <span className="num text-sm font-medium">{formatMoney(s.total, currency)}</span>
                    <button className="btn-ghost px-2 py-1 text-forest-700" onClick={() => setForm({ open: true, budget: null, preset: s.categoryId })}>Set limit</button>
                  </li>
                ))}
              </ul>
            </section>
          )}
        </div>
      )}

      <BudgetForm open={form.open} budget={form.budget} presetCategory={form.preset} month={month} usedCategoryIds={used} onClose={() => setForm({ open: false, budget: null })} />
      <ConfirmDialog
        open={!!toDelete}
        title="Delete budget?"
        message={`The ${toDelete?.categoryName ?? 'overall'} budget for ${monthLabel(month)} will be removed. Your transactions are not affected.`}
        confirmLabel="Delete budget"
        busy={del.isPending}
        onConfirm={async () => {
          if (toDelete) await del.mutateAsync(toDelete.id).then(() => toast.success('Budget deleted')).catch(() => toast.error('Could not delete'));
          setToDelete(null);
        }}
        onClose={() => setToDelete(null)}
      />
    </div>
  );
}
