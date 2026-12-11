import { Link } from 'react-router';
import { BellRing, FileText, PiggyBank, Sparkles, Tags, Wallet } from 'lucide-react';
import { Logo } from '../components/Layout';

const FEATURES = [
  { icon: Tags, title: 'Track every rupee', text: 'Log income and expenses in seconds and sort them into categories you control.' },
  { icon: Wallet, title: 'Budgets that warn you early', text: 'Set monthly limits. Get an alert at 80% — not after the money is gone.' },
  { icon: Sparkles, title: 'Insights in plain language', text: 'See which categories grew, whether you will stay within budget, and what to change.' },
  { icon: PiggyBank, title: 'Savings goals with a plan', text: 'Set a target and a date; we show exactly how much to put aside each month.' },
  { icon: BellRing, title: 'Smart alerts', text: 'Unusually large purchases, budgets running out and goals reached — all in one place.' },
  { icon: FileText, title: 'Monthly PDF reports', text: 'A clean one-page summary of any month to keep, print or share.' },
];

export default function Landing() {
  return (
    <div className="min-h-screen">
      <header className="mx-auto flex max-w-6xl items-center justify-between px-6 py-5">
        <Logo />
        <nav className="flex items-center gap-2">
          <Link to="/login" className="btn-ghost">Log in</Link>
          <Link to="/register" className="btn-primary">Create account</Link>
        </nav>
      </header>

      <main>
        <section className="mx-auto grid max-w-6xl items-center gap-12 px-6 pt-10 pb-20 lg:grid-cols-[1.1fr_1fr] lg:pt-16">
          <div>
            <h1 className="text-[44px] leading-[1.02] font-semibold sm:text-[64px]">Your money, <br className="hidden sm:block" />month by month.</h1>
            <p className="mt-6 max-w-lg text-lg text-muted">
              Smart Finance shows what you've spent, what's left, and where the month is heading — so you can change course while it still matters.
            </p>
            <div className="mt-8 flex flex-wrap gap-3">
              <Link to="/register" className="btn-primary px-6 py-3 text-base">Start for free</Link>
              <Link to="/login" className="btn-secondary px-6 py-3 text-base">Explore the demo</Link>
            </div>
          </div>

          {/* Product moment: a realistic month-at-a-glance */}
          <div className="rounded-3xl bg-forest-900 p-7 text-white shadow-2xl shadow-forest-900/20">
            <div className="flex items-start justify-between">
              <div>
                <p className="text-sm text-forest-100/70">Left to spend in December</p>
                <p className="num mt-1 font-display text-5xl font-semibold text-saffron">LKR 23,130</p>
              </div>
              <span className="rounded-full bg-white/10 px-3 py-1 text-xs">Day 11 of 31</span>
            </div>
            <ul className="mt-8 space-y-4">
              {[
                { name: 'Food & Dining', spent: 18700, limit: 40000, color: '#f97316' },
                { name: 'Transport', spent: 9100, limit: 12000, color: '#3b82f6' },
                { name: 'Shopping', spent: 28500, limit: 20000, color: '#ff8f8b' },
              ].map((b) => (
                <li key={b.name}>
                  <div className="num mb-1.5 flex justify-between text-sm">
                    <span>{b.name}</span>
                    <span className="text-forest-100/70">{b.spent.toLocaleString()} / {b.limit.toLocaleString()}</span>
                  </div>
                  <div className="h-2 rounded-full bg-white/10">
                    <div className="h-2 rounded-full" style={{ width: `${Math.min(100, (b.spent / b.limit) * 100)}%`, background: b.color }} />
                  </div>
                </li>
              ))}
            </ul>
            <div className="mt-8 flex gap-3 rounded-xl bg-white/[0.07] p-4">
              <Sparkles size={18} className="mt-0.5 shrink-0 text-saffron" />
              <p className="text-sm text-forest-100/90">Shopping is 240% higher than last month. Keep daily spending under LKR 1,157 to finish within budget.</p>
            </div>
          </div>
        </section>

        <section className="border-t border-line bg-white">
          <div className="mx-auto max-w-6xl px-6 py-20">
            <h2 className="max-w-xl text-3xl font-semibold">Everything you need to stay in control, nothing you don't.</h2>
            <ul className="mt-12 grid gap-x-10 gap-y-10 sm:grid-cols-2 lg:grid-cols-3">
              {FEATURES.map((f) => (
                <li key={f.title}>
                  <f.icon className="text-forest-700" size={22} />
                  <h3 className="mt-3 font-sans text-base font-semibold">{f.title}</h3>
                  <p className="mt-1 text-muted">{f.text}</p>
                </li>
              ))}
            </ul>
          </div>
        </section>
      </main>

      <footer className="mx-auto flex max-w-6xl flex-wrap justify-between gap-2 px-6 py-8 text-sm text-muted">
        <span>© {new Date().getFullYear()} Smart Finance</span>
        <span>Built with React, Node.js and PostgreSQL</span>
      </footer>
    </div>
  );
}
