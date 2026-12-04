import { withTenant } from '../../../shared/db/transaction.js';
import { BusinessRuleError, NotFoundError } from '../../../shared/errors/index.js';
import { writeAudit } from '../../../core/audit/audit.service.js';
import { todayIn } from '../../../shared/utils/dates.js';

const today = (ctx) => new Date(`${todayIn(ctx.timezone || 'UTC')}T00:00:00.000Z`);
const valid = (ctx) => ({ status: 'active', expiresOn: { gte: today(ctx) } });

/**
 * Wholesale alcohol may only be sold while the wholesaler's own licence is valid, and only to a customer
 * holding a valid (active, unexpired) retail/on-premise licence. Runs as an order hook, so every sale path
 * (POS, delivery, imports) is covered.
 */
export async function assertLicensedSale(tx, ctx, customerId) {
  if (!ctx.modules?.includes('liquorLicences')) return;
  const own = await tx.liquorLicence.findFirst({ where: { businessId: ctx.businessId, holderType: 'business', ...valid(ctx) } });
  if (!own) throw new BusinessRuleError('Your wholesale licence is missing or expired. Sales are blocked until it is renewed.', 'BUSINESS_LICENCE_INVALID');
  if (!customerId) throw new BusinessRuleError('Choose the licensed customer for this sale.', 'CUSTOMER_REQUIRED');
  const lic = await tx.liquorLicence.findFirst({ where: { businessId: ctx.businessId, holderType: 'customer', customerId, ...valid(ctx) } });
  if (!lic) throw new BusinessRuleError("This customer's liquor licence is missing, suspended or expired.", 'CUSTOMER_LICENCE_INVALID', { customerId });
}

const withDays = (ctx, l) => ({ ...l, daysToExpiry: Math.round((new Date(l.expiresOn) - today(ctx)) / 86400000), isValid: l.status === 'active' && new Date(l.expiresOn) >= today(ctx) });

export const licencesService = {
  list: (ctx, { customerId, expiringWithinDays }) => withTenant(ctx, async (tx) => {
    const where = { businessId: ctx.businessId, ...(customerId ? { customerId } : {}) };
    if (expiringWithinDays !== undefined) where.expiresOn = { lte: new Date(today(ctx).getTime() + expiringWithinDays * 86400000) };
    const rows = await tx.liquorLicence.findMany({ where, orderBy: { expiresOn: 'asc' }, take: 500 });
    return { data: rows.map((l) => withDays(ctx, l)) };
  }),
  create: (ctx, input) => withTenant(ctx, async (tx) => {
    if (input.holderType === 'customer') {
      if (!input.customerId) throw new BusinessRuleError('Customer licences need a customer.', 'CUSTOMER_REQUIRED');
      if (!(await tx.customer.findFirst({ where: { id: input.customerId, businessId: ctx.businessId } }))) throw new NotFoundError('Customer');
    } else input.customerId = null;
    const l = await tx.liquorLicence.create({ data: { ...input, expiresOn: new Date(`${input.expiresOn}T00:00:00.000Z`), accountId: ctx.accountId, businessId: ctx.businessId } });
    await writeAudit(tx, ctx, 'liquor.licence.created', { entity: 'liquor_licence', entityId: l.id, after: { holderType: l.holderType, number: l.number, expiresOn: input.expiresOn } });
    return { data: withDays(ctx, l) };
  }),
  update: (ctx, id, input) => withTenant(ctx, async (tx) => {
    const l = await tx.liquorLicence.findFirst({ where: { id, businessId: ctx.businessId } });
    if (!l) throw new NotFoundError('Licence');
    const out = await tx.liquorLicence.update({ where: { id }, data: { ...input, ...(input.expiresOn ? { expiresOn: new Date(`${input.expiresOn}T00:00:00.000Z`) } : {}) } });
    await writeAudit(tx, ctx, 'liquor.licence.updated', { entity: 'liquor_licence', entityId: id, before: { status: l.status, expiresOn: l.expiresOn }, after: input });
    return { data: withDays(ctx, out) };
  }),
};
