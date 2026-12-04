import { useQuery } from '@tanstack/react-query';
import { useLiveInvalidate } from '../../../../../shared/hooks/useLiveQuery.js';
import { billingApi } from '../api/billing.api.js';

export const OPEN_BILLS_KEY = ['orders', 'open-bills'];

export function useOpenBills() {
  useLiveInvalidate(['order.', 'payment.'], [OPEN_BILLS_KEY]);
  return useQuery({ queryKey: OPEN_BILLS_KEY, queryFn: billingApi.openBills, refetchInterval: 60_000 });
}

export function usePaymentMethods() {
  return useQuery({ queryKey: ['payments', 'methods'], queryFn: billingApi.methods, staleTime: 5 * 60_000 });
}

export function usePaidToday(enabled) {
  return useQuery({ queryKey: ['orders', 'paid-today'], queryFn: billingApi.paidToday, enabled });
}
