import { useEffect, useState } from 'react';
import clsx from 'clsx';
import { toast } from 'sonner';
import { ChevronLeft, ChevronRight, Download, Pencil, Plus, Receipt, Search, Trash2 } from 'lucide-react';
import { useCategories, useDeleteTransaction, useTransactions, type TxFilters } from '../hooks/queries';
import { useCurrency } from '../hooks/useAuth';
import { useTransactionDialog } from '../components/Layout';
import { CategoryIcon, ConfirmDialog, EmptyState, ErrorState, PageHeader, Skeleton } from '../components/ui';
import { download, qs } from '../lib/api';
import { currentMonth, formatDate, formatMoney, shiftMonth } from '../lib/format';
import type { Transaction } from '../lib/types';

const PRESETS = [
  { id: 'this', label: 'This month' },
  { id: 'last', label: 'Last month' },
  { id: '90', label: 'Last 90 days' },
  { id: 'all', label: 'All time' },
  { id: 'custom', label: 'Custom' },
] as const;

function presetRange(id: string): { from?: string; to?: string } {
  const m = currentMonth();
  const end = (month: string) => {
    const [y, mm] = month.split('-').map(Number);
    return `${month}-${String(new Date(y, mm, 0).getDate()).padStart(2, '0')}`;
  };
  if (id === 'this') return { from: `${m}-01`, to: end(m) };
  if (id === 'last') return { from: `${shiftMonth(m, -1)}-01`, to: end(shiftMonth(m, -1)) };
  if (id === '90') {
    const d = new Date(Date.now() - 90 * 864e5);
    return { from: d.toISOString().slice(0, 10) };
  }
  return {};
}

/** Delay a value so typing in the search box doesn't fire a request per keystroke. */
function useDebounced<T>(value: T, ms = 300) {
  const [v, setV] = useState(value);
  useEffect(() => {
    const t = setTimeout(() => setV(value), ms);
    return () => clearTimeout(t);
  }, [value, ms]);
  return v;
}

export default function Transactions() {
  const currency = useCurrency();
  const openTx = useTransactionDialog();
  const { data: categories = [] } = useCategories();
  const del = useDeleteTransaction();

  const [preset, setPreset] = useState<string>('this');
  const [custom, setCustom] = useState({ from: '', to: '' });
  const [type, setType] = useState('');
  const [categoryId, setCategoryId] = useState('');
  const [search, setSearch] = useState('');
  const [sort, setSort] = useState('date_desc');
  const [page, setPage] = useState(1);
  const [toDelete, setToDelete] = useState<Transaction | null>(null);
  const debouncedSearch = useDebounced(search);

  const range = preset === 'custom' ? { from: custom.from || undefined, to: custom.to || undefined } : presetRange(preset);
  const filters: TxFilters = { ...range, type: type || undefined, categoryId: categoryId || undefined, search: debouncedSearch || undefined, sort, page, pageSize: 15 };
  const { data, isLoading, isError, refetch, isFetching } = useTransactions(filters);

  // Any filter change → back to page 1.
  useEffect(() => setPage(1), [preset, custom.from, custom.to, type, categoryId, debouncedSearch, sort]);

  async function confirmDelete() {
    if (!toDelete) return;
    try {
      await del.mutateAsync(toDelete.id);
      toast.success('Transaction deleted');
    } catch {
      toast.error('Could not delete the transaction');
    }
    setToDelete(null);
  }

  async function exportCsv() {
    const { page: _p, pageSize: _s, ...rest } = filters;
    try {
      await download(`/transactions/export${qs({ ...rest })}`, `transactions-${new Date().toISOString().slice(0, 10)}.csv`);
    } catch {
      toast.error('Export failed');
    }
  }

  const filteredCats = categories.filter((c) => !type || c.type === type);
  const hasFilters = !!(type || categoryId || debouncedSearch);

  return (
    <div>
      <PageHeader
        title="Transactions"
        description="Every income and expense you've recorded."
        actions={
          <>
            <button className="btn-secondary" onClick={exportCsv}><Download size={16} /> Export CSV</button>
            <button className="btn-primary" onClick={() => openTx()}><Plus size={16} /> Add transaction</button>
          </>
        }
      />

      <div className="panel mb-4 space-y-3 p-4">
        <div className="flex flex-wrap gap-1.5" role="group" aria-label="Date range">
          {PRESETS.map((p) => (
            <button
              key={p.id}
              onClick={() => setPreset(p.id)}
              aria-pressed={preset === p.id}
              className={clsx('rounded-full px-3 py-1.5 text-sm transition-colors', preset === p.id ? 'bg-forest-900 text-white' : 'bg-forest-50 text-muted hover:text-ink')}
            >
              {p.label}
            </button>
          ))}
        </div>
        {preset === 'custom' && (
          <div className="flex flex-wrap gap-3">
            <label className="text-sm">From <input type="date" className="input mt-1 w-auto" value={custom.from} onChange={(e) => setCustom({ ...custom, from: e.target.value })} /></label>
            <label className="text-sm">To <input type="date" className="input mt-1 w-auto" value={custom.to} onChange={(e) => setCustom({ ...custom, to: e.target.value })} /></label>
          </div>
        )}
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
          <div className="relative">
            <Search size={16} className="absolute top-1/2 left-3 -translate-y-1/2 text-muted" />
            <input className="input pl-9" placeholder="Search descriptions" value={search} onChange={(e) => setSearch(e.target.value)} aria-label="Search descriptions" />
          </div>
          <select className="input" value={type} onChange={(e) => { setType(e.target.value); setCategoryId(''); }} aria-label="Type">
            <option value="">Income and expenses</option>
            <option value="income">Income only</option>
            <option value="expense">Expenses only</option>
          </select>
          <select className="input" value={categoryId} onChange={(e) => setCategoryId(e.target.value)} aria-label="Category">
            <option value="">All categories</option>
            {filteredCats.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
          </select>
          <select className="input" value={sort} onChange={(e) => setSort(e.target.value)} aria-label="Sort">
            <option value="date_desc">Newest first</option>
            <option value="date_asc">Oldest first</option>
            <option value="amount_desc">Largest amount</option>
            <option value="amount_asc">Smallest amount</option>
          </select>
        </div>
      </div>

      {data && (
        <div className="mb-4 flex flex-wrap gap-x-6 gap-y-1 px-1 text-sm">
          <span className="text-muted">{data.pagination.total} transactions</span>
          <span className="num">In <strong className="text-leaf">{formatMoney(data.totals.income, currency)}</strong></span>
          <span className="num">Out <strong className="text-coral">{formatMoney(data.totals.expense, currency)}</strong></span>
          <span className="num">Net <strong>{formatMoney(data.totals.income - data.totals.expense, currency, { sign: true })}</strong></span>
        </div>
      )}

      {isError ? (
        <ErrorState message="We couldn't load your transactions." onRetry={() => refetch()} />
      ) : isLoading || !data ? (
        <div className="panel space-y-3 p-4">{Array.from({ length: 6 }, (_, i) => <Skeleton key={i} className="h-12" />)}</div>
      ) : data.transactions.length === 0 ? (
        <div className="panel">
          <EmptyState
            icon={Receipt}
            title={hasFilters ? 'No matching transactions' : 'Nothing recorded in this period'}
            message={hasFilters ? 'Try a different search or clear the filters.' : 'Add an income or expense, or pick a wider date range.'}
            action={<button className="btn-primary" onClick={() => openTx()}><Plus size={16} /> Add transaction</button>}
          />
        </div>
      ) : (
        <div className={clsx('panel overflow-hidden transition-opacity', isFetching && 'opacity-70')}>
          <table className="w-full text-sm">
            <thead className="hidden border-b border-line bg-forest-50/50 text-left text-muted md:table-header-group">
              <tr>
                <th className="px-5 py-3 font-medium">Description</th>
                <th className="px-3 py-3 font-medium">Category</th>
                <th className="px-3 py-3 font-medium">Date</th>
                <th className="px-3 py-3 text-right font-medium">Amount</th>
                <th className="w-24 px-3 py-3"><span className="sr-only">Actions</span></th>
              </tr>
            </thead>
            <tbody className="divide-y divide-line">
              {data.transactions.map((t) => (
                <tr key={t.id} className="group hover:bg-forest-50/40">
                  <td className="px-5 py-3">
                    <div className="flex items-center gap-3">
                      <CategoryIcon icon={t.categoryIcon} color={t.categoryColor} size="sm" />
                      <div className="min-w-0">
                        <p className="truncate font-medium">{t.description || <span className="text-muted">No description</span>}</p>
                        <p className="text-xs text-muted md:hidden">{t.categoryName ?? 'Uncategorized'} · {formatDate(t.date)}</p>
                      </div>
                    </div>
                  </td>
                  <td className="hidden px-3 py-3 text-muted md:table-cell">{t.categoryName ?? 'Uncategorized'}</td>
                  <td className="hidden px-3 py-3 whitespace-nowrap text-muted md:table-cell">{formatDate(t.date)}</td>
                  <td className={clsx('num px-3 py-3 text-right font-semibold whitespace-nowrap', t.type === 'income' ? 'text-leaf' : 'text-ink')}>
                    {t.type === 'income' ? '+' : '−'}{formatMoney(t.amount, currency)}
                  </td>
                  <td className="px-3 py-3">
                    <div className="flex justify-end gap-1 md:opacity-0 md:group-hover:opacity-100 md:focus-within:opacity-100">
                      <button className="rounded p-1.5 text-muted hover:bg-white hover:text-ink" onClick={() => openTx({ transaction: t })} aria-label={`Edit ${t.description || 'transaction'}`}><Pencil size={15} /></button>
                      <button className="rounded p-1.5 text-muted hover:bg-white hover:text-coral" onClick={() => setToDelete(t)} aria-label={`Delete ${t.description || 'transaction'}`}><Trash2 size={15} /></button>
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
          {data.pagination.totalPages > 1 && (
            <div className="flex items-center justify-between border-t border-line px-5 py-3 text-sm">
              <span className="text-muted">Page {data.pagination.page} of {data.pagination.totalPages}</span>
              <div className="flex gap-2">
                <button className="btn-secondary px-3 py-1.5" disabled={page <= 1} onClick={() => setPage(page - 1)}><ChevronLeft size={16} /> Previous</button>
                <button className="btn-secondary px-3 py-1.5" disabled={page >= data.pagination.totalPages} onClick={() => setPage(page + 1)}>Next <ChevronRight size={16} /></button>
              </div>
            </div>
          )}
        </div>
      )}

      <ConfirmDialog
        open={!!toDelete}
        title="Delete transaction?"
        message={`"${toDelete?.description || 'This transaction'}" (${toDelete ? formatMoney(toDelete.amount, currency) : ''}) will be removed permanently.`}
        confirmLabel="Delete transaction"
        busy={del.isPending}
        onConfirm={confirmDelete}
        onClose={() => setToDelete(null)}
      />
    </div>
  );
}
