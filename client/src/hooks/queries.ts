import { useMutation, useQuery, useQueryClient, keepPreviousData } from '@tanstack/react-query';
import { api, qs } from '../lib/api';
import type {
  Budget, Category, CategorySlice, Dashboard, Goal, InsightsResponse, Notification, Summary, Transaction, TransactionList, TrendPoint,
} from '../lib/types';

/**
 * Server state lives in TanStack Query: it caches responses, refetches when needed and
 * de-duplicates requests. After a change ("mutation") we invalidate the affected keys
 * so every screen shows fresh numbers.
 */

// Anything that depends on transactions/budgets/goals.
const MONEY_KEYS = ['transactions', 'dashboard', 'budgets', 'analytics', 'notifications', 'insights', 'report', 'categories', 'goals'];

function useInvalidateMoney() {
  const qc = useQueryClient();
  return () => MONEY_KEYS.forEach((k) => qc.invalidateQueries({ queryKey: [k] }));
}

/* ---------- Queries ---------- */
export const useCategories = () =>
  useQuery({ queryKey: ['categories'], queryFn: () => api.get<{ categories: Category[] }>('/categories').then((r) => r.categories), staleTime: 60_000 });

export const useDashboard = (month: string) =>
  useQuery({ queryKey: ['dashboard', month], queryFn: () => api.get<Dashboard>(`/analytics/dashboard${qs({ month })}`), placeholderData: keepPreviousData });

export interface TxFilters {
  type?: string; categoryId?: string; from?: string; to?: string; search?: string; page?: number; pageSize?: number; sort?: string;
}
export const useTransactions = (f: TxFilters) =>
  useQuery({ queryKey: ['transactions', f], queryFn: () => api.get<TransactionList>(`/transactions${qs({ ...f })}`), placeholderData: keepPreviousData });

export const useBudgets = (month: string) =>
  useQuery({ queryKey: ['budgets', month], queryFn: () => api.get<{ budgets: Budget[] }>(`/budgets${qs({ month })}`).then((r) => r.budgets) });

export const useGoals = () => useQuery({ queryKey: ['goals'], queryFn: () => api.get<{ goals: Goal[] }>('/goals').then((r) => r.goals) });

export const useNotifications = () =>
  useQuery({
    queryKey: ['notifications'],
    queryFn: () => api.get<{ notifications: Notification[]; unreadCount: number }>('/notifications'),
    refetchInterval: 60_000,
  });

export const useInsights = (month: string) =>
  useQuery({ queryKey: ['insights', month], queryFn: () => api.get<InsightsResponse>(`/analytics/insights${qs({ month })}`), staleTime: 5 * 60_000 });

export const useTrend = (month: string, months: number) =>
  useQuery({ queryKey: ['analytics', 'trend', month, months], queryFn: () => api.get<{ trend: TrendPoint[] }>(`/analytics/trend${qs({ month, months })}`).then((r) => r.trend), placeholderData: keepPreviousData });

export const useCategoryBreakdown = (month: string, type: 'income' | 'expense') =>
  useQuery({ queryKey: ['analytics', 'categories', month, type], queryFn: () => api.get<{ categories: CategorySlice[] }>(`/analytics/categories${qs({ month, type })}`).then((r) => r.categories), placeholderData: keepPreviousData });

export const useSummary = (month: string) =>
  useQuery({ queryKey: ['analytics', 'summary', month], queryFn: () => api.get<Summary>(`/analytics/summary${qs({ month })}`), placeholderData: keepPreviousData });

/* ---------- Mutations ---------- */
export interface TxInput { type: 'income' | 'expense'; amount: number; categoryId: number | null; description: string; date: string }

export function useSaveTransaction() {
  const invalidate = useInvalidateMoney();
  return useMutation({
    mutationFn: ({ id, ...data }: TxInput & { id?: number }) =>
      id ? api.put<{ transaction: Transaction }>(`/transactions/${id}`, data) : api.post<{ transaction: Transaction }>('/transactions', data),
    onSuccess: invalidate,
  });
}

export function useDeleteTransaction() {
  const invalidate = useInvalidateMoney();
  return useMutation({ mutationFn: (id: number) => api.del(`/transactions/${id}`), onSuccess: invalidate });
}

export function useSaveBudget() {
  const invalidate = useInvalidateMoney();
  return useMutation({
    mutationFn: ({ id, ...data }: { id?: number; month: string; amount: number; categoryId: number | null }) =>
      id ? api.put(`/budgets/${id}`, { amount: data.amount }) : api.post('/budgets', data),
    onSuccess: invalidate,
  });
}

export function useDeleteBudget() {
  const invalidate = useInvalidateMoney();
  return useMutation({ mutationFn: (id: number) => api.del(`/budgets/${id}`), onSuccess: invalidate });
}

export function useCopyBudgets() {
  const invalidate = useInvalidateMoney();
  return useMutation({ mutationFn: (month: string) => api.post<{ copied: number }>('/budgets/copy-previous', { month }), onSuccess: invalidate });
}

export function useSaveGoal() {
  const invalidate = useInvalidateMoney();
  return useMutation({
    mutationFn: ({ id, ...data }: { id?: number; name: string; targetAmount: number; deadline: string | null; color: string }) =>
      id ? api.put(`/goals/${id}`, data) : api.post('/goals', data),
    onSuccess: invalidate,
  });
}

export function useDeleteGoal() {
  const invalidate = useInvalidateMoney();
  return useMutation({ mutationFn: (id: number) => api.del(`/goals/${id}`), onSuccess: invalidate });
}

export function useContribute() {
  const invalidate = useInvalidateMoney();
  return useMutation({
    mutationFn: ({ id, amount, note }: { id: number; amount: number; note: string }) => api.post<{ goal: Goal }>(`/goals/${id}/contributions`, { amount, note }),
    onSuccess: invalidate,
  });
}

export function useSaveCategory() {
  const invalidate = useInvalidateMoney();
  return useMutation({
    mutationFn: ({ id, ...data }: { id?: number; name: string; type: 'income' | 'expense'; color: string; icon: string }) =>
      id ? api.put(`/categories/${id}`, data) : api.post('/categories', data),
    onSuccess: invalidate,
  });
}

export function useDeleteCategory() {
  const invalidate = useInvalidateMoney();
  return useMutation({ mutationFn: (id: number) => api.del(`/categories/${id}`), onSuccess: invalidate });
}

export function useNotificationActions() {
  const qc = useQueryClient();
  const refresh = () => qc.invalidateQueries({ queryKey: ['notifications'] });
  return {
    markRead: useMutation({ mutationFn: (id: number) => api.patch(`/notifications/${id}/read`), onSuccess: refresh }),
    markAll: useMutation({ mutationFn: () => api.patch('/notifications/read-all'), onSuccess: refresh }),
    remove: useMutation({ mutationFn: (id: number) => api.del(`/notifications/${id}`), onSuccess: refresh }),
  };
}
