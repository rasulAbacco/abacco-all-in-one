import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { subscriptionsApi } from '../api/subscriptions.api.js';

export const SUBSCRIPTION_KEYS = { options: ['subscription', 'options'], current: ['subscription', 'current'] };

export const useUpgradeOptions = () => useQuery({ queryKey: SUBSCRIPTION_KEYS.options, queryFn: subscriptionsApi.options });
export const useSubscriptionDetails = () => useQuery({ queryKey: SUBSCRIPTION_KEYS.current, queryFn: subscriptionsApi.current });

export const useStartCheckout = () => useMutation({ mutationFn: subscriptionsApi.startCheckout });

export function useConfirmCheckout() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: subscriptionsApi.confirmCheckout,
    onSuccess: (r) => { if (r.status === 'active') qc.invalidateQueries({ queryKey: ['subscription'] }); },
  });
}
