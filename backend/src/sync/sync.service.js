import { withTenant } from '../shared/db/transaction.js';
import { ForbiddenError } from '../shared/errors/index.js';
import { can } from '../shared/middleware/authorize.js';
import { catalogService } from '../core/catalog/catalog.service.js';
import { paymentsService } from '../core/payments/payments.service.js';
import { promotionsService } from '../core/billing/promotions.service.js';
import { checkoutBody } from '../core/orders/orders.validation.js';

/** Settings the offline POS needs (no secrets). */
const POS_SETTINGS = ['currency', 'timezone', 'requireCashSession', 'serviceChargeRate', 'maxDiscountPercent', 'receiptHeader', 'receiptFooter', 'loyalty', 'rounding', 'tipsEnabled'];
const sections = [];
/** Engines add their own offline data (e.g. food → tables) without the sync layer reading engine tables. */
export function registerSnapshotSection(engine, key, fn) { sections.push({ engine, key, fn }); }

const PULL_ENTITIES = ['product', 'category', 'customer', 'order', 'stock_movement'];

/**
 * Offline / Device Bridge sync.
 *  snapshot → full POS data set plus the change-log cursor taken BEFORE reading, so nothing is missed.
 *  pull     → change-log rows after a cursor (at-least-once; clients apply by record id + version).
 *  push     → queued offline mutations. Each runs in its own transaction and is idempotent on clientId,
 *             so a retry after a dropped connection never double-charges or double-deducts stock.
 *             Prices, tax and discounts are recomputed on the server; the client gets the server totals back.
 */
export const syncService = {
  snapshot: async (ctx) => {
    const cursor = await withTenant(ctx, async (tx) => {
      const r = await tx.changeLog.aggregate({ where: { businessId: ctx.businessId }, _max: { seq: true } });
      return Number(r._max.seq || 0);
    });
    const [catalog, methods, promotions] = await Promise.all([catalogService.posCatalog(ctx), paymentsService.methods(ctx), promotionsService.current(ctx)]);
    const extra = {};
    for (const sct of sections) if (sct.engine === ctx.engine) extra[sct.key] = await withTenant(ctx, (tx) => sct.fn(tx, ctx));
    const settings = Object.fromEntries(POS_SETTINGS.filter((k) => ctx.settings?.[k] !== undefined).map((k) => [k, ctx.settings[k]]));
    return { data: { cursor, business: { id: ctx.businessId, name: ctx.businessName, type: ctx.businessType, currency: ctx.currency, timezone: ctx.timezone }, settings, modules: ctx.modules, ...catalog.data, paymentMethods: methods.data.filter((m) => m.isActive), promotions: promotions.data, ...extra } };
  },

  pull: (ctx, { cursor, limit }) => withTenant(ctx, async (tx) => {
    const rows = await tx.changeLog.findMany({ where: { businessId: ctx.businessId, seq: { gt: BigInt(cursor) }, entity: { in: PULL_ENTITIES } }, orderBy: { seq: 'asc' }, take: limit + 1 });
    const hasMore = rows.length > limit;
    const changes = rows.slice(0, limit).map((r) => ({ seq: Number(r.seq), entity: r.entity, id: r.recordId, op: r.op, version: r.version, payload: r.payload, at: r.changedAt, fromThisDevice: !!ctx.deviceId && r.deviceId === ctx.deviceId }));
    return { data: { changes, nextCursor: changes.length ? changes.at(-1).seq : cursor, hasMore } };
  }),

  push: async (ctx, { mutations }) => {
    const results = [];
    for (const m of mutations) {
      try {
        if (m.type !== 'sale') throw Object.assign(new Error(`Unknown mutation type ${m.type}`), { code: 'UNKNOWN_MUTATION', status: 422 });
        if (!can(ctx, 'orders.order.create') || (m.payload?.payments?.length && !can(ctx, 'payments.payment.take'))) throw new ForbiddenError("You don't have permission for this action.", 'PERMISSION_DENIED');
        const parsed = checkoutBody.safeParse({ ...m.payload, clientId: m.clientId, wasOffline: true, soldAt: m.payload?.soldAt || m.createdAt });
        if (!parsed.success) throw Object.assign(new Error('Some fields are not valid.'), { code: 'VALIDATION_FAILED', status: 422, details: parsed.error.flatten() });
        const res = await paymentsService.checkout(ctx, parsed.data);
        const order = res.data.order;
        results.push({ clientId: m.clientId, status: res.replay ? 'duplicate' : 'applied', orderId: order.id, number: order.number, totalCents: order.totalCents, paidCents: order.paidCents, orderStatus: order.status, clientTotalCents: m.payload?.clientTotalCents ?? null, priceChanged: m.payload?.clientTotalCents !== undefined && m.payload.clientTotalCents !== order.totalCents });
      } catch (err) {
        results.push({ clientId: m.clientId, status: 'rejected', error: { code: err.code || 'ERROR', message: err.status && err.status < 500 ? err.message : 'Server error while applying this sale.', details: err.details } });
      }
    }
    return { data: { results, applied: results.filter((r) => r.status === 'applied').length, duplicates: results.filter((r) => r.status === 'duplicate').length, rejected: results.filter((r) => r.status === 'rejected').length } };
  },
};
