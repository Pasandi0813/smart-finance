import type { ReactNode } from 'react';
import { Link } from 'react-router';
import { Logo } from './Layout';

/** A miniature, static preview of the dashboard's spending-pace band. */
function PacePreview() {
  const pts = [0, 34, 38, 41, 47, 52, 55, 61, 63, 66, 70, 74];
  const path = pts.map((v, i) => `${i === 0 ? 'M' : 'L'} ${(i / (pts.length - 1)) * 300} ${120 - v * 1.3}`).join(' ');
  return (
    <div className="rounded-2xl bg-forest-800/70 p-6 ring-1 ring-white/10">
      <p className="text-sm text-forest-100/70">Left to spend in December</p>
      <p className="num mt-1 font-display text-4xl font-semibold text-saffron">LKR 23,130</p>
      <svg viewBox="0 0 300 125" className="mt-5 w-full" aria-hidden>
        <line x1="0" x2="300" y1={120 - 100 * 1.3 + 30} y2={120 - 100 * 1.3 + 30} stroke="#f2a93b" strokeDasharray="4 5" strokeOpacity=".7" />
        <path d={`${path} L 300 120 L 0 120 Z`} fill="#dfeae4" fillOpacity=".08" />
        <path d={path} fill="none" stroke="#dfeae4" strokeWidth="2.5" strokeLinejoin="round" />
      </svg>
      <div className="mt-3 flex justify-between text-xs text-forest-100/60">
        <span>1 Dec</span>
        <span>Budget LKR 150,000</span>
        <span>31 Dec</span>
      </div>
    </div>
  );
}

export function AuthLayout({ title, subtitle, children, footer }: { title: string; subtitle: string; children: ReactNode; footer: ReactNode }) {
  return (
    <div className="grid min-h-screen lg:grid-cols-[1fr_1.05fr]">
      <section className="hidden flex-col justify-between bg-forest-900 p-12 text-white lg:flex">
        <Link to="/" aria-label="Smart Finance home"><Logo light /></Link>
        <div className="max-w-md">
          <h2 className="font-display text-[42px] leading-[1.05] font-semibold text-white">Know where every rupee goes — before the month ends.</h2>
          <p className="mt-4 text-forest-100/75">Track spending, set budgets that warn you early, and get plain-language advice on your own numbers.</p>
          <div className="mt-10"><PacePreview /></div>
        </div>
        <p className="text-sm text-forest-100/50">Your data is private to your account and never sold.</p>
      </section>

      <section className="flex items-center justify-center px-6 py-12">
        <div className="w-full max-w-sm">
          <Link to="/" className="mb-10 inline-block lg:hidden"><Logo /></Link>
          <h1 className="text-3xl font-semibold">{title}</h1>
          <p className="mt-2 text-muted">{subtitle}</p>
          <div className="mt-8">{children}</div>
          <p className="mt-8 text-center text-sm text-muted">{footer}</p>
        </div>
      </section>
    </div>
  );
}
