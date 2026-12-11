import { useState } from 'react';
import clsx from 'clsx';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { RefreshCw, Sparkles } from 'lucide-react';
import { useCategoryBreakdown, useInsights, useTrend } from '../hooks/queries';
import { useCurrency } from '../hooks/useAuth';
import { CategoryIcon, MonthPicker, PageHeader, SeverityIcon, Skeleton } from '../components/ui';
import { CategoryDonut, DailyBars, NetLineChart, TrendChart } from '../components/charts';
import { api, qs } from '../lib/api';
import { currentMonth, formatMoney, monthLabel, timeAgo } from '../lib/format';
import type { InsightsResponse } from '../lib/types';

function Segmented<T extends string>({ value, options, onChange, label }: { value: T; options: { value: T; label: string }[]; onChange: (v: T) => void; label: string }) {
  return (
    <div className="inline-flex rounded-lg bg-forest-50 p-0.5" role="group" aria-label={label}>
      {options.map((o) => (
        <button key={o.value} onClick={() => onChange(o.value)} aria-pressed={value === o.value}
          className={clsx('rounded-md px-3 py-1 text-sm', value === o.value ? 'bg-white font-medium shadow-sm' : 'text-muted hover:text-ink')}>
          {o.label}
        </button>
      ))}
    </div>
  );
}

export default function Analytics() {
  const currency = useCurrency();
  const qc = useQueryClient();
  const [month, setMonth] = useState(currentMonth());
  const [range, setRange] = useState<'6' | '12'>('6');
  const [catType, setCatType] = useState<'expense' | 'income'>('expense');
  const [refreshing, setRefreshing] = useState(false);

  const insights = useInsights(month);
  const trend = useTrend(month, Number(range));
  const cats = useCategoryBreakdown(month, catType);
  const daily = useQuery({ queryKey: ['analytics', 'daily', month], queryFn: () => api.get<{ daily: { day: number; total: number }[] }>(`/analytics/daily${qs({ month })}`).then((r) => r.daily) });

  async function refreshInsights() {
    setRefreshing(true);
    try {
      const fresh = await api.get<InsightsResponse>(`/analytics/insights${qs({ month, refresh: 'true' })}`);
      qc.setQueryData(['insights', month], fresh);
    } finally {
      setRefreshing(false);
    }
  }

  const trendData = trend.data ?? [];
  const avgExpense = trendData.length ? trendData.reduce((s, t) => s + t.expense, 0) / trendData.length : 0;
  const avgIncome = trendData.length ? trendData.reduce((s, t) => s + t.income, 0) / trendData.length : 0;

  return (
    <div className="space-y-6">
      <PageHeader title="Analytics & insights" description="Patterns in your spending, explained in plain language." actions={<MonthPicker month={month} onChange={setMonth} />} />

      <section className="panel overflow-hidden">
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-line bg-saffron-soft/60 px-5 py-4">
          <h2 className="flex items-center gap-2 text-lg font-semibold">
            <Sparkles size={18} className="text-amber" /> Spending insights for {monthLabel(month)}
          </h2>
          <div className="flex items-center gap-3">
            {insights.data && (
              <span className="text-xs text-muted">
                {insights.data.source === 'ai' ? 'Written by AI' : 'Smart rules engine'} · {timeAgo(insights.data.generatedAt)}
              </span>
            )}
            <button className="btn-secondary px-3 py-1.5" onClick={refreshInsights} disabled={refreshing}>
              <RefreshCw size={14} className={clsx(refreshing && 'animate-spin')} /> Refresh
            </button>
          </div>
        </div>
        <div className="p-5">
          {insights.isLoading ? (
            <div className="space-y-3"><Skeleton className="h-5 w-2/3" />{Array.from({ length: 3 }, (_, i) => <Skeleton key={i} className="h-14" />)}</div>
          ) : insights.isError ? (
            <p className="text-sm text-muted">Insights are unavailable right now.</p>
          ) : (
            <>
              <p className="max-w-3xl text-[15px]">{insights.data?.summary}</p>
              <ul className="mt-5 grid gap-x-8 gap-y-5 md:grid-cols-2">
                {insights.data?.insights.map((i) => (
                  <li key={i.title} className="flex gap-3">
                    <SeverityIcon severity={i.severity} />
                    <div>
                      <p className="font-medium">{i.title}</p>
                      <p className="text-sm text-muted">{i.message}</p>
                    </div>
                  </li>
                ))}
              </ul>
              <p className="mt-6 text-xs text-muted">Insights use totals only — your transaction descriptions are never shared. This is guidance, not financial advice.</p>
            </>
          )}
        </div>
      </section>

      <section className="panel p-5">
        <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="text-lg font-semibold">Income vs expenses</h2>
            <p className="num text-sm text-muted">Monthly average: income {formatMoney(avgIncome, currency)}, expenses {formatMoney(avgExpense, currency)}</p>
          </div>
          <Segmented label="Range" value={range} onChange={setRange} options={[{ value: '6', label: '6 months' }, { value: '12', label: '12 months' }]} />
        </div>
        {trend.isLoading ? <Skeleton className="h-64" /> : <TrendChart data={trendData} currency={currency} height={280} />}
      </section>

      <div className="grid gap-6 lg:grid-cols-2">
        <section className="panel p-5">
          <div className="mb-4 flex items-center justify-between gap-3">
            <h2 className="text-lg font-semibold">By category</h2>
            <Segmented label="Type" value={catType} onChange={setCatType} options={[{ value: 'expense', label: 'Expenses' }, { value: 'income', label: 'Income' }]} />
          </div>
          {cats.isLoading ? <Skeleton className="h-56" /> : !cats.data?.length ? (
            <p className="py-12 text-center text-sm text-muted">No {catType === 'expense' ? 'expenses' : 'income'} in {monthLabel(month)}.</p>
          ) : (
            <div className="flex flex-col items-center gap-6 sm:flex-row sm:items-start">
              <CategoryDonut data={cats.data} currency={currency} size={170} />
              <table className="w-full flex-1 text-sm">
                <tbody className="divide-y divide-line">
                  {cats.data.map((c) => (
                    <tr key={c.name}>
                      <td className="py-2"><span className="flex items-center gap-2"><CategoryIcon icon={c.icon} color={c.color} size="sm" />{c.name}</span></td>
                      <td className="hidden py-2 pl-3 text-right text-muted sm:table-cell">{c.count}×</td>
                      <td className="py-2 pl-3 text-right text-muted">{c.percent}%</td>
                      <td className="num py-2 pl-3 text-right font-medium whitespace-nowrap">{formatMoney(c.total, currency)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </section>

        <section className="panel p-5">
          <h2 className="mb-4 text-lg font-semibold">Net savings trend</h2>
          {trend.isLoading ? <Skeleton className="h-56" /> : <NetLineChart data={trendData} currency={currency} />}
        </section>
      </div>

      <section className="panel p-5">
        <h2 className="mb-4 text-lg font-semibold">Daily spending in {monthLabel(month)}</h2>
        {daily.isLoading ? <Skeleton className="h-52" /> : <DailyBars data={daily.data ?? []} currency={currency} />}
      </section>
    </div>
  );
}
