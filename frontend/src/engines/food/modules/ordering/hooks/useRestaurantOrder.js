import { useQuery, useQueryClient } from '@tanstack/react-query';
import { useLiveInvalidate } from '../../../../../shared/hooks/useLiveQuery.js';
import { orderingApi } from '../api/ordering.api.js';

export const orderKey = (id) => ['orders', id];

/** One open bill, kept fresh by order/kitchen events (KDS status chips on the ticket). */
export function useOrder(id) {
  useLiveInvalidate(['order.', 'kds.', 'payment.'], id ? [orderKey(id)] : []);
  return useQuery({ queryKey: orderKey(id), queryFn: () => orderingApi.order(id), enabled: !!id });
}

/**
 * Open bills without a table (takeaway, delivery, tabs) for the POS table view. Kitchen events (kds.*) refetch it,
 * so a card's status follows the KDS (accepted → preparing → ready → served) without a refresh.
 */
export function useOpenOrders(enabled = true) {
  useLiveInvalidate(enabled ? ['order.', 'payment.', 'kds.'] : ['__none__'], [['orders', 'open', 'pos']]);
  return useQuery({ queryKey: ['orders', 'open', 'pos'], queryFn: orderingApi.openOrders, refetchInterval: enabled ? 60_000 : false, enabled });
}

export function useCourses(id, enabled = true) {
  return useQuery({ queryKey: [...orderKey(id), 'courses'], queryFn: () => orderingApi.courses(id), enabled: !!id && enabled });
}

/** Menu availability right now: daypart menus, 86'd items and limited counts. */
export function useMenuAvailability() {
  useLiveInvalidate(['menu.'], [['food', 'menu', 'availability']]);
  return useQuery({ queryKey: ['food', 'menu', 'availability'], queryFn: orderingApi.availability, refetchInterval: 60_000, retry: false });
}

export function useRefreshOrder() {
  const qc = useQueryClient();
  return (id, data) => {
    if (data) qc.setQueryData(orderKey(id), data);
    qc.invalidateQueries({ queryKey: orderKey(id) });
    qc.invalidateQueries({ queryKey: ['food', 'floor'] });
  };
}
