import { useState } from 'react';
import { Link } from 'react-router';
import clsx from 'clsx';
import { ArrowDownRight, ArrowUpRight, PiggyBank, Receipt, Sparkles, Wallet } from 'lucide-react';
import { useDashboard, useInsights } from '../hooks/queries';
import { useAuth } from '../hooks/useAuth';
import { useTransactionDialog } from '../components/Layout';
import { CategoryIcon, EmptyState, ErrorState, MonthPicker, Progress, SeverityIcon, Skeleton } from '../components/ui';
import { CategoryDonut, PaceChart, TrendChart } from '../components/charts';
import { currentMonth, formatDate, formatMoney, monthLabel } from '../lib/format';

function Change({ value, invert }: { value: number | null; invert?: boolean }) {
  if (value === null) return <span className="text-xs text-muted">no data last month</span>;
  const up = value > 0;
  const good = invert ? !up : up;
  return (
    <span className={clsx('inline-flex items-center gap-0.5 text-xs font-medium', good ? 'text-leaf' : 'text-coral')}>
      {up ? <ArrowUpRight size={13} /> : <ArrowDownRight size={13} />}
      {Math.abs(value)}% vs last month
    </span>
  );
}

function SectionTitle({ title, to, link }: { title: string; to?: string; link?: string }) {
  return (
    <div className="mb-4 flex items-baseline justify-between">
      <h2 className="text-lg font-semibold">{title}</h2>
      {to && <Link to={to} className="text-sm font-medium text-forest-700 hover:underline">{link}</Link>}
    </div>
  );
}

export default function Dashboard() {
  const { user } = useAuth();
  const currency = user?.currency ?? 'LKR';
  const [month, setMonth] = useState(currentMonth());
  const { data, isLoading, isError, refetch } = useDashboard(month);
  const insights = useInsights(month);
  const openTx = useTransactionDialog();
  const isCurrent = month === currentMonth();

  const greeting = (() => {
    const h = new Date().getHours();
    return h < 12 ? 'Good morning' : h < 18 ? 'Good afternoon' : 'Good evening';
  })();

  if (isError) return <ErrorState message="We couldn't load your dashboard." onRetry={() => refetch()} />;

  const overall = data?.budgets.find((b) => b.categoryId === null) ?? null;
  const categoryBudgets = data?.budgets.filter((b) => b.categoryId !== null) ?? [];
  const isEmpty = data && data.summary.transactionCount === 0 && data.recentTransactions.length === 0;

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <h1 className="text-[28px] font-semibold">{greeting}, {user?.name.split(' ')[0]}</h1>
          <p className="mt-1 text-muted">Here's how {isCurrent ? 'this month is going' : `${monthLabel(month)} went`}.</p>
        </div>
        <MonthPicker month={month} onChange={setMonth} />
      </div>

      {isLoading || !data ? (
        <div className="space-y-6">
          <Skeleton className="h-72" />
          <div className="grid gap-6 lg:grid-cols-2"><Skeleton className="h-64" /><Skeleton className="h-64" /></div>
        </div>
      ) : isEmpty ? (
        <div className="panel">
          <EmptyState
            icon={Receipt}
            title="Add your first transaction"
            message="Record your salary or a recent expense. Your dashboard, charts and insights fill in as you go."
            action={<div className="flex gap-2"><button className="btn-secondary" onClick={() => openTx({ type: 'income' })}>Add income</button><button className="btn-primary" onClick={() => openTx({ type: 'expense' })}>Add expense</button></div>}
          />
        </div>
      ) : (
        <>
          {/* Signature band: money left + spending pace */}
          <section className="overflow-hidden rounded-2xl bg-forest-900 text-white">
            <div className="grid gap-6 p-6 sm:p-8 lg:grid-cols-[minmax(0,320px)_1fr] lg:gap-10">
              <div className="flex flex-col justify-between gap-6">
                {overall ? (
                  <div>
                    <p className="text-sm text-forest-100/70">{overall.remaining >= 0 ? 'Left to spend' : 'Over budget by'} in {monthLabel(month, 'long').split(' ')[0]}</p>
                    <p className={clsx('num mt-1 font-display text-[44px] leading-none font-semibold', overall.remaining >= 0 ? 'text-saffron' : 'text-[#ff8f8b]')}>
                      {formatMoney(Math.abs(overall.remaining), currency)}
                    </p>
                    <p className="num mt-2 text-sm text-forest-100/70">
                      {formatMoney(overall.spent, currency)} spent of {formatMoney(overall.amount, currency)}
                    </p>
                  </div>
                ) : (
                  <div>
                    <p className="text-sm text-forest-100/70">Net this month</p>
                    <p className={clsx('num mt-1 font-display text-[44px] leading-none font-semibold', data.summary.net >= 0 ? 'text-saffron' : 'text-[#ff8f8b]')}>
                      {formatMoney(data.summary.net, currency, { sign: true })}
                    </p>
                    <Link to="/budgets" className="mt-3 inline-block text-sm text-forest-100 underline underline-offset-4 hover:text-white">
                      Set a monthly budget to see what's left
                    </Link>
                  </div>
                )}
                {isCurrent && data.forecast.daysElapsed < data.forecast.daysInMonth && (
                  <p className="text-sm text-forest-100/80">
                    At this pace you'll spend about <span className="num font-semibold text-white">{formatMoney(Math.round(data.forecast.projected), currency)}</span> by month end
                    {overall && (data.forecast.projected > overall.amount ? ' — above your budget.' : ' — within budget.')}
                  </p>
                )}
              </div>
              <div className="min-w-0">
                <PaceChart daily={data.daily} budget={overall?.amount ?? null} projected={data.forecast.projected} daysElapsed={data.forecast.daysElapsed} currency={currency} />
              </div>
            </div>
            <dl className="grid grid-cols-2 border-t border-white/10 sm:grid-cols-4">
              {[
                { label: 'Income', value: formatMoney(data.summary.income, currency), sub: <Change value={data.summary.change.income} /> },
                { label: 'Expenses', value: formatMoney(data.summary.expense, currency), sub: <Change value={data.summary.change.expense} invert /> },
                { label: 'Net savings', value: formatMoney(data.summary.net, currency, { sign: true }), sub: <span className="text-xs text-forest-100/60">income minus expenses</span> },
                { label: 'Savings rate', value: data.summary.savingsRate === null ? '—' : `${data.summary.savingsRate}%`, sub: <span className="text-xs text-forest-100/60">target 20% or more</span> },
              ].map((s, i) => (
                <div key={s.label} className={clsx('px-6 py-4 sm:px-8', i % 2 && 'border-l border-white/10', i >= 2 && 'border-t border-white/10 sm:border-t-0', i === 2 && 'sm:border-l')}>
                  <dt className="text-xs text-forest-100/60">{s.label}</dt>
                  <dd className="num mt-0.5 font-display text-xl font-semibold text-white">{s.value}</dd>
                  <dd className="mt-0.5 [&_.text-leaf]:text-[#7fd6a3] [&_.text-coral]:text-[#ff9c98]">{s.sub}</dd>
                </div>
              ))}
            </dl>
          </section>

          {/* Insights teaser */}
          {insights.data && insights.data.insights.length > 0 && (
            <section className="panel p-5">
              <div className="mb-3 flex items-center justify-between">
                <h2 className="flex items-center gap-2 text-lg font-semibold"><Sparkles size={18} className="text-saffron" /> What stands out</h2>
                <Link to="/analytics" className="text-sm font-medium text-forest-700 hover:underline">All insights</Link>
              </div>
              <ul className="grid gap-4 md:grid-cols-3">
                {insights.data.insights.slice(0, 3).map((i) => (
                  <li key={i.title} className="flex gap-3">
                    <SeverityIcon severity={i.severity} />
                    <div>
                      <p className="text-sm font-medium">{i.title}</p>
                      <p className="text-sm text-muted">{i.message}</p>
                    </div>
                  </li>
                ))}
              </ul>
            </section>
          )}

          <div className="grid gap-6 lg:grid-cols-5">
            <section className="panel p-5 lg:col-span-3">
              <SectionTitle title="Where your money went" to="/analytics" link="Analytics" />
              {data.categories.length ? (
                <div className="flex flex-col items-center gap-6 sm:flex-row sm:items-start">
                  <CategoryDonut data={data.categories} currency={currency} size={180} />
                  <ul className="w-full flex-1 space-y-2.5">
                    {data.categories.slice(0, 6).map((c) => (
                      <li key={c.name} className="flex items-center gap-3">
                        <CategoryIcon icon={c.icon} color={c.color} size="sm" />
                        <span className="flex-1 truncate text-sm">{c.name}</span>
                        <span className="text-xs text-muted">{c.percent}%</span>
                        <span className="num w-28 text-right text-sm font-medium">{formatMoney(c.total, currency)}</span>
                      </li>
                    ))}
                  </ul>
                </div>
              ) : (
                <p className="py-10 text-center text-sm text-muted">No expenses in {monthLabel(month)}.</p>
              )}
            </section>

            <section className="panel p-5 lg:col-span-2">
              <SectionTitle title="Category budgets" to="/budgets" link="Manage" />
              {categoryBudgets.length ? (
                <ul className="space-y-4">
                  {categoryBudgets.slice(0, 5).map((b) => (
                    <li key={b.id}>
                      <div className="mb-1.5 flex items-center justify-between text-sm">
                        <span className="font-medium">{b.categoryName}</span>
                        <span className={clsx('num', b.status === 'exceeded' ? 'text-coral' : 'text-muted')}>
                          {formatMoney(b.spent, currency, { compact: true })} / {formatMoney(b.amount, currency, { compact: true })}
                        </span>
                      </div>
                      <Progress percent={b.percent} status={b.status} color={b.categoryColor ?? undefined} />
                    </li>
                  ))}
                </ul>
              ) : (
                <EmptyState icon={Wallet} title="No category budgets" message="Set limits for categories like Food or Transport to get early warnings." action={<Link to="/budgets" className="btn-secondary">Create a budget</Link>} />
              )}
            </section>
          </div>

          <div className="grid gap-6 lg:grid-cols-5">
            <section className="panel p-5 lg:col-span-3">
              <SectionTitle title="Last 6 months" />
              <TrendChart data={data.trend} currency={currency} height={240} />
            </section>
            <section className="panel p-5 lg:col-span-2">
              <SectionTitle title="Savings goals" to="/goals" link="View all" />
              {data.goals.length ? (
                <ul className="space-y-4">
                  {data.goals.map((g) => {
                    const pct = Math.min(100, (g.currentAmount / g.targetAmount) * 100);
                    return (
                      <li key={g.id}>
                        <div className="mb-1.5 flex items-center justify-between text-sm">
                          <span className="font-medium">{g.name}</span>
                          <span className="num text-muted">{Math.round(pct)}%</span>
                        </div>
                        <Progress percent={pct} color={g.color} />
                      </li>
                    );
                  })}
                </ul>
              ) : (
                <EmptyState icon={PiggyBank} title="No goals yet" message="Saving for a laptop or an emergency fund? Track it here." action={<Link to="/goals" className="btn-secondary">Create a goal</Link>} />
              )}
            </section>
          </div>

          <section className="panel">
            <div className="flex items-baseline justify-between px-5 pt-5">
              <h2 className="text-lg font-semibold">Recent transactions</h2>
              <Link to="/transactions" className="text-sm font-medium text-forest-700 hover:underline">See all</Link>
            </div>
            <ul className="mt-3 divide-y divide-line">
              {data.recentTransactions.map((t) => (
                <li key={t.id}>
                  <button className="flex w-full items-center gap-3 px-5 py-3 text-left hover:bg-forest-50/60" onClick={() => openTx({ transaction: t })}>
                    <CategoryIcon icon={t.categoryIcon} color={t.categoryColor} />
                    <div className="min-w-0 flex-1">
                      <p className="truncate text-sm font-medium">{t.description || t.categoryName || 'Untitled'}</p>
                      <p className="text-xs text-muted">{t.categoryName ?? 'Uncategorized'} · {formatDate(t.date, { day: 'numeric', month: 'short' })}</p>
                    </div>
                    <span className={clsx('num text-sm font-semibold', t.type === 'income' ? 'text-leaf' : 'text-ink')}>
                      {t.type === 'income' ? '+' : '−'}{formatMoney(t.amount, currency)}
                    </span>
                  </button>
                </li>
              ))}
            </ul>
          </section>
        </>
      )}
    </div>
  );
}
