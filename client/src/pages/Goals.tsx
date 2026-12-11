import { useState, type FormEvent } from 'react';
import clsx from 'clsx';
import { toast } from 'sonner';
import { CalendarClock, CircleCheck, Loader2, Minus, Pencil, PiggyBank, Plus, Trash2 } from 'lucide-react';
import { useContribute, useDeleteGoal, useGoals, useSaveGoal } from '../hooks/queries';
import { useCurrency } from '../hooks/useAuth';
import { ConfirmDialog, EmptyState, ErrorState, Field, Modal, PageHeader, Skeleton } from '../components/ui';
import { ApiError } from '../lib/api';
import { formatDate, formatMoney, todayISO } from '../lib/format';
import type { Goal } from '../lib/types';

const COLORS = ['#10b981', '#6366f1', '#f59e0b', '#ec4899', '#0ea5e9', '#ef4444', '#8b5cf6', '#14b8a6'];

/** A ring that fills up as the goal progresses. */
function Ring({ percent, color }: { percent: number; color: string }) {
  const r = 34;
  const c = 2 * Math.PI * r;
  return (
    <svg viewBox="0 0 80 80" className="h-20 w-20 -rotate-90" aria-hidden>
      <circle cx="40" cy="40" r={r} fill="none" stroke="#eef4f0" strokeWidth="8" />
      <circle cx="40" cy="40" r={r} fill="none" stroke={color} strokeWidth="8" strokeLinecap="round" strokeDasharray={c} strokeDashoffset={c * (1 - percent / 100)} className="transition-[stroke-dashoffset] duration-700" />
    </svg>
  );
}

function GoalForm({ open, goal, onClose }: { open: boolean; goal: Goal | null; onClose: () => void }) {
  const currency = useCurrency();
  const save = useSaveGoal();
  const [form, setForm] = useState({ name: '', targetAmount: '', deadline: '', color: COLORS[0] });
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [lastOpen, setLastOpen] = useState(false);
  if (open !== lastOpen) {
    setLastOpen(open);
    if (open) {
      setForm(goal ? { name: goal.name, targetAmount: String(goal.targetAmount), deadline: goal.deadline ?? '', color: goal.color } : { name: '', targetAmount: '', deadline: '', color: COLORS[0] });
      setErrors({});
    }
  }

  async function submit(e: FormEvent) {
    e.preventDefault();
    const local: Record<string, string> = {};
    if (!form.name.trim()) local.name = 'Give the goal a name';
    if (!(Number(form.targetAmount) > 0)) local.targetAmount = 'Enter a target greater than 0';
    setErrors(local);
    if (Object.keys(local).length) return;
    try {
      await save.mutateAsync({ id: goal?.id, name: form.name.trim(), targetAmount: Number(form.targetAmount), deadline: form.deadline || null, color: form.color });
      toast.success(goal ? 'Goal updated' : 'Goal created');
      onClose();
    } catch (err) {
      if (err instanceof ApiError) setErrors(Object.keys(err.fields).length ? err.fields : { name: err.message });
    }
  }

  return (
    <Modal open={open} onClose={onClose} title={goal ? 'Edit goal' : 'New savings goal'}>
      <form onSubmit={submit} className="space-y-4" noValidate>
        <Field label="What are you saving for?" error={errors.name} htmlFor="g-name">
          <input id="g-name" className="input" placeholder="e.g. Emergency fund" maxLength={100} value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} />
        </Field>
        <Field label={`Target amount (${currency})`} error={errors.targetAmount} htmlFor="g-target">
          <input id="g-target" className="input num" type="number" min="0" step="0.01" inputMode="decimal" value={form.targetAmount} onChange={(e) => setForm({ ...form, targetAmount: e.target.value })} />
        </Field>
        <Field label="Target date (optional)" error={errors.deadline} hint="We'll work out how much to save each month." htmlFor="g-deadline">
          <input id="g-deadline" className="input" type="date" min={todayISO()} value={form.deadline} onChange={(e) => setForm({ ...form, deadline: e.target.value })} />
        </Field>
        <fieldset>
          <legend className="label">Colour</legend>
          <div className="flex flex-wrap gap-2">
            {COLORS.map((c) => (
              <button key={c} type="button" onClick={() => setForm({ ...form, color: c })} aria-label={`Colour ${c}`} aria-pressed={form.color === c}
                className={clsx('h-8 w-8 rounded-full ring-offset-2', form.color === c && 'ring-2 ring-ink')} style={{ backgroundColor: c }} />
            ))}
          </div>
        </fieldset>
        <div className="flex justify-end gap-2 pt-2">
          <button type="button" className="btn-secondary" onClick={onClose}>Cancel</button>
          <button className="btn-primary" disabled={save.isPending}>{save.isPending && <Loader2 size={16} className="animate-spin" />} {goal ? 'Save changes' : 'Create goal'}</button>
        </div>
      </form>
    </Modal>
  );
}

function ContributeForm({ goal, mode, onClose }: { goal: Goal | null; mode: 'add' | 'withdraw'; onClose: () => void }) {
  const currency = useCurrency();
  const contribute = useContribute();
  const [amount, setAmount] = useState('');
  const [note, setNote] = useState('');
  const [error, setError] = useState('');
  const [lastGoal, setLastGoal] = useState<Goal | null>(null);
  if (goal !== lastGoal) {
    setLastGoal(goal);
    setAmount('');
    setNote('');
    setError('');
  }

  async function submit(e: FormEvent) {
    e.preventDefault();
    if (!goal) return;
    const n = Number(amount);
    if (!(n > 0)) return setError('Enter an amount greater than 0');
    try {
      const r = await contribute.mutateAsync({ id: goal.id, amount: mode === 'add' ? n : -n, note });
      toast.success(r.goal.completed ? `You reached "${goal.name}"! 🎉` : mode === 'add' ? 'Savings added' : 'Withdrawal recorded');
      onClose();
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Could not save');
    }
  }

  return (
    <Modal open={!!goal} onClose={onClose} title={mode === 'add' ? `Add to "${goal?.name}"` : `Withdraw from "${goal?.name}"`}>
      <form onSubmit={submit} className="space-y-4" noValidate>
        <p className="num text-sm text-muted">Saved so far: {goal && formatMoney(goal.currentAmount, currency)} of {goal && formatMoney(goal.targetAmount, currency)}</p>
        <Field label={`Amount (${currency})`} error={error} htmlFor="c-amount">
          <input id="c-amount" className="input num" type="number" min="0" step="0.01" inputMode="decimal" value={amount} onChange={(e) => setAmount(e.target.value)} />
        </Field>
        {mode === 'add' && goal && goal.remaining > 0 && (
          <button type="button" className="text-sm text-forest-700 hover:underline" onClick={() => setAmount(String(goal.remaining))}>
            Fill the rest ({formatMoney(goal.remaining, currency)})
          </button>
        )}
        <Field label="Note (optional)" htmlFor="c-note">
          <input id="c-note" className="input" maxLength={255} value={note} onChange={(e) => setNote(e.target.value)} />
        </Field>
        <div className="flex justify-end gap-2 pt-2">
          <button type="button" className="btn-secondary" onClick={onClose}>Cancel</button>
          <button className="btn-primary" disabled={contribute.isPending}>{contribute.isPending && <Loader2 size={16} className="animate-spin" />} {mode === 'add' ? 'Add savings' : 'Withdraw'}</button>
        </div>
      </form>
    </Modal>
  );
}

export default function Goals() {
  const currency = useCurrency();
  const { data: goals, isLoading, isError, refetch } = useGoals();
  const del = useDeleteGoal();
  const [form, setForm] = useState<{ open: boolean; goal: Goal | null }>({ open: false, goal: null });
  const [contrib, setContrib] = useState<{ goal: Goal | null; mode: 'add' | 'withdraw' }>({ goal: null, mode: 'add' });
  const [toDelete, setToDelete] = useState<Goal | null>(null);

  const totalSaved = goals?.reduce((s, g) => s + g.currentAmount, 0) ?? 0;
  const totalTarget = goals?.reduce((s, g) => s + g.targetAmount, 0) ?? 0;
  const monthly = goals?.reduce((s, g) => s + (g.monthlyNeeded ?? 0), 0) ?? 0;

  return (
    <div>
      <PageHeader
        title="Savings goals"
        description="Put money aside for the things that matter and watch the progress."
        actions={<button className="btn-primary" onClick={() => setForm({ open: true, goal: null })}><Plus size={16} /> New goal</button>}
      />

      {isError ? (
        <ErrorState message="We couldn't load your goals." onRetry={() => refetch()} />
      ) : isLoading || !goals ? (
        <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">{Array.from({ length: 3 }, (_, i) => <Skeleton key={i} className="h-56" />)}</div>
      ) : goals.length === 0 ? (
        <div className="panel">
          <EmptyState icon={PiggyBank} title="Create your first goal" message="An emergency fund, a new laptop, a trip home — set a target and an optional date." action={<button className="btn-primary" onClick={() => setForm({ open: true, goal: null })}><Plus size={16} /> New goal</button>} />
        </div>
      ) : (
        <>
          <div className="mb-6 flex flex-wrap gap-x-8 gap-y-2 text-sm">
            <span className="num">Saved <strong>{formatMoney(totalSaved, currency)}</strong> of {formatMoney(totalTarget, currency)}</span>
            {monthly > 0 && <span className="num">To stay on schedule: <strong>{formatMoney(monthly, currency)}</strong> a month</span>}
          </div>
          <ul className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
            {goals.map((g) => (
              <li key={g.id} className="panel flex flex-col p-5">
                <div className="flex items-start gap-4">
                  <div className="relative">
                    <Ring percent={g.percent} color={g.color} />
                    <span className="num absolute inset-0 flex items-center justify-center text-sm font-semibold">{Math.round(g.percent)}%</span>
                  </div>
                  <div className="min-w-0 flex-1">
                    <h3 className="truncate font-sans text-base font-semibold">{g.name}</h3>
                    <p className="num mt-0.5 text-sm text-muted">{formatMoney(g.currentAmount, currency)} of {formatMoney(g.targetAmount, currency)}</p>
                    {g.completed ? (
                      <p className="mt-2 inline-flex items-center gap-1 text-sm font-medium text-leaf"><CircleCheck size={15} /> Goal reached</p>
                    ) : g.deadline ? (
                      <p className={clsx('mt-2 inline-flex items-center gap-1 text-sm', g.overdue ? 'text-coral' : 'text-muted')}>
                        <CalendarClock size={15} /> {g.overdue ? 'Past target date' : `By ${formatDate(g.deadline)}`}
                      </p>
                    ) : (
                      <p className="mt-2 text-sm text-muted">No target date</p>
                    )}
                  </div>
                  <div className="flex">
                    <button className="btn-ghost p-1.5" onClick={() => setForm({ open: true, goal: g })} aria-label={`Edit ${g.name}`}><Pencil size={15} /></button>
                    <button className="btn-ghost p-1.5 hover:text-coral" onClick={() => setToDelete(g)} aria-label={`Delete ${g.name}`}><Trash2 size={15} /></button>
                  </div>
                </div>
                {!g.completed && g.monthlyNeeded !== null && (
                  <p className="num mt-4 rounded-lg bg-forest-50 px-3 py-2 text-sm">
                    Save <strong>{formatMoney(g.monthlyNeeded, currency)}</strong> a month to reach it on time.
                  </p>
                )}
                <div className="mt-auto flex gap-2 pt-4">
                  <button className="btn-primary flex-1" onClick={() => setContrib({ goal: g, mode: 'add' })} disabled={g.completed}><Plus size={15} /> Add savings</button>
                  <button className="btn-secondary" onClick={() => setContrib({ goal: g, mode: 'withdraw' })} disabled={g.currentAmount === 0} aria-label={`Withdraw from ${g.name}`}><Minus size={15} /></button>
                </div>
              </li>
            ))}
          </ul>
        </>
      )}

      <GoalForm open={form.open} goal={form.goal} onClose={() => setForm({ open: false, goal: null })} />
      <ContributeForm goal={contrib.goal} mode={contrib.mode} onClose={() => setContrib({ goal: null, mode: 'add' })} />
      <ConfirmDialog
        open={!!toDelete}
        title="Delete goal?"
        message={`"${toDelete?.name}" and its saving history will be removed.`}
        confirmLabel="Delete goal"
        busy={del.isPending}
        onConfirm={async () => {
          if (toDelete) await del.mutateAsync(toDelete.id).then(() => toast.success('Goal deleted')).catch(() => toast.error('Could not delete'));
          setToDelete(null);
        }}
        onClose={() => setToDelete(null)}
      />
    </div>
  );
}
