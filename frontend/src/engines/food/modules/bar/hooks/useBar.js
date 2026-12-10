import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useLiveInvalidate } from '../../../../../shared/hooks/useLiveQuery.js';
import { barApi } from '../api/bar.api.js';

const K = ['food', 'bar'];

/** Open tabs for the tab rail: live on order events (another till added a round) and every 15 s. */
export function useTabs(enabled = true) {
  useLiveInvalidate(['order.'], [[...K, 'tabs']]);
  return useQuery({ queryKey: [...K, 'tabs'], queryFn: barApi.tabs, enabled, refetchInterval: 15_000 });
}
/** Live happy hours for the till banner and price preview (the server sets the real price when a drink is ordered). */
export function useHappyNow(enabled = true) {
  useLiveInvalidate(['bar.happy_hours'], [[...K, 'happy', 'now']]);
  return useQuery({ queryKey: [...K, 'happy', 'now'], queryFn: barApi.happyNow, enabled, refetchInterval: 60_000 });
}
export const useHappyHours = () => useQuery({ queryKey: [...K, 'happy'], queryFn: barApi.happyHours });
export const useHappyReport = (range) => useQuery({ queryKey: [...K, 'happy', 'report', range], queryFn: () => barApi.happyReport(range) });
export const useBarStock = () => useQuery({ queryKey: [...K, 'stock'], queryFn: barApi.stock });
export const useKegs = () => useQuery({ queryKey: [...K, 'kegs'], queryFn: barApi.kegs });
export const useBarCounts = () => useQuery({ queryKey: [...K, 'counts'], queryFn: barApi.counts });
export const useBarStockReport = (range) => useQuery({ queryKey: [...K, 'stock', 'report', range], queryFn: () => barApi.stockReport(range) });

/** Mutation that refreshes every bar query (stock, kegs, counts, happy hours, tabs) when it succeeds. */
export function useBarMutation(fn, opts = {}) {
  const qc = useQueryClient();
  return useMutation({ mutationFn: fn, ...opts, onSuccess: (...a) => { qc.invalidateQueries({ queryKey: K }); qc.invalidateQueries({ queryKey: ['catalog'] }); qc.invalidateQueries({ queryKey: ['inventory'] }); opts.onSuccess?.(...a); } });
}
