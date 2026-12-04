import { withSystem } from '../../shared/db/transaction.js';
import { billingService } from './billing.service.js';

/** Nightly: repairs any health payment missing from Main DB revenue (two-database commit gap). */
export async function reconcileHealthRevenue() {
  const businesses = await withSystem((tx) => tx.business.findMany({ where: { engine: 'health', isActive: true }, select: { id: true, accountId: true, timezone: true } }));
  let repaired = 0;
  for (const b of businesses) {
    const r = await billingService.reconcileRevenue({ businessId: b.id, accountId: b.accountId, timezone: b.timezone, userId: null }, { days: 3 });
    repaired += r.data.repaired;
  }
  return { businesses: businesses.length, repaired };
}
