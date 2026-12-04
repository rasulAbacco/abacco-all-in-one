import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { foodSafetyApi } from '../api/foodSafety.api.js';

export const useSafetyLog = (q) => useQuery({ queryKey: ['food', 'safety', q], queryFn: () => foodSafetyApi.list(q) });
export function useLogCheck(opts = {}) {
  const qc = useQueryClient();
  return useMutation({ mutationFn: foodSafetyApi.log, ...opts, onSuccess: (...a) => { qc.invalidateQueries({ queryKey: ['food', 'safety'] }); opts.onSuccess?.(...a); } });
}
