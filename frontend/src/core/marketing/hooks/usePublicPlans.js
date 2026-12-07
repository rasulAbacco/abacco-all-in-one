import { useQuery } from '@tanstack/react-query';
import { SEED_PLANS } from '../../../shared/config/plans.js';
import { marketingApi } from '../api/marketing.api.js';

/** Fallback when the API is unreachable: the seeded prices (synced from the backend), public plans only. */
export const FALLBACK_PLANS = SEED_PLANS.filter((p) => p.visibility !== 'custom');

/** Live plan list (Platform Admin edits prices), falling back to the seeded list. */
export function usePublicPlans() {
  const q = useQuery({ queryKey: ['public', 'plans'], queryFn: marketingApi.plans, staleTime: 5 * 60 * 1000, retry: 1 });
  const plans = q.data?.length ? q.data : FALLBACK_PLANS;
  return { plans, isLoading: q.isLoading, isLive: !!q.data?.length };
}
