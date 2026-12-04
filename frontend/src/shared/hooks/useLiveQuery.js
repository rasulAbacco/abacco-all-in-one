import { useQueryClient } from '@tanstack/react-query';
import { useBusinessEvents } from './useSocket.js';

/** Refetches the given query keys whenever a matching realtime event arrives (outbox → Socket.IO). */
export function useLiveInvalidate(eventPrefixes, queryKeys) {
  const qc = useQueryClient();
  useBusinessEvents(() => { for (const k of queryKeys) qc.invalidateQueries({ queryKey: k }); }, eventPrefixes);
}
