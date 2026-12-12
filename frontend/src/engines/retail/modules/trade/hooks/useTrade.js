import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useLiveInvalidate } from '../../../../../shared/hooks/useLiveQuery.js';
import { tradeApi } from '../api/trade.api.js';

const K = ['retail', 'trade'];

/** Contractor accounts: balances change with every sale on account and every payment, so refresh on those events. */
export function useTradeAccounts(opts = {}) {
  useLiveInvalidate(['order.', 'payment.', 'customer.'], [[...K, 'accounts']]);
  return useQuery({ queryKey: [...K, 'accounts', opts], queryFn: () => tradeApi.accounts(opts) });
}
export const useStatement = (args) => useQuery({ queryKey: [...K, 'statement', args], queryFn: () => tradeApi.statement(args), enabled: !!args?.customerId });
export const useQuotes = (query) => useQuery({ queryKey: [...K, 'quotes', query], queryFn: () => tradeApi.quotes(query) });
export const useQuote = (id) => useQuery({ queryKey: [...K, 'quote', id], queryFn: () => tradeApi.quote(id), enabled: !!id && id !== 'new' });

/** Mutation that refreshes trade, customer and order queries when it succeeds. */
export function useTradeMutation(fn, opts = {}) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: fn, ...opts,
    onSuccess: (...a) => { for (const key of [K, ['customers'], ['orders'], ['catalog']]) qc.invalidateQueries({ queryKey: key }); opts.onSuccess?.(...a); },
  });
}
