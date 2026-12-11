import { useEffect, useState, type FormEvent } from 'react';
import clsx from 'clsx';
import { toast } from 'sonner';
import { Loader2 } from 'lucide-react';
import { Field, Modal } from './ui';
import { useCategories, useSaveTransaction } from '../hooks/queries';
import { ApiError } from '../lib/api';
import { todayISO } from '../lib/format';
import type { Transaction, TxType } from '../lib/types';
import { useCurrency } from '../hooks/useAuth';

interface Props {
  open: boolean;
  onClose: () => void;
  transaction?: Transaction | null; // present = edit mode
  defaultType?: TxType;
}

export function TransactionForm({ open, onClose, transaction, defaultType = 'expense' }: Props) {
  const currency = useCurrency();
  const { data: categories = [] } = useCategories();
  const save = useSaveTransaction();
  const [type, setType] = useState<TxType>(defaultType);
  const [amount, setAmount] = useState('');
  const [categoryId, setCategoryId] = useState<string>('');
  const [description, setDescription] = useState('');
  const [date, setDate] = useState(todayISO());
  const [errors, setErrors] = useState<Record<string, string>>({});

  // Reset the form every time it opens.
  useEffect(() => {
    if (!open) return;
    setErrors({});
    setType(transaction?.type ?? defaultType);
    setAmount(transaction ? String(transaction.amount) : '');
    setCategoryId(transaction?.categoryId ? String(transaction.categoryId) : '');
    setDescription(transaction?.description ?? '');
    setDate(transaction?.date ?? todayISO());
  }, [open, transaction, defaultType]);

  const options = categories.filter((c) => c.type === type);

  async function submit(e: FormEvent) {
    e.preventDefault();
    const n = Number(amount);
    const local: Record<string, string> = {};
    if (!amount || !Number.isFinite(n) || n <= 0) local.amount = 'Enter an amount greater than 0';
    if (!date) local.date = 'Pick a date';
    if (date > todayISO()) local.date = 'Date cannot be in the future';
    setErrors(local);
    if (Object.keys(local).length) return;

    try {
      await save.mutateAsync({ id: transaction?.id, type, amount: n, categoryId: categoryId ? Number(categoryId) : null, description, date });
      toast.success(transaction ? 'Transaction updated' : type === 'income' ? 'Income added' : 'Expense added');
      onClose();
    } catch (err) {
      if (err instanceof ApiError) {
        setErrors(err.fields);
        if (!Object.keys(err.fields).length) toast.error(err.message);
      } else toast.error('Could not save. Check your connection and try again.');
    }
  }

  return (
    <Modal open={open} onClose={onClose} title={transaction ? 'Edit transaction' : 'Add transaction'}>
      <form onSubmit={submit} className="space-y-4" noValidate>
        <div className="grid grid-cols-2 gap-1 rounded-lg bg-forest-50 p-1" role="radiogroup" aria-label="Type">
          {(['expense', 'income'] as const).map((t) => (
            <button
              key={t}
              type="button"
              role="radio"
              aria-checked={type === t}
              onClick={() => {
                setType(t);
                setCategoryId('');
              }}
              className={clsx(
                'rounded-md py-2 text-sm font-medium capitalize transition-colors',
                type === t ? (t === 'expense' ? 'bg-white text-coral shadow-sm' : 'bg-white text-leaf shadow-sm') : 'text-muted hover:text-ink',
              )}
            >
              {t}
            </button>
          ))}
        </div>

        <Field label={`Amount (${currency})`} error={errors.amount} htmlFor="tx-amount">
          <input
            id="tx-amount"
            className="input num text-lg font-medium"
            inputMode="decimal"
            type="number"
            step="0.01"
            min="0"
            placeholder="0.00"
            value={amount}
            onChange={(e) => setAmount(e.target.value)}
          />
        </Field>

        <Field label="Category" error={errors.categoryId} htmlFor="tx-category">
          <select id="tx-category" className="input" value={categoryId} onChange={(e) => setCategoryId(e.target.value)}>
            <option value="">Uncategorized</option>
            {options.map((c) => (
              <option key={c.id} value={c.id}>{c.name}</option>
            ))}
          </select>
        </Field>

        <Field label="Description" error={errors.description} htmlFor="tx-desc">
          <input id="tx-desc" className="input" maxLength={255} placeholder={type === 'expense' ? 'e.g. Weekly groceries' : 'e.g. December salary'} value={description} onChange={(e) => setDescription(e.target.value)} />
        </Field>

        <Field label="Date" error={errors.date} htmlFor="tx-date">
          <input id="tx-date" className="input" type="date" max={todayISO()} value={date} onChange={(e) => setDate(e.target.value)} />
        </Field>

        <div className="flex justify-end gap-2 pt-2">
          <button type="button" className="btn-secondary" onClick={onClose}>Cancel</button>
          <button type="submit" className="btn-primary" disabled={save.isPending}>
            {save.isPending && <Loader2 size={16} className="animate-spin" />}
            {transaction ? 'Save changes' : type === 'income' ? 'Add income' : 'Add expense'}
          </button>
        </div>
      </form>
    </Modal>
  );
}
