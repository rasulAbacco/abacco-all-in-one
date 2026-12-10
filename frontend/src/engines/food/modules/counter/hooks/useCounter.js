import { useQuery } from '@tanstack/react-query';
import { counterApi } from '../api/counter.api.js';

const K = ['food', 'counter'];

/** Pickup board and hand-over: the shared pickup screen module (also used by Restaurant and Pub & bar takeaway). */
export { usePickupBoard, useCollected } from '../../pickup/hooks/usePickup.js';
export const useUsual = (customerId, enabled = true) => useQuery({ queryKey: [...K, 'usual', customerId], queryFn: () => counterApi.usual(customerId), enabled: !!customerId && enabled, staleTime: 60_000 });
export const useStamps = (customerId) => useQuery({ queryKey: [...K, 'stamps', customerId], queryFn: () => counterApi.stamps(customerId), enabled: !!customerId });
export const useCafeReport = (range) => useQuery({ queryKey: [...K, 'report', range], queryFn: () => counterApi.report(range) });
