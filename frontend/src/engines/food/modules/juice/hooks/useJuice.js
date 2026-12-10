import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useLiveInvalidate } from '../../../../../shared/hooks/useLiveQuery.js';
import { juiceApi } from '../api/juice.api.js';

const K = ['food', 'juice'];

/** Fruit stock: refreshed when stock moves (sales take fruit through recipes) and every minute. */
export function useProduce() {
  useLiveInvalidate(['stock.', 'order.'], [[...K, 'produce']]);
  return useQuery({ queryKey: [...K, 'produce'], queryFn: juiceApi.produce, refetchInterval: 60_000 });
}
export const useCombos = () => useQuery({ queryKey: [...K, 'combos'], queryFn: juiceApi.combos });
export const useJuiceReport = (range) => useQuery({ queryKey: [...K, 'report', range], queryFn: () => juiceApi.report(range) });

/** Mutation that refreshes juice, waste, catalog and stock queries when it succeeds. */
export function useJuiceMutation(fn, opts = {}) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: fn, ...opts,
    onSuccess: (...a) => { for (const key of [K, ['food', 'waste'], ['catalog'], ['inventory']]) qc.invalidateQueries({ queryKey: key }); opts.onSuccess?.(...a); },
  });
}
