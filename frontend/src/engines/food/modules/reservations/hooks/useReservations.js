import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useLiveInvalidate } from '../../../../../shared/hooks/useLiveQuery.js';
import { reservationsApi, waitlistApi } from '../api/reservations.api.js';

const RES = ['food', 'reservations'];
const WAIT = ['food', 'waitlist'];

export function useReservations(range) {
  useLiveInvalidate(['reservation.'], [RES]);
  return useQuery({ queryKey: [...RES, range], queryFn: () => reservationsApi.list(range) });
}

export function useWaitlist(view = 'active') {
  useLiveInvalidate(['waitlist.'], [WAIT]);
  return useQuery({ queryKey: [...WAIT, view], queryFn: () => waitlistApi.list(view), refetchInterval: 60_000 });
}

/** Any reservation/waitlist mutation refreshes bookings, the waitlist and the floor. */
export function useBookingMutation(fn, opts = {}) {
  const qc = useQueryClient();
  return useMutation({ mutationFn: fn, ...opts, onSuccess: (...a) => { for (const k of [RES, WAIT, ['food', 'floor']]) qc.invalidateQueries({ queryKey: k }); opts.onSuccess?.(...a); } });
}

export function useSuggestedTables(params) {
  return useQuery({ queryKey: ['food', 'suggest-tables', params], queryFn: () => reservationsApi.suggest(params), enabled: !!(params?.reservedFor && params?.partySize > 0) });
}
