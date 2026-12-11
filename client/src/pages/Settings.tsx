import { useState, type FormEvent, type ReactNode } from 'react';
import { toast } from 'sonner';
import { Loader2, Pencil, Plus, Trash2 } from 'lucide-react';
import clsx from 'clsx';
import { useAuth } from '../hooks/useAuth';
import { useCategories, useDeleteCategory, useSaveCategory } from '../hooks/queries';
import { CategoryIcon, ConfirmDialog, Field, ICONS, Modal, PageHeader } from '../components/ui';
import { api, ApiError } from '../lib/api';
import { CURRENCIES } from '../lib/format';
import type { Category, User } from '../lib/types';

const PALETTE = ['#f97316', '#3b82f6', '#8b5cf6', '#eab308', '#ec4899', '#ef4444', '#14b8a6', '#6366f1', '#64748b', '#10b981', '#06b6d4', '#84cc16'];

function Section({ title, description, children }: { title: string; description: string; children: ReactNode }) {
  return (
    <section className="panel grid gap-6 p-6 md:grid-cols-[240px_1fr]">
      <div>
        <h2 className="text-lg font-semibold">{title}</h2>
        <p className="mt-1 text-sm text-muted">{description}</p>
      </div>
      <div>{children}</div>
    </section>
  );
}

function ProfileForm() {
  const { user, setUser } = useAuth();
  const [name, setName] = useState(user?.name ?? '');
  const [currency, setCurrency] = useState(user?.currency ?? 'LKR');
  const [busy, setBusy] = useState(false);
  async function submit(e: FormEvent) {
    e.preventDefault();
    setBusy(true);
    try {
      const r = await api.patch<{ user: User }>('/auth/me', { name, currency });
      setUser(r.user);
      toast.success('Profile saved');
    } catch (err) {
      toast.error(err instanceof ApiError ? err.message : 'Could not save');
    } finally {
      setBusy(false);
    }
  }
  return (
    <form onSubmit={submit} className="grid max-w-md gap-4">
      <Field label="Name" htmlFor="s-name"><input id="s-name" className="input" value={name} onChange={(e) => setName(e.target.value)} /></Field>
      <Field label="Email" htmlFor="s-email" hint="Email can't be changed."><input id="s-email" className="input bg-forest-50" value={user?.email ?? ''} disabled /></Field>
      <Field label="Currency" htmlFor="s-cur" hint="Changes how amounts are labelled. Existing amounts are not converted.">
        <select id="s-cur" className="input" value={currency} onChange={(e) => setCurrency(e.target.value)}>{CURRENCIES.map((c) => <option key={c}>{c}</option>)}</select>
      </Field>
      <div><button className="btn-primary" disabled={busy}>{busy && <Loader2 size={16} className="animate-spin" />} Save profile</button></div>
    </form>
  );
}

function PasswordForm() {
  const [form, setForm] = useState({ currentPassword: '', newPassword: '', confirm: '' });
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [busy, setBusy] = useState(false);
  async function submit(e: FormEvent) {
    e.preventDefault();
    if (form.newPassword !== form.confirm) return setErrors({ confirm: "Passwords don't match" });
    setBusy(true);
    setErrors({});
    try {
      await api.post('/auth/change-password', { currentPassword: form.currentPassword, newPassword: form.newPassword });
      toast.success('Password changed. Other devices have been signed out.');
      setForm({ currentPassword: '', newPassword: '', confirm: '' });
    } catch (err) {
      if (err instanceof ApiError) setErrors(Object.keys(err.fields).length ? err.fields : { currentPassword: err.message });
    } finally {
      setBusy(false);
    }
  }
  return (
    <form onSubmit={submit} className="grid max-w-md gap-4" noValidate>
      <Field label="Current password" error={errors.currentPassword} htmlFor="p-cur"><input id="p-cur" type="password" autoComplete="current-password" className="input" value={form.currentPassword} onChange={(e) => setForm({ ...form, currentPassword: e.target.value })} /></Field>
      <Field label="New password" error={errors.newPassword} hint="At least 8 characters with a letter and a number." htmlFor="p-new"><input id="p-new" type="password" autoComplete="new-password" className="input" value={form.newPassword} onChange={(e) => setForm({ ...form, newPassword: e.target.value })} /></Field>
      <Field label="Confirm new password" error={errors.confirm} htmlFor="p-conf"><input id="p-conf" type="password" autoComplete="new-password" className="input" value={form.confirm} onChange={(e) => setForm({ ...form, confirm: e.target.value })} /></Field>
      <div><button className="btn-primary" disabled={busy || !form.currentPassword || !form.newPassword}>{busy && <Loader2 size={16} className="animate-spin" />} Change password</button></div>
    </form>
  );
}

function CategoryForm({ open, category, onClose }: { open: boolean; category: Category | null; onClose: () => void }) {
  const save = useSaveCategory();
  const [form, setForm] = useState({ name: '', type: 'expense' as 'income' | 'expense', color: PALETTE[0], icon: 'tag' });
  const [error, setError] = useState('');
  const [lastOpen, setLastOpen] = useState(false);
  if (open !== lastOpen) {
    setLastOpen(open);
    if (open) {
      setForm(category ? { name: category.name, type: category.type, color: category.color, icon: category.icon } : { name: '', type: 'expense', color: PALETTE[0], icon: 'tag' });
      setError('');
    }
  }
  async function submit(e: FormEvent) {
    e.preventDefault();
    if (!form.name.trim()) return setError('Enter a name');
    try {
      await save.mutateAsync({ id: category?.id, ...form, name: form.name.trim() });
      toast.success(category ? 'Category updated' : 'Category created');
      onClose();
    } catch (err) {
      setError(err instanceof ApiError ? (err.status === 409 ? 'A category with this name already exists' : err.message) : 'Could not save');
    }
  }
  return (
    <Modal open={open} onClose={onClose} title={category ? 'Edit category' : 'New category'}>
      <form onSubmit={submit} className="space-y-4" noValidate>
        <div className="flex items-center gap-3">
          <CategoryIcon icon={form.icon} color={form.color} />
          <input className="input" placeholder="Category name" aria-label="Category name" maxLength={50} value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} />
        </div>
        {error && <p className="text-xs text-coral">{error}</p>}
        {!category && (
          <Field label="Type" htmlFor="c-type">
            <select id="c-type" className="input" value={form.type} onChange={(e) => setForm({ ...form, type: e.target.value as 'income' | 'expense' })}>
              <option value="expense">Expense</option><option value="income">Income</option>
            </select>
          </Field>
        )}
        <fieldset>
          <legend className="label">Icon</legend>
          <div className="grid grid-cols-8 gap-1.5">
            {Object.entries(ICONS).map(([key, Icon]) => (
              <button key={key} type="button" aria-label={key} aria-pressed={form.icon === key} onClick={() => setForm({ ...form, icon: key })}
                className={clsx('flex h-9 items-center justify-center rounded-lg border', form.icon === key ? 'border-forest-700 bg-forest-50 text-ink' : 'border-line text-muted hover:text-ink')}>
                <Icon size={16} />
              </button>
            ))}
          </div>
        </fieldset>
        <fieldset>
          <legend className="label">Colour</legend>
          <div className="flex flex-wrap gap-2">
            {PALETTE.map((c) => (
              <button key={c} type="button" aria-label={`Colour ${c}`} aria-pressed={form.color === c} onClick={() => setForm({ ...form, color: c })}
                className={clsx('h-7 w-7 rounded-full ring-offset-2', form.color === c && 'ring-2 ring-ink')} style={{ background: c }} />
            ))}
          </div>
        </fieldset>
        <div className="flex justify-end gap-2 pt-2">
          <button type="button" className="btn-secondary" onClick={onClose}>Cancel</button>
          <button className="btn-primary" disabled={save.isPending}>{category ? 'Save changes' : 'Create category'}</button>
        </div>
      </form>
    </Modal>
  );
}

function Categories() {
  const { data = [] } = useCategories();
  const del = useDeleteCategory();
  const [form, setForm] = useState<{ open: boolean; category: Category | null }>({ open: false, category: null });
  const [toDelete, setToDelete] = useState<Category | null>(null);
  return (
    <>
      <div className="grid gap-6 lg:grid-cols-2">
        {(['expense', 'income'] as const).map((type) => (
          <div key={type}>
            <h3 className="mb-2 font-sans text-sm font-semibold text-muted">{type === 'expense' ? 'Expense categories' : 'Income categories'}</h3>
            <ul className="divide-y divide-line rounded-lg border border-line">
              {data.filter((c) => c.type === type).map((c) => (
                <li key={c.id} className="flex items-center gap-3 px-3 py-2">
                  <CategoryIcon icon={c.icon} color={c.color} size="sm" />
                  <span className="flex-1 text-sm">{c.name}</span>
                  <span className="text-xs text-muted">{c.transactionCount}</span>
                  <button className="btn-ghost p-1.5" onClick={() => setForm({ open: true, category: c })} aria-label={`Edit ${c.name}`}><Pencil size={14} /></button>
                  <button className="btn-ghost p-1.5 hover:text-coral" onClick={() => setToDelete(c)} aria-label={`Delete ${c.name}`}><Trash2 size={14} /></button>
                </li>
              ))}
            </ul>
          </div>
        ))}
      </div>
      <button className="btn-secondary mt-4" onClick={() => setForm({ open: true, category: null })}><Plus size={16} /> New category</button>
      <CategoryForm open={form.open} category={form.category} onClose={() => setForm({ open: false, category: null })} />
      <ConfirmDialog
        open={!!toDelete}
        title="Delete category?"
        message={toDelete?.transactionCount ? `"${toDelete.name}" is used by ${toDelete.transactionCount} transactions. They'll be kept and marked Uncategorized. Budgets for this category will be removed.` : `"${toDelete?.name}" will be removed.`}
        confirmLabel="Delete category"
        busy={del.isPending}
        onConfirm={async () => {
          if (toDelete) await del.mutateAsync(toDelete.id).then(() => toast.success('Category deleted')).catch(() => toast.error('Could not delete'));
          setToDelete(null);
        }}
        onClose={() => setToDelete(null)}
      />
    </>
  );
}

function DeleteAccount() {
  const { logout } = useAuth();
  const [open, setOpen] = useState(false);
  const [password, setPassword] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  async function confirm(e: FormEvent) {
    e.preventDefault();
    setBusy(true);
    try {
      await api.del('/auth/me', { password });
      toast.success('Your account has been deleted');
      await logout();
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Could not delete the account');
    } finally {
      setBusy(false);
    }
  }
  return (
    <>
      <button className="btn-danger" onClick={() => { setOpen(true); setPassword(''); setError(''); }}>Delete my account</button>
      <Modal open={open} onClose={() => setOpen(false)} title="Delete your account?">
        <form onSubmit={confirm} className="space-y-4">
          <p className="text-sm text-muted">All transactions, budgets, goals and alerts will be erased. This can't be undone.</p>
          <Field label="Enter your password to confirm" error={error} htmlFor="d-pass"><input id="d-pass" type="password" className="input" value={password} onChange={(e) => setPassword(e.target.value)} /></Field>
          <div className="flex justify-end gap-2"><button type="button" className="btn-secondary" onClick={() => setOpen(false)}>Cancel</button><button className="btn-danger" disabled={busy || !password}>Delete account permanently</button></div>
        </form>
      </Modal>
    </>
  );
}

export default function Settings() {
  return (
    <div className="space-y-6">
      <PageHeader title="Settings" description="Your profile, security and categories." />
      <Section title="Profile" description="How your name and currency appear in the app."><ProfileForm /></Section>
      <Section title="Password" description="Changing it signs you out on every other device."><PasswordForm /></Section>
      <Section title="Categories" description="Organise transactions your way. The number shows how many transactions use each one."><Categories /></Section>
      <Section title="Delete account" description="Permanently remove your account and all of its data."><DeleteAccount /></Section>
    </div>
  );
}
