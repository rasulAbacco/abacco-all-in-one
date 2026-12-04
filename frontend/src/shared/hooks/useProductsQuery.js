import { useQuery } from '@tanstack/react-query';
import { api } from '../api/client.js';

/** Loads every page of the product list (the API pages at 200) for pickers such as ingredients and menu items. */
export async function fetchAllProducts(query = {}) {
  const out = [];
  let cursor;
  for (let page = 0; page < 25; page += 1) {
    const r = await api.get('/catalog/products', { query: { ...query, limit: 200, cursor } });
    out.push(...r.data);
    cursor = r.nextCursor;
    if (!cursor) break;
  }
  return out;
}

export function useProductsQuery({ kind, q } = {}) {
  return useQuery({ queryKey: ['catalog', 'products', { kind, q }], queryFn: () => fetchAllProducts({ kind, q }), staleTime: 60_000 });
}

export function useCategoriesQuery() {
  return useQuery({ queryKey: ['catalog', 'categories'], queryFn: async () => (await api.get('/catalog/categories')).data, staleTime: 60_000 });
}
