import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { catalogApi } from '../api/catalog.api.js';

/** Same query key as shared/hooks/useProductsQuery, so the menu and POS pickers refresh together. */
export const useCategories = () => useQuery({ queryKey: ['catalog', 'categories'], queryFn: catalogApi.categories });

export function useCatalogMutation(fn, opts = {}) {
  const qc = useQueryClient();
  return useMutation({ mutationFn: fn, ...opts, onSuccess: (...a) => { qc.invalidateQueries({ queryKey: ['catalog'] }); opts.onSuccess?.(...a); } });
}
