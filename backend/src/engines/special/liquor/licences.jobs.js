import { withSystem } from '../../../shared/db/transaction.js';

const THRESHOLDS = [30, 7, 1, 0];

/** Daily: warns wholesalers about their own and their customers' licences at 30/7/1 days and on expiry. */
export async function licenceExpiryAlerts({ now = new Date() } = {}) {
  const today = new Date(`${now.toISOString().slice(0, 10)}T00:00:00.000Z`);
  return withSystem(async (tx) => {
    const soon = await tx.liquorLicence.findMany({ where: { status: 'active', expiresOn: { lte: new Date(today.getTime() + 30 * 86400000) } } });
    let sent = 0;
    for (const l of soon) {
      const days = Math.round((new Date(l.expiresOn) - today) / 86400000);
      const threshold = days <= 0 ? 0 : THRESHOLDS.find((t) => t > 0 && days === t);
      if (threshold === undefined) continue;
      const key = `${l.id}:${threshold}`;
      if (await tx.notification.findFirst({ where: { businessId: l.businessId, type: 'liquor.licence.expiry', data: { path: ['key'], equals: key } } })) continue;
      const whose = l.holderType === 'business' ? 'Your wholesale licence' : `Customer licence ${l.number}`;
      await tx.notification.create({ data: { accountId: l.accountId, businessId: l.businessId, type: 'liquor.licence.expiry', title: threshold === 0 ? `${whose} has expired` : `${whose} expires in ${threshold} day${threshold > 1 ? 's' : ''}`, body: threshold === 0 && l.holderType === 'business' ? 'Sales are blocked until the licence is renewed.' : 'Renew it to keep selling without interruption.', data: { key, licenceId: l.id, customerId: l.customerId }, channel: 'in_app', status: 'sent' } });
      sent += 1;
    }
    return { checked: soon.length, sent };
  });
}
