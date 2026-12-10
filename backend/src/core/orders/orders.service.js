import { withTenant } from '../../shared/db/transaction.js';
import { BusinessRuleError, ConflictError, NotFoundError } from '../../shared/errors/index.js';
import { emitEvent, logChange } from '../../shared/events/outbox.js';
import { nextNumber } from '../../shared/utils/numbers.js';
import { writeAudit } from '../audit/audit.service.js';
import { requirePermissionOrOverride } from '../roles-permissions/overrides.service.js';
import { ordersRepository as repo } from './orders.repository.js';
import { buildLines, enforceDiscountLimit, repriceOrder, serviceChargeFor } from './orders.pricing.js';
import { runOrderHooks } from './orders.hooks.js';
import { usableCoupon } from '../billing/promotions.service.js';

export const EDITABLE = ['OPEN', 'HELD'];
export const PAYABLE = ['OPEN', 'HELD', 'PARTIALLY_PAID'];

export function assertStatus(order, allowed, action = 'change') {
  if (!allowed.includes(order.status)) throw new BusinessRuleError(`This bill is ${order.status.toLowerCase().replace('_', ' ')} and cannot ${action}.`, 'ORDER_LOCKED', { status: order.status });
}

function assertVersion(order, version) {
  if (version !== undefined && version !== order.version) throw new ConflictError('This bill was changed on another device. Reload and try again.', 'VERSION_CONFLICT', { current: order.version });
}

async function resolveCustomer(tx, ctx, customerId) {
  if (!customerId) return null;
  const c = await repo.customer(tx, ctx, customerId);
  if (!c) throw new NotFoundError('Customer');
  return c;
}

/** A coupon typed at the till must actually apply (minimum spend met), otherwise say why. */
export function assertCouponCounts(order) {
  const c = (order.promotions || []).find((p) => p.kind === 'coupon');
  if (c && !c.savingsCents) throw new BusinessRuleError(c.note || `Coupon ${c.code} does not apply to this bill.`, 'COUPON_MIN_SPEND');
}

/** Inserts priced lines (no totals yet — call repriceOrder after). */
export async function insertLines(tx, ctx, order, inputLines, { send = false } = {}) {
  const built = await buildLines(tx, ctx, inputLines);
  await runOrderHooks('priceLines', ctx, tx, ctx, order, built);
  const now = new Date();
  const created = [];
  for (const l of built) {
    const { taxRates, ageRestricted, kitchenName, ...data } = l;
    created.push(await repo.createLine(tx, ctx, order.id, {
      ...data, taxRates, lineSubtotalCents: 0, netCents: 0, totalCents: 0,
      ...(send ? { sentAt: now, kitchenStatus: 'sent' } : {}),
    }));
    created.at(-1).meta = { ageRestricted, kitchenName };
  }
  await runOrderHooks('afterLinesAdded', ctx, tx, ctx, order, created, { send });
  if (send) await runOrderHooks('afterSend', ctx, tx, ctx, order, created);
  return created;
}

/** Creates an order inside an existing transaction. Idempotent on clientId (offline replays). */
export async function createOrderTx(tx, ctx, input) {
  if (input.clientId) {
    const existing = await repo.byClientId(tx, ctx, input.clientId);
    if (existing) return { order: existing, replay: true };
  }
  await runOrderHooks('beforeCreate', ctx, tx, ctx, input);
  const customer = await resolveCustomer(tx, ctx, input.customerId);
  const number = await nextNumber(tx, ctx.businessId, 'order', ctx.settings?.orderPrefix || 'ORD');
  const order = await repo.create(tx, ctx, {
    number, clientId: input.clientId, deviceId: ctx.deviceId || null, orderType: input.orderType, channel: input.channel, status: input.holdLabel ? 'HELD' : 'OPEN',
    tableId: input.tableId, guests: input.guests, registerId: input.registerId, customerId: customer?.id ?? null,
    customerName: input.customerName ?? customer?.name ?? null, customerPhone: input.customerPhone ?? customer?.phone ?? null,
    serverId: ctx.userId, createdById: ctx.userId, deliveryChannelId: input.deliveryChannelId, externalRef: input.externalRef, holdLabel: input.holdLabel,
    notes: input.notes, currency: ctx.currency || 'USD', pricesIncludeTax: !!ctx.settings?.pricesIncludeTax,
    serviceChargeRate: serviceChargeFor(ctx, input.orderType, input.serviceChargeRate), extraChargesCents: input.extraChargesCents || 0,
    billDiscountType: input.billDiscount?.type ?? null, billDiscountValue: input.billDiscount?.value ?? null, discountReason: input.billDiscount?.reason ?? null,
    wasOffline: !!input.wasOffline, meta: input.meta || {},
  });
  await runOrderHooks('afterCreate', ctx, tx, ctx, order, input);
  if (input.lines?.length) await insertLines(tx, ctx, order, input.lines, { send: input.sendToKitchen });
  if (input.couponCode) {
    const c = await usableCoupon(tx, ctx, input.couponCode, { orderId: order.id });
    await repo.update(tx, ctx, order.id, { couponId: c.id, couponCode: c.code });
  }
  const priced = await repriceOrder(tx, ctx, order.id, { checkDiscount: !!input.billDiscount });
  assertCouponCounts(priced);
  await logChange(tx, ctx, 'order', order.id, 'insert', { number });
  await emitEvent(tx, ctx, 'order.created', { orderId: order.id, number, orderType: order.orderType, tableId: order.tableId });
  return { order: await repo.get(tx, ctx, order.id), replay: false };
}

/**
 * Sends the order's unsent active lines (all, or `lineIds`) to the kitchen inside an existing transaction.
 * Returns the lines sent (empty when nothing was waiting). Used by send and by engines (e.g. kiosk orders fired on payment).
 */
export async function sendLinesTx(tx, ctx, order, lineIds) {
  const lines = order.lines || (await repo.get(tx, ctx, order.id)).lines;
  const pending = lines.filter((l) => l.status === 'ACTIVE' && !l.sentAt && (!lineIds || lineIds.includes(l.id)));
  if (!pending.length) return [];
  const now = new Date();
  for (const l of pending) await repo.updateLine(tx, ctx, l.id, { sentAt: now, kitchenStatus: 'sent' });
  await runOrderHooks('afterSend', ctx, tx, ctx, order, pending);
  await emitEvent(tx, ctx, 'order.sent', { orderId: order.id, lineIds: pending.map((l) => l.id) });
  return pending;
}

/** Split by items inside an existing transaction (used by split and by engines, e.g. split by seat). */
export async function splitOrderTx(tx, ctx, id, lineIds) {
  const order = await repo.getForUpdate(tx, ctx, id);
  assertStatus(order, EDITABLE, 'be split');
  const active = order.lines.filter((l) => l.status === 'ACTIVE');
  const moving = active.filter((l) => lineIds.includes(l.id));
  if (moving.length !== lineIds.length) throw new NotFoundError('Order line');
  if (moving.length === active.length) throw new BusinessRuleError('Leave at least one item on the original bill.', 'SPLIT_ALL');
  const number = await nextNumber(tx, ctx.businessId, 'order', ctx.settings?.orderPrefix || 'ORD');
  const child = await repo.create(tx, ctx, {
    number, orderType: order.orderType, channel: order.channel, status: 'OPEN', tableId: order.tableId, guests: null, registerId: order.registerId,
    customerId: order.customerId, customerName: order.customerName, customerPhone: order.customerPhone, serverId: order.serverId, createdById: ctx.userId,
    currency: order.currency, pricesIncludeTax: order.pricesIncludeTax, serviceChargeRate: order.serviceChargeRate, parentOrderId: order.id,
    billDiscountType: order.billDiscountType === 'percent' ? 'percent' : null, billDiscountValue: order.billDiscountType === 'percent' ? order.billDiscountValue : null,
  });
  await repo.moveLines(tx, ctx, lineIds, child.id);
  await repriceOrder(tx, ctx, id);
  await repriceOrder(tx, ctx, child.id);
  await runOrderHooks('afterSplit', ctx, tx, ctx, order, child, lineIds);
  await writeAudit(tx, ctx, 'order.split', { entity: 'order', entityId: id, meta: { childId: child.id, lineIds } });
  await emitEvent(tx, ctx, 'order.updated', { orderId: id, tableId: order.tableId });
  return { original: await repo.get(tx, ctx, id), split: await repo.get(tx, ctx, child.id) };
}

async function mutate(ctx, id, fn, { statuses = EDITABLE, action } = {}) {
  return withTenant(ctx, async (tx) => {
    const order = await repo.getForUpdate(tx, ctx, id);
    assertStatus(order, statuses, action);
    await fn(tx, order);
    await logChange(tx, ctx, 'order', id, 'update', {});
    await emitEvent(tx, ctx, 'order.updated', { orderId: id, tableId: order.tableId });
    return { data: await repo.get(tx, ctx, id) };
  });
}

/**
 * Order records for other sales features (payments) that must read/lock/update an order inside their own
 * transaction. Exposed here so no feature imports the orders repository directly.
 */
export const orderRecords = {
  get: (tx, ctx, id) => repo.get(tx, ctx, id),
  getForUpdate: (tx, ctx, id) => repo.getForUpdate(tx, ctx, id),
  update: (tx, ctx, id, data) => repo.update(tx, ctx, id, data),
  /** Move lines to another open bill (engines: move items between tables). Call reprice on both bills after. */
  moveLines: (tx, ctx, lineIds, toOrderId) => repo.moveLines(tx, ctx, lineIds, toOrderId),
  reprice: (tx, ctx, id) => repriceOrder(tx, ctx, id),
  /** Re-prices every open, unpaid bill (after a tax rate or group change, so running bills show the new tax). */
  repriceOpen: async (tx, ctx) => {
    const ids = await repo.openUnpaidIds(tx, ctx);
    for (const id of ids) await repriceOrder(tx, ctx, id);
    return ids.length;
  },
};

export const ordersService = {
  list: (ctx, q) => withTenant(ctx, (tx) => repo.list(tx, ctx, q)),
  get: (ctx, id) => withTenant(ctx, async (tx) => {
    const o = await repo.get(tx, ctx, id);
    if (!o) throw new NotFoundError('Order');
    return { data: o };
  }),
  create: (ctx, input) => withTenant(ctx, async (tx) => {
    const { order, replay } = await createOrderTx(tx, ctx, input);
    return { data: order, replay };
  }),

  update: (ctx, id, input) => mutate(ctx, id, async (tx, order) => {
    assertVersion(order, input.version);
    const { version, customerId, ...rest } = input;
    const data = { ...rest };
    if (customerId !== undefined) {
      const c = await resolveCustomer(tx, ctx, customerId);
      Object.assign(data, { customerId: c?.id ?? null, customerName: rest.customerName ?? c?.name ?? null, customerPhone: rest.customerPhone ?? c?.phone ?? null });
    }
    if (input.orderType && input.serviceChargeRate === undefined) data.serviceChargeRate = serviceChargeFor(ctx, input.orderType);
    await repo.update(tx, ctx, id, data);
    await repriceOrder(tx, ctx, id);
  }, { statuses: PAYABLE }),

  addLines: (ctx, id, { lines, sendToKitchen }) => mutate(ctx, id, async (tx, order) => {
    await insertLines(tx, ctx, order, lines, { send: sendToKitchen });
    await repriceOrder(tx, ctx, id);
  }, { statuses: PAYABLE, action: 'take new items' }),

  updateLine: (ctx, id, lineId, input) => mutate(ctx, id, async (tx, order) => {
    const line = order.lines.find((l) => l.id === lineId && l.status === 'ACTIVE');
    if (!line) throw new NotFoundError('Order line');
    if (line.sentAt && input.quantity !== undefined && input.quantity !== Number(line.quantity)) {
      throw new BusinessRuleError('This item was already sent to the kitchen. Void it or add a new line instead.', 'LINE_SENT');
    }
    if (line.compReason && input.discountPercent !== undefined) throw new BusinessRuleError('Remove the comp before changing the discount.', 'LINE_COMPED');
    if (input.discountPercent !== undefined && input.discountPercent !== Number(line.discountPercent)) {
      enforceDiscountLimit(ctx, input.discountPercent, { scope: 'line', lineId });
    }
    if (input.quantity !== undefined && !line.soldByWeight && line.unit === 'each' && !Number.isInteger(input.quantity)) throw new BusinessRuleError(`${line.name} is sold in whole units.`, 'QTY_NOT_WHOLE');
    await repo.updateLine(tx, ctx, lineId, input);
    await repriceOrder(tx, ctx, id);
  }),

  voidLine: (ctx, id, lineId, { reason }) => mutate(ctx, id, async (tx, order) => {
    const line = order.lines.find((l) => l.id === lineId && l.status === 'ACTIVE');
    if (!line) throw new NotFoundError('Order line');
    const { approvedBy } = line.sentAt ? requirePermissionOrOverride(ctx, 'orders.line.void', { lineId, name: line.name }) : { approvedBy: ctx.userId };
    await repo.updateLine(tx, ctx, lineId, { status: 'VOIDED', voidReason: reason, voidedById: approvedBy, kitchenStatus: line.sentAt ? 'cancelled' : line.kitchenStatus });
    await repriceOrder(tx, ctx, id);
    await runOrderHooks('afterLineVoid', ctx, tx, ctx, order, line);
    if (line.sentAt) {
      await writeAudit(tx, ctx, 'order.line.voided', { entity: 'order', entityId: id, before: { line: line.name, quantity: Number(line.quantity), totalCents: line.totalCents }, meta: { reason, approvedBy } });
    }
    if (order.paidCents > 0) {
      const fresh = await repo.get(tx, ctx, id);
      if (fresh.totalCents < fresh.paidCents) throw new BusinessRuleError('The bill total cannot go below what has been paid. Void a payment first.', 'BELOW_PAID');
    }
  }, { statuses: PAYABLE }),

  /**
   * Comp (on the house): the line stays on the bill and on the kitchen ticket at 100% off, with a reason.
   * Needs orders.line.comp or a manager override; always audited. Reported separately from voids and discounts.
   */
  compLine: (ctx, id, lineId, { reason }) => mutate(ctx, id, async (tx, order) => {
    const line = order.lines.find((l) => l.id === lineId && l.status === 'ACTIVE');
    if (!line) throw new NotFoundError('Order line');
    if (line.compReason) throw new BusinessRuleError(`${line.name} is already comped.`, 'LINE_COMPED');
    const { approvedBy } = requirePermissionOrOverride(ctx, 'orders.line.comp', { lineId, name: line.name });
    await repo.updateLine(tx, ctx, lineId, { discountPercent: 100, compReason: reason, compedById: approvedBy });
    await repriceOrder(tx, ctx, id);
    await writeAudit(tx, ctx, 'order.line.comped', { entity: 'order', entityId: id, before: { line: line.name, quantity: Number(line.quantity), totalCents: line.totalCents }, meta: { reason, approvedBy } });
    if (order.paidCents > 0) {
      const fresh = await repo.get(tx, ctx, id);
      if (fresh.totalCents < fresh.paidCents) throw new BusinessRuleError('The bill total cannot go below what has been paid. Void a payment first.', 'BELOW_PAID');
    }
  }, { statuses: PAYABLE }),

  uncompLine: (ctx, id, lineId) => mutate(ctx, id, async (tx, order) => {
    const line = order.lines.find((l) => l.id === lineId && l.status === 'ACTIVE');
    if (!line?.compReason) throw new NotFoundError('Comped line');
    requirePermissionOrOverride(ctx, 'orders.line.comp', { lineId, name: line.name });
    await repo.updateLine(tx, ctx, lineId, { discountPercent: 0, compReason: null, compedById: null });
    await repriceOrder(tx, ctx, id);
    await writeAudit(tx, ctx, 'order.line.uncomped', { entity: 'order', entityId: id, meta: { line: line.name, reason: line.compReason } });
  }, { statuses: PAYABLE }),

  discount: (ctx, id, { discount }) => mutate(ctx, id, async (tx, order) => {
    await repo.update(tx, ctx, id, { billDiscountType: discount?.type ?? null, billDiscountValue: discount?.value ?? null, discountReason: discount?.reason ?? null });
    await repriceOrder(tx, ctx, id, { checkDiscount: true });
    await writeAudit(tx, ctx, 'order.discount.applied', { entity: 'order', entityId: id, before: { type: order.billDiscountType, value: order.billDiscountValue }, after: discount });
  }, { statuses: PAYABLE }),

  /** Apply (code) or take off (null) a store coupon; replaces a manual bill discount. */
  coupon: (ctx, id, { code }) => mutate(ctx, id, async (tx, order) => {
    if (!code) {
      await repo.update(tx, ctx, id, { couponId: null, couponCode: null });
      await repriceOrder(tx, ctx, id);
      return;
    }
    const c = await usableCoupon(tx, ctx, code, { orderId: id });
    await repo.update(tx, ctx, id, { couponId: c.id, couponCode: c.code, billDiscountType: null, billDiscountValue: null, discountReason: null });
    assertCouponCounts(await repriceOrder(tx, ctx, id));
    await writeAudit(tx, ctx, 'order.coupon.applied', { entity: 'order', entityId: id, after: { code: c.code }, before: { type: order.billDiscountType, value: order.billDiscountValue } });
  }, { statuses: PAYABLE }),

  send: (ctx, id, { lineIds }) => mutate(ctx, id, async (tx, order) => {
    if (!(await sendLinesTx(tx, ctx, order, lineIds)).length) throw new BusinessRuleError('Nothing new to send.', 'NOTHING_TO_SEND');
  }, { statuses: PAYABLE }),

  hold: (ctx, id, { label }) => mutate(ctx, id, async (tx, order) => {
    if (!order.lines.some((l) => l.status === 'ACTIVE')) throw new BusinessRuleError('Add items before holding the bill.', 'EMPTY_ORDER');
    await repo.update(tx, ctx, id, { status: 'HELD', holdLabel: label || order.holdLabel || order.number, version: { increment: 1 } });
  }, { statuses: ['OPEN'] }),

  resume: (ctx, id) => mutate(ctx, id, async (tx) => {
    await repo.update(tx, ctx, id, { status: 'OPEN', version: { increment: 1 } });
  }, { statuses: ['HELD'] }),

  void: (ctx, id, { reason }) => withTenant(ctx, async (tx) => {
    const order = await repo.getForUpdate(tx, ctx, id);
    assertStatus(order, EDITABLE, 'be voided');
    if (order.paidCents > 0) throw new BusinessRuleError('This bill has payments. Void the payments first, or refund it after closing.', 'ORDER_HAS_PAYMENTS');
    const hasSent = order.lines.some((l) => l.status === 'ACTIVE' && l.sentAt);
    const { approvedBy } = hasSent || order.totalCents > 0 ? requirePermissionOrOverride(ctx, 'orders.order.void', { orderId: id, number: order.number }) : { approvedBy: ctx.userId };
    const voided = await repo.update(tx, ctx, id, { status: 'VOIDED', voidedAt: new Date(), voidedById: approvedBy, voidReason: reason, closedAt: new Date(), version: { increment: 1 } });
    await runOrderHooks('afterVoid', ctx, tx, ctx, { ...voided, lines: order.lines });
    await writeAudit(tx, ctx, 'order.voided', { entity: 'order', entityId: id, before: { number: order.number, totalCents: order.totalCents, lines: order.lines.length }, meta: { reason, approvedBy } });
    await emitEvent(tx, ctx, 'order.voided', { orderId: id, tableId: order.tableId });
    await logChange(tx, ctx, 'order', id, 'update', { status: 'VOIDED' });
    return { data: await repo.get(tx, ctx, id) };
  }),

  /** Split by items: selected lines move to a new bill (same table/customer). */
  split: (ctx, id, { lineIds }) => withTenant(ctx, async (tx) => ({ data: await splitOrderTx(tx, ctx, id, lineIds) })),

  /** Merge other open bills into this one (e.g. joined tables). */
  merge: (ctx, id, { sourceOrderIds }) => withTenant(ctx, async (tx) => {
    if (sourceOrderIds.includes(id)) throw new BusinessRuleError('A bill cannot be merged into itself.', 'MERGE_SELF');
    const target = await repo.getForUpdate(tx, ctx, id);
    assertStatus(target, EDITABLE, 'take merged items');
    const sources = [];
    for (const sid of sourceOrderIds) {
      const s = await repo.getForUpdate(tx, ctx, sid);
      assertStatus(s, EDITABLE, 'be merged');
      if (s.paidCents > 0) throw new BusinessRuleError(`${s.number} has payments and cannot be merged.`, 'ORDER_HAS_PAYMENTS');
      await repo.moveLines(tx, ctx, s.lines.map((l) => l.id), id);
      await repo.update(tx, ctx, sid, { status: 'MERGED', mergedIntoId: id, closedAt: new Date(), subtotalCents: 0, totalCents: 0, taxCents: 0, version: { increment: 1 } });
      sources.push(s);
    }
    await repriceOrder(tx, ctx, id);
    await runOrderHooks('afterMerge', ctx, tx, ctx, target, sources);
    await writeAudit(tx, ctx, 'order.merged', { entity: 'order', entityId: id, meta: { sources: sources.map((s) => s.number) } });
    await emitEvent(tx, ctx, 'order.updated', { orderId: id, tableId: target.tableId });
    return { data: await repo.get(tx, ctx, id) };
  }),
};
