import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { purchasingApi } from '../api/purchasing.api.js';

export const usePurchaseOrders = (query = {}) => useQuery({ queryKey: ['purchasing', 'orders', query], queryFn: () => purchasingApi.list(query) });
export const usePoSummary = () => useQuery({ queryKey: ['purchasing', 'summary'], queryFn: purchasingApi.summary });
export const usePurchaseOrder = (id) => useQuery({ queryKey: ['purchasing', 'order', id], queryFn: () => purchasingApi.get(id), enabled: !!id });

/** Every PO change refreshes POs and suppliers (open order counts); receiving also refreshes stock and item costs. */
export function usePoMutation(fn, opts = {}) {
  const qc = useQueryClient();
  return useMutation({ mutationFn: fn, ...opts, onSuccess: (...a) => {
    qc.invalidateQueries({ queryKey: ['purchasing'] });
    qc.invalidateQueries({ queryKey: ['suppliers'] });
    if (opts.stock) { qc.invalidateQueries({ queryKey: ['inventory'] }); qc.invalidateQueries({ queryKey: ['catalog', 'products'] }); }
    opts.onSuccess?.(...a);
  } });
}
