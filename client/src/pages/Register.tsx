import { useState, type ChangeEvent, type FormEvent } from 'react';
import { Link, useNavigate } from 'react-router';
import { Check, Loader2 } from 'lucide-react';
import clsx from 'clsx';
import { AuthLayout } from '../components/AuthLayout';
import { Field } from '../components/ui';
import { useAuth } from '../hooks/useAuth';
import { ApiError } from '../lib/api';
import { CURRENCIES } from '../lib/format';

export default function Register() {
  const { register } = useAuth();
  const navigate = useNavigate();
  const [form, setForm] = useState({ name: '', email: '', password: '', currency: 'LKR' });
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [busy, setBusy] = useState(false);
  const set = (k: keyof typeof form) => (e: ChangeEvent<HTMLInputElement | HTMLSelectElement>) => setForm({ ...form, [k]: e.target.value });

  const rules = [
    { ok: form.password.length >= 8, label: 'At least 8 characters' },
    { ok: /[A-Za-z]/.test(form.password), label: 'A letter' },
    { ok: /\d/.test(form.password), label: 'A number' },
  ];

  async function submit(e: FormEvent) {
    e.preventDefault();
    const local: Record<string, string> = {};
    if (form.name.trim().length < 2) local.name = 'Enter your name';
    if (!/^\S+@\S+\.\S+$/.test(form.email)) local.email = 'Enter a valid email';
    if (!rules.every((r) => r.ok)) local.password = 'Password does not meet the requirements';
    setErrors(local);
    if (Object.keys(local).length) return;
    setBusy(true);
    try {
      await register(form);
      navigate('/dashboard', { replace: true });
    } catch (err) {
      if (err instanceof ApiError) setErrors(Object.keys(err.fields).length ? err.fields : { _: err.message });
      else setErrors({ _: 'Could not reach the server. Try again.' });
    } finally {
      setBusy(false);
    }
  }

  return (
    <AuthLayout
      title="Create your account"
      subtitle="Free, private, and ready in under a minute."
      footer={<>Already have an account? <Link to="/login" className="font-medium text-forest-700 hover:underline">Log in</Link></>}
    >
      <form onSubmit={submit} className="space-y-4" noValidate>
        {errors._ && <p className="rounded-lg bg-coral-soft px-3 py-2 text-sm text-coral" role="alert">{errors._}</p>}
        <Field label="Full name" error={errors.name} htmlFor="name">
          <input id="name" className="input" autoComplete="name" value={form.name} onChange={set('name')} />
        </Field>
        <Field label="Email" error={errors.email} htmlFor="email">
          <input id="email" type="email" className="input" autoComplete="email" value={form.email} onChange={set('email')} />
        </Field>
        <Field label="Password" error={errors.password} htmlFor="password">
          <input id="password" type="password" className="input" autoComplete="new-password" value={form.password} onChange={set('password')} />
        </Field>
        <ul className="flex flex-wrap gap-x-4 gap-y-1 text-xs" aria-label="Password requirements">
          {rules.map((r) => (
            <li key={r.label} className={clsx('flex items-center gap-1', r.ok ? 'text-leaf' : 'text-muted')}>
              <Check size={12} className={r.ok ? 'opacity-100' : 'opacity-30'} /> {r.label}
            </li>
          ))}
        </ul>
        <Field label="Currency" htmlFor="currency" hint="You can change this later in Settings.">
          <select id="currency" className="input" value={form.currency} onChange={set('currency')}>
            {CURRENCIES.map((c) => <option key={c}>{c}</option>)}
          </select>
        </Field>
        <button className="btn-primary w-full py-2.5" disabled={busy}>
          {busy && <Loader2 size={16} className="animate-spin" />} Create account
        </button>
      </form>
    </AuthLayout>
  );
}
