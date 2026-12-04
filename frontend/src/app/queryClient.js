import { QueryClient } from '@tanstack/react-query';

/**
 * One TanStack Query client for the tenant app. Server state (orders, tables, tickets …) lives here; local UI
 * state lives in Zustand stores (src/store). Errors with 4xx status are not retried (they will not succeed).
 */
export const queryClient = new QueryClient({
  defaultOptions: {
    queries: {
      staleTime: 15_000,
      refetchOnWindowFocus: true,
      retry: (count, err) => !(err?.status >= 400 && err?.status < 500) && count < 2,
    },
    mutations: { retry: false },
  },
});
