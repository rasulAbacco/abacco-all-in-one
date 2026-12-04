import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { vendorsApi } from '../api/vendors.api.js';

export const useSuppliers = (query = {}) => useQuery({ queryKey: ['suppliers', query], queryFn: () => vendorsApi.list(query) });

/** Any supplier change also refreshes purchase orders (they show the supplier name). */
export function useSupplierMutation(fn, opts = {}) {
  const qc = useQueryClient();
  return useMutation({ mutationFn: fn, ...opts, onSuccess: (...a) => {
    qc.invalidateQueries({ queryKey: ['suppliers'] });
    qc.invalidateQueries({ queryKey: ['purchasing'] });
    opts.onSuccess?.(...a);
  } });
}
