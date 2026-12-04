import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { deliveryApi } from '../api/delivery.api.js';

export const useChannels = () => useQuery({ queryKey: ['food', 'delivery', 'channels'], queryFn: deliveryApi.channels });
export const useDeliveryReport = (range) => useQuery({ queryKey: ['food', 'delivery', 'report', range], queryFn: () => deliveryApi.report(range) });
export function useChannelMutation(fn, opts = {}) {
  const qc = useQueryClient();
  return useMutation({ mutationFn: fn, ...opts, onSuccess: (...a) => { qc.invalidateQueries({ queryKey: ['food', 'delivery'] }); opts.onSuccess?.(...a); } });
}
