import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useLiveInvalidate } from '../../../../../shared/hooks/useLiveQuery.js';
import { tablesApi } from '../api/tables.api.js';

export const FLOOR_KEY = ['food', 'floor'];

/** Live floor: refetches on table/order/kitchen events and every 30 s (seated timers). enabled=false when the business has no tables module. */
export function useFloor({ live = true, enabled = true } = {}) {
  useLiveInvalidate(live && enabled ? ['table.', 'order.', 'kds.', 'payment.', 'floor.', 'reservation.', 'waitlist.'] : ['__none__'], [FLOOR_KEY]);
  return useQuery({ queryKey: FLOOR_KEY, queryFn: tablesApi.floor, refetchInterval: live && enabled ? 30_000 : false, enabled });
}

/** Mutation helper that refreshes the floor afterwards. */
export function useFloorMutation(fn, opts = {}) {
  const qc = useQueryClient();
  return useMutation({ mutationFn: fn, ...opts, onSuccess: (...a) => { qc.invalidateQueries({ queryKey: FLOOR_KEY }); opts.onSuccess?.(...a); } });
}

export const flattenTables = (areas = []) => areas.flatMap((a) => a.tables.map((t) => ({ ...t, areaName: a.name, areaId: a.id })));
