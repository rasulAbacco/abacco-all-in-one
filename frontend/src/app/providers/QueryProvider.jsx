import { useEffect, useRef } from 'react';
import { QueryClientProvider, useQueryClient } from '@tanstack/react-query';
import { useAuth } from '../../shared/auth/AuthContext.jsx';
import { queryClient } from '../queryClient.js';
import { useRestaurantPosStore } from '../../store/restaurantPos.store.js';

export function QueryProvider({ children, client = queryClient }) {
  return <QueryClientProvider client={client}>{children}</QueryClientProvider>;
}

/**
 * Query keys are not tenant-prefixed, so the cache is dropped whenever the signed-in user or the selected
 * business changes after someone was signed in (sign-out, switch business), and so is the POS draft. One business's data is never shown in another's screens.
 */
export function TenantCacheGuard({ children }) {
  const { user, ent } = useAuth();
  const qc = useQueryClient();
  const scope = `${user?.id || ''}:${ent?.businessId || ''}`;
  const last = useRef(scope);
  useEffect(() => {
    if (last.current === scope) return;
    const hadUser = !!last.current.split(':')[0];
    last.current = scope;
    // Page load / first sign-in: nothing from another tenant can be cached yet, and the POS keeps its deep link.
    if (!hadUser) return;
    // resetQueries (not clear): drops every cached result but keeps the query objects, so screens that are
    // already mounted refetch for the new scope instead of hanging on a spinner (clear() detached them).
    qc.resetQueries();
    useRestaurantPosStore.getState().reset();
  }, [scope, qc]);
  return children;
}
