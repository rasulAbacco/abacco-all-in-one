import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { usersApi } from '../api/users.api.js';

export const useUsers = () => useQuery({ queryKey: ['users'], queryFn: usersApi.list });
export const useRoles = () => useQuery({ queryKey: ['roles'], queryFn: usersApi.roles, staleTime: 60_000 });

/** Any user change refreshes the list and role counts. */
export function useUserMutation(fn, opts = {}) {
  const qc = useQueryClient();
  return useMutation({ mutationFn: fn, ...opts, onSuccess: (...a) => {
    qc.invalidateQueries({ queryKey: ['users'] });
    qc.invalidateQueries({ queryKey: ['roles'] });
    opts.onSuccess?.(...a);
  } });
}
