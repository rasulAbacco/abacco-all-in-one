import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { inventoryApi } from '../api/inventory.api.js';

export const useStockLevels = () => useQuery({ queryKey: ['inventory', 'levels'], queryFn: inventoryApi.levels });

export const useBatches = (enabled = true) => useQuery({ queryKey: ['inventory', 'batches'], queryFn: inventoryApi.batches, enabled });

export function useAdjustStock(opts = {}) {
  const qc = useQueryClient();
  return useMutation({ mutationFn: inventoryApi.adjust, ...opts, onSuccess: (...a) => {
    qc.invalidateQueries({ queryKey: ['inventory'] });
    qc.invalidateQueries({ queryKey: ['catalog', 'products'] });
    opts.onSuccess?.(...a);
  } });
}
