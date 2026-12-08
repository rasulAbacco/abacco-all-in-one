import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useLiveInvalidate } from '../../../../../shared/hooks/useLiveQuery.js';
import { counterApi } from '../api/counter.api.js';

const K = ['food', 'counter'];

/** Pickup board: refreshes on kitchen / order events and every 5 s (TV screens stay current without a tap). */
export function usePickupBoard(enabled = true) {
  useLiveInvalidate(['kds.', 'order.'], [[...K, 'board']]);
  return useQuery({ queryKey: [...K, 'board'], queryFn: counterApi.board, enabled, refetchInterval: 5_000 });
}
export function useCollected() {
  const qc = useQueryClient();
  return useMutation({ mutationFn: counterApi.collected, onSuccess: () => { qc.invalidateQueries({ queryKey: [...K, 'board'] }); qc.invalidateQueries({ queryKey: ['food', 'kitchen'] }); } });
}
export const useUsual = (customerId, enabled = true) => useQuery({ queryKey: [...K, 'usual', customerId], queryFn: () => counterApi.usual(customerId), enabled: !!customerId && enabled, staleTime: 60_000 });
export const useStamps = (customerId) => useQuery({ queryKey: [...K, 'stamps', customerId], queryFn: () => counterApi.stamps(customerId), enabled: !!customerId });
export const useCafeReport = (range) => useQuery({ queryKey: [...K, 'report', range], queryFn: () => counterApi.report(range) });
