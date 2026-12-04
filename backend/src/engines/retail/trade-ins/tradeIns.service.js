import { withTenant } from '../../../shared/db/transaction.js';
import { NotFoundError } from '../../../shared/errors/index.js';
import { nextNumber } from '../../../shared/utils/numbers.js';
import { writeAudit } from '../../../core/audit/audit.service.js';
import { applyStockMovement } from '../../../core/inventory/inventory.service.js';
import { giftCardCredit, newCreditCode } from '../../../core/payments/payments.service.js';
import { requirePermissionOrOverride } from '../../../core/roles-permissions/overrides.service.js';

/** Trade-ins (sports gear): issue store credit; optionally add the item to stock as a used product. */
export const tradeInsService = {
  list: (ctx) => withTenant(ctx, async (tx) => ({ data: await tx.retailTradeIn.findMany({ where: { businessId: ctx.businessId }, orderBy: { createdAt: 'desc' }, take: 200 }) })),
  accept: (ctx, { customerId, itemDescription, condition, creditCents, productId, resalePriceCents }) => withTenant(ctx, async (tx) => {
    if (creditCents > 50000) requirePermissionOrOverride(ctx, 'orders.refund.create', { creditCents });
    if (customerId && !(await tx.customer.findFirst({ where: { id: customerId, businessId: ctx.businessId } }))) throw new NotFoundError('Customer');
    const number = await nextNumber(tx, ctx.businessId, 'trade_in', 'TI');
    let stockProductId = productId || null;
    if (!stockProductId && resalePriceCents) {
      stockProductId = (await tx.product.create({ data: { accountId: ctx.accountId, businessId: ctx.businessId, kind: 'GOODS', name: `Used: ${itemDescription}`.slice(0, 160), priceCents: resalePriceCents, costCents: creditCents, sku: number, attributes: { condition, tradeIn: number } } })).id;
    }
    const t = await tx.retailTradeIn.create({ data: { accountId: ctx.accountId, businessId: ctx.businessId, number, customerId, itemDescription, condition, creditCents, productId: stockProductId, createdById: ctx.userId } });
    if (stockProductId) await applyStockMovement(tx, ctx, { productId: stockProductId, quantity: 1, type: 'trade_in', reason: number, refType: 'trade_in', refId: t.id, unitCostCents: creditCents });
    const code = newCreditCode();
    await giftCardCredit(tx, ctx, { code, amount: creditCents, refType: 'trade_in', refId: t.id, customerId });
    await writeAudit(tx, ctx, 'trade_in.accepted', { entity: 'trade_in', entityId: t.id, after: { number, creditCents, condition } });
    return { data: { ...t, creditCode: code } };
  }),
};
