export type TxType = 'income' | 'expense';
export type Severity = 'info' | 'warning' | 'danger' | 'success';

export interface User {
  id: number;
  name: string;
  email: string;
  currency: string;
  createdAt?: string;
}

export interface Category {
  id: number;
  name: string;
  type: TxType;
  color: string;
  icon: string;
  transactionCount: number;
}

export interface Transaction {
  id: number;
  type: TxType;
  amount: number;
  description: string;
  date: string;
  categoryId: number | null;
  categoryName: string | null;
  categoryColor: string | null;
  categoryIcon: string | null;
}

export interface TransactionList {
  transactions: Transaction[];
  pagination: { page: number; pageSize: number; total: number; totalPages: number };
  totals: { income: number; expense: number };
}

export interface Budget {
  id: number;
  month: string;
  amount: number;
  categoryId: number | null;
  categoryName: string | null;
  categoryColor: string | null;
  categoryIcon: string | null;
  spent: number;
  remaining: number;
  percent: number;
  status: 'ok' | 'warning' | 'exceeded';
}

export interface Goal {
  id: number;
  name: string;
  targetAmount: number;
  currentAmount: number;
  deadline: string | null;
  color: string;
  remaining: number;
  percent: number;
  completed: boolean;
  monthsLeft: number | null;
  monthlyNeeded: number | null;
  overdue: boolean;
}

export interface Notification {
  id: number;
  type: string;
  severity: Severity;
  title: string;
  message: string;
  isRead: boolean;
  createdAt: string;
}

export interface Summary {
  month: string;
  income: number;
  expense: number;
  net: number;
  savingsRate: number | null;
  transactionCount: number;
  previous: { income: number; expense: number; net: number };
  change: { income: number | null; expense: number | null };
}

export interface TrendPoint {
  month: string;
  income: number;
  expense: number;
  net: number;
}

export interface CategorySlice {
  categoryId: number | null;
  name: string;
  color: string;
  icon: string;
  total: number;
  count: number;
  percent: number;
}

export interface Dashboard {
  month: string;
  summary: Summary;
  forecast: { daysElapsed: number; daysInMonth: number; projected: number; method: string };
  trend: TrendPoint[];
  categories: CategorySlice[];
  daily: { day: number; total: number; cumulative: number }[];
  budgets: Budget[];
  recentTransactions: Transaction[];
  goals: Pick<Goal, 'id' | 'name' | 'targetAmount' | 'currentAmount' | 'color' | 'deadline'>[];
}

export interface Insight {
  severity: Severity;
  title: string;
  message: string;
}

export interface InsightsResponse {
  month: string;
  source: 'ai' | 'rules';
  summary: string;
  insights: Insight[];
  generatedAt: string;
}
