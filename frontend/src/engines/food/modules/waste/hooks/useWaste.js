import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { wasteApi } from '../api/waste.api.js';

export const useWaste = (range) => useQuery({ queryKey: ['food', 'waste', range], queryFn: () => wasteApi.list(range) });
export function useLogWaste(opts = {}) {
  const qc = useQueryClient();
  return useMutation({ mutationFn: wasteApi.log, ...opts, onSuccess: (...a) => { qc.invalidateQueries({ queryKey: ['food', 'waste'] }); qc.invalidateQueries({ queryKey: ['inventory'] }); opts.onSuccess?.(...a); } });
}
