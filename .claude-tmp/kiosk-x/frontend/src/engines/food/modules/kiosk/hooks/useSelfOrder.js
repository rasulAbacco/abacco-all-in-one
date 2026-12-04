import { useMemo } from 'react';
import { useMutation, useQuery } from '@tanstack/react-query';
import { selfOrderApi } from '../api/selfOrder.api.js';

const scope = (c) => ['self-order', c?.mode, c?.mode === 'kiosk' ? c?.deviceId : c?.code];

/** Who this screen is (kiosk / table), branding and pricing settings. */
export function useSelfOrderSession(credential) {
  return useQuery({ queryKey: [...scope(credential), 'session'], queryFn: () => selfOrderApi.session(credential), enabled: !!credential, retry: false, staleTime: 60_000, refetchInterval: 5 * 60_000 });
}

/** Guest menu, refreshed every minute (sold-out items, menus opening / closing, offers starting / ending). */
export function useGuestMenu(credential) {
  const q = useQuery({ queryKey: [...scope(credential), 'menu'], queryFn: () => selfOrderApi.menu(credential), enabled: !!credential, retry: 1, refetchInterval: 60_000 });
  const derived = useMemo(() => {
    const m = q.data;
    if (!m) return null;
    const byId = new Map(m.products.map((p) => [p.id, p]));
    const sections = m.categories
      .slice().sort((a, b) => (a.sortOrder ?? 0) - (b.sortOrder ?? 0) || a.name.localeCompare(b.name))
      .map((c) => ({ ...c, products: m.products.filter((p) => p.categoryId === c.id && p.kind !== 'BUNDLE') }))
      .filter((c) => c.products.length);
    const other = m.products.filter((p) => !p.categoryId && p.kind !== 'BUNDLE');
    if (other.length) sections.push({ id: '__other', name: 'More', products: other });
    const offerProducts = [...new Set(m.offers.flatMap((o) => [...o.productIds, ...m.products.filter((p) => p.categoryId && o.categoryIds.includes(p.categoryId)).map((p) => p.id)]))];
    return {
      ...m, byId, sections,
      combos: m.combos.map((id) => byId.get(id)).filter(Boolean),
      featured: m.featured.map((id) => byId.get(id)).filter(Boolean),
      offerProducts: offerProducts.map((id) => byId.get(id)).filter(Boolean),
    };
  }, [q.data]);
  return { ...q, menu: derived };
}

export function usePlaceOrder(credential) {
  return useMutation({ mutationFn: (body) => selfOrderApi.placeOrder(credential, body) });
}

const DONE = ['served'];
/** Live status of a placed order (polls every 8 s until it is served, closed or the link expires). */
export function useOrderStatus(credential, placed) {
  return useQuery({
    queryKey: [...scope(credential), 'order', placed?.id],
    queryFn: () => selfOrderApi.order(credential, placed.id, placed.statusToken),
    enabled: !!placed?.statusToken,
    initialData: placed || undefined,
    refetchInterval: (q) => (q.state.error || DONE.includes(q.state.data?.kitchenStatus) || q.state.data?.status === 'VOIDED' ? false : 8000),
    retry: false,
  });
}
