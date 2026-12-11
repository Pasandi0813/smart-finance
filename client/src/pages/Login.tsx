import { useState, type FormEvent } from 'react';
import { Link, useLocation, useNavigate } from 'react-router';
import { Loader2 } from 'lucide-react';
import { AuthLayout } from '../components/AuthLayout';
import { Field } from '../components/ui';
import { useAuth } from '../hooks/useAuth';
import { ApiError } from '../lib/api';

export default function Login() {
  const { login } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  async function submit(e: FormEvent, creds?: { email: string; password: string }) {
    e.preventDefault();
    const c = creds ?? { email, password };
    if (!c.email || !c.password) return setError('Enter your email and password.');
    setBusy(true);
    setError('');
    try {
      await login(c.email, c.password);
      navigate((location.state as { from?: string })?.from ?? '/dashboard', { replace: true });
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Could not reach the server. Try again.');
    } finally {
      setBusy(false);
    }
  }

  return (
    <AuthLayout
      title="Log in"
      subtitle="Welcome back. Pick up where you left off."
      footer={<>New here? <Link to="/register" className="font-medium text-forest-700 hover:underline">Create an account</Link></>}
    >
      <form onSubmit={submit} className="space-y-4" noValidate>
        {error && <p className="rounded-lg bg-coral-soft px-3 py-2 text-sm text-coral" role="alert">{error}</p>}
        <Field label="Email" htmlFor="email">
          <input id="email" type="email" autoComplete="email" className="input" value={email} onChange={(e) => setEmail(e.target.value)} />
        </Field>
        <Field label="Password" htmlFor="password">
          <input id="password" type="password" autoComplete="current-password" className="input" value={password} onChange={(e) => setPassword(e.target.value)} />
        </Field>
        <button className="btn-primary w-full py-2.5" disabled={busy}>
          {busy && <Loader2 size={16} className="animate-spin" />} Log in
        </button>
        <button
          type="button"
          className="btn-secondary w-full py-2.5"
          disabled={busy}
          onClick={(e) => submit(e, { email: 'demo@smartfinance.app', password: 'Demo1234' })}
        >
          Try the demo account
        </button>
      </form>
    </AuthLayout>
  );
}
