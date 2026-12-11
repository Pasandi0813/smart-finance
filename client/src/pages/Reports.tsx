import { useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { toast } from 'sonner';
import clsx from 'clsx';
import { Download, Loader2, Printer } from 'lucide-react';
import { useCurrency } from '../hooks/useAuth';
import { ErrorState, MonthPicker, PageHeader, SeverityIcon, Skeleton } from '../components/ui';
import { api, download, qs } from '../lib/api';
import { currentMonth, formatDate, formatMoney, monthLabel } from '../lib/format';
import type { Budget, CategorySlice, Insight, Summary } from '../lib/types';

interface Report {
  month: string;
  title: string;
  summary: Summary;
  expenseCategories: CategorySlice[];
  incomeCategories: CategorySlice[];
  budgets: Budget[];
  topExpenses: { id: number; amount: number; description: string; date: string; categoryName: string }[];
  stats: { averageDailySpend: number; biggestSpendingDay: { date: string; total: number } | null; noSpendDays: number };
  goals: { name: string; targetAmount: number; currentAmount: number }[];
  insights: { source: string; summary: string; items: Insight[] };
}

function Row({ label, value, strong, className }: { label: string; value: string; strong?: boolean; className?: string }) {
  return (
    <div className={clsx('flex justify-between py-2', strong && 'font-semibold')}>
      <span className={strong ? '' : 'text-muted'}>{label}</span>
      <span className={clsx('num', className)}>{value}</span>
    </div>
  );
}

export default function Reports() {
  const currency = useCurrency();
  const [month, setMonth] = useState(currentMonth());
  const [downloading, setDownloading] = useState(false);
  const { data, isLoading, isError, refetch } = useQuery({
    queryKey: ['report', month],
    queryFn: () => api.get<{ report: Report }>(`/reports/monthly${qs({ month })}`).then((r) => r.report),
  });

  async function downloadPdf() {
    setDownloading(true);
    try {
      await download(`/reports/monthly/pdf${qs({ month })}`, `smart-finance-report-${month}.pdf`);
      toast.success('Report downloaded');
    } catch {
      toast.error('Could not generate the PDF');
    } finally {
      setDownloading(false);
    }
  }

  return (
    <div>
      <PageHeader
        title="Monthly reports"
        description="A one-page summary of any month, ready to download or print."
        actions={
          <>
            <MonthPicker month={month} onChange={setMonth} />
            <button className="btn-secondary" onClick={() => window.print()}><Printer size={16} /> Print</button>
            <button className="btn-primary" onClick={downloadPdf} disabled={downloading}>
              {downloading ? <Loader2 size={16} className="animate-spin" /> : <Download size={16} />} Download PDF
            </button>
          </>
        }
      />

      {isError ? (
        <ErrorState message="We couldn't build this report." onRetry={() => refetch()} />
      ) : isLoading || !data ? (
        <Skeleton className="h-[600px]" />
      ) : (
        <article className="panel mx-auto max-w-3xl overflow-hidden print:border-0">
          <header className="bg-forest-900 px-8 py-7 text-white">
            <p className="text-sm text-forest-100/70">Monthly financial report</p>
            <h2 className="mt-1 text-3xl font-semibold text-white">{monthLabel(month)}</h2>
          </header>

          <div className="space-y-8 px-8 py-7">
            <section>
              <h3 className="mb-2 text-lg font-semibold">Summary</h3>
              <div className="divide-y divide-line text-sm">
                <Row label="Income" value={formatMoney(data.summary.income, currency)} className="text-leaf" />
                <Row label="Expenses" value={formatMoney(data.summary.expense, currency)} className="text-coral" />
                <Row label="Net savings" value={formatMoney(data.summary.net, currency, { sign: true })} strong />
                <Row label="Savings rate" value={data.summary.savingsRate === null ? '—' : `${data.summary.savingsRate}%`} />
                <Row label="Transactions" value={String(data.summary.transactionCount)} />
                <Row label="Average daily spend" value={formatMoney(data.stats.averageDailySpend, currency)} />
                <Row label="Days with no spending" value={String(data.stats.noSpendDays)} />
                {data.stats.biggestSpendingDay && (
                  <Row label="Biggest spending day" value={`${formatDate(data.stats.biggestSpendingDay.date)} · ${formatMoney(data.stats.biggestSpendingDay.total, currency)}`} />
                )}
              </div>
            </section>

            <section>
              <h3 className="mb-2 text-lg font-semibold">Insights</h3>
              <p className="text-sm">{data.insights.summary}</p>
              <ul className="mt-4 space-y-3">
                {data.insights.items.map((i) => (
                  <li key={i.title} className="flex gap-3"><SeverityIcon severity={i.severity} /><div><p className="text-sm font-medium">{i.title}</p><p className="text-sm text-muted">{i.message}</p></div></li>
                ))}
              </ul>
            </section>

            <section>
              <h3 className="mb-3 text-lg font-semibold">Spending by category</h3>
              {!data.expenseCategories.length && <p className="text-sm text-muted">No expenses recorded.</p>}
              <ul className="space-y-2.5">
                {data.expenseCategories.map((c) => (
                  <li key={c.name} className="grid grid-cols-[140px_1fr_110px] items-center gap-3 text-sm">
                    <span className="truncate">{c.name}</span>
                    <span className="h-2 rounded-full bg-forest-50"><span className="block h-2 rounded-full" style={{ width: `${Math.max(2, c.percent)}%`, background: c.color }} /></span>
                    <span className="num text-right font-medium">{formatMoney(c.total, currency)}</span>
                  </li>
                ))}
              </ul>
            </section>

            {data.budgets.length > 0 && (
              <section>
                <h3 className="mb-2 text-lg font-semibold">Budget performance</h3>
                <table className="w-full text-sm">
                  <thead className="text-left text-muted"><tr><th className="py-2 font-medium">Budget</th><th className="py-2 text-right font-medium">Spent</th><th className="py-2 text-right font-medium">Limit</th><th className="py-2 text-right font-medium">Used</th></tr></thead>
                  <tbody className="divide-y divide-line">
                    {data.budgets.map((b) => (
                      <tr key={b.id}>
                        <td className="py-2">{b.categoryName ?? 'Overall'}</td>
                        <td className="num py-2 text-right">{formatMoney(b.spent, currency)}</td>
                        <td className="num py-2 text-right">{formatMoney(b.amount, currency)}</td>
                        <td className={clsx('num py-2 text-right font-medium', b.status === 'exceeded' ? 'text-coral' : b.status === 'warning' ? 'text-amber' : 'text-leaf')}>{b.percent}%</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </section>
            )}

            {data.topExpenses.length > 0 && (
              <section>
                <h3 className="mb-2 text-lg font-semibold">Largest expenses</h3>
                <ul className="divide-y divide-line text-sm">
                  {data.topExpenses.map((t) => (
                    <li key={t.id} className="flex justify-between gap-3 py-2">
                      <span className="min-w-0 truncate">{t.description || '—'} <span className="text-muted">· {t.categoryName} · {formatDate(t.date, { day: 'numeric', month: 'short' })}</span></span>
                      <span className="num font-medium">{formatMoney(t.amount, currency)}</span>
                    </li>
                  ))}
                </ul>
              </section>
            )}
          </div>
        </article>
      )}
    </div>
  );
}
