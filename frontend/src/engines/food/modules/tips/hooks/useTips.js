import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { tipsApi } from '../api/tips.api.js';

export const useTipSummary = (range) => useQuery({ queryKey: ['food', 'tips', 'summary', range], queryFn: () => tipsApi.summary(range) });
export const useTipPool = (q, enabled = true) => useQuery({ queryKey: ['food', 'tips', 'pool', q], queryFn: () => tipsApi.pool(q), enabled });
export const useTipDistributions = () => useQuery({ queryKey: ['food', 'tips', 'distributions'], queryFn: tipsApi.distributions });
export const useTipDistribution = (id) => useQuery({ queryKey: ['food', 'tips', 'distributions', id], queryFn: () => tipsApi.distribution(id), enabled: !!id });
export function useDistributeTips(opts = {}) {
  const qc = useQueryClient();
  return useMutation({ mutationFn: tipsApi.distribute, ...opts, onSuccess: (...a) => { qc.invalidateQueries({ queryKey: ['food', 'tips'] }); opts.onSuccess?.(...a); } });
}
