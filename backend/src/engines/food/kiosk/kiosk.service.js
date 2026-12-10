import QRCode from 'qrcode';
import { randomUUID } from 'node:crypto';
import { decrypt } from '../../../shared/crypto/index.js';
import { stripeTerminal } from '../../../integrations/payments/paymentAdapter.js';
import { takePaymentsTx } from '../../../core/payments/payments.service.js';
import { env } from '../../../shared/config/env.js';
import { withTenant } from '../../../shared/db/transaction.js';
import { BusinessRuleError, ConflictError, ForbiddenError, IntegrationError, NotFoundError } from '../../../shared/errors/index.js';
import { emitEvent, logChange } from '../../../shared/events/outbox.js';
import { writeAudit } from '../../../core/audit/audit.service.js';
import { catalogService } from '../../../core/catalog/catalog.service.js';
import { promotionsService } from '../../../core/billing/promotions.service.js';
import { signDeviceToken } from '../../../core/devices/devices.service.js';
import { PAYABLE, createOrderTx, insertLines, orderRecords, sendLinesTx } from '../../../core/orders/orders.service.js';
import { bumpKioskQrVersion, getFoodSettings } from '../settings/settings.service.js';
import { menuService } from '../menu/menu.service.js';
import { getTableTx, tablesService } from '../tables/tables.service.js';
import { kitchenStatusForOrders } from '../kitchen/kitchen.service.js';
import { signOrderToken, signTableCode, verifyOrderToken } from './kiosk.tokens.js';
import { kioskRepository as repo } from './kiosk.repository.js';

/** What a guest can order on a self-order screen: prepared food, combos and packaged drinks (no weighed or age-checked items). */
const SELLABLE = ['MENU_ITEM', 'BUNDLE', 'GOODS'];
export const SELF_ORDER_CHANNELS = ['kiosk', 'qr'];
const RENEW_DEVICE_TOKEN_DAYS = 7;
const n = (v) => (v === null || v === undefined ? null : Number(v));

/** Short number for the pickup screen and receipt ("ORD-000123" → "123"). */
export const displayNumber = (number) => {
  const digits = String(number).split('-').pop().replace(/^0+(?=\d)/, '');
  return digits.length < 3 ? digits.padStart(3, '0') : digits;
};

const kioskSettings = async (ctx) => (await withTenant(ctx, (tx) => getFoodSettings(tx, ctx))).kiosk;

/**
 * The guest menu: categories open right now, items (sold out shown, not hidden), combos with what they include, live
 * offers with their items, and featured items. Never exposes cost, stock counts, SKUs or barcodes.
 */
export async function buildGuestMenu(ctx, settings) {
  const [catalog, avail, promos] = await Promise.all([catalogService.posCatalog(ctx), menuService.availability(ctx, {}), promotionsService.current(ctx)]);
  const hidden = new Set(avail.data.hiddenCategoryIds);
  const off = new Set(avail.data.unavailable.map((u) => u.id));
  const remaining = new Map(avail.data.limits.map((l) => [l.productId, l.remaining]));
  const names = new Map(catalog.data.products.map((p) => [p.id, p.name]));
  const visible = catalog.data.products.filter((p) => SELLABLE.includes(p.kind) && !p.ageRestricted && !p.soldByWeight && p.attributes?.hideOnKiosk !== true && !(p.categoryId && hidden.has(p.categoryId)));
  const products = visible.map((p) => {
    const left = remaining.has(p.id) ? remaining.get(p.id) : null;
    const outOfStock = p.kind === 'GOODS' && p.trackStock && p.stock !== null && p.stock !== undefined && Number(p.stock) <= 0;
    return {
      id: p.id, kind: p.kind, name: p.name, description: p.description || null, categoryId: p.categoryId, imageUrl: p.imageUrl || null,
      priceCents: n(p.priceCents), unit: p.unit, taxRates: p.taxRates,
      variants: p.variants.map((v) => ({ id: v.id, name: v.name, priceCents: n(v.priceCents) })),
      modifierGroups: p.modifierGroups.map((g) => ({ ...g, modifiers: g.modifiers.map((m) => ({ ...m, priceCents: n(m.priceCents) })) })),
      includes: p.kind === 'BUNDLE' ? (p.bundleItems || []).map((b) => ({ name: names.get(b.productId) || 'Item', quantity: b.quantity })) : [],
      allergens: Array.isArray(p.attributes?.allergens) ? p.attributes.allergens : [],
      tags: Array.isArray(p.attributes?.tags) ? p.attributes.tags : [],
      soldOut: !p.isAvailable || off.has(p.id) || left === 0 || outOfStock,
      fewLeft: left !== null && left > 0 && left <= 5 ? left : null,
    };
  });
  const onMenu = new Set(products.map((p) => p.id));
  const cats = new Set(products.map((p) => p.categoryId).filter(Boolean));
  const offers = promos.data
    .filter((p) => p.status === 'live' && p.type !== 'MEMBER')
    .map((p) => ({
      id: p.id, name: p.name, type: p.type, label: p.label, isActive: true, startsAt: p.startsAt, endsAt: p.endsAt,
      productIds: (p.productIds || []).filter((id) => onMenu.has(id)), categoryIds: (p.categoryIds || []).filter((id) => cats.has(id)),
      buyQty: p.buyQty, getQty: p.getQty, percentOff: n(p.percentOff), priceCents: n(p.priceCents),
    }))
    .filter((p) => p.productIds.length || p.categoryIds.length);
  const featuredIds = (settings.featuredProductIds || []).filter((id) => onMenu.has(id));
  const quick = visible.filter((p) => p.isQuickKey).map((p) => p.id);
  return {
    categories: catalog.data.categories.filter((c) => cats.has(c.id)).map((c) => ({ id: c.id, name: c.name, icon: c.icon, color: c.color, imageUrl: c.imageUrl, sortOrder: c.sortOrder, parentId: c.parentId })),
    products,
    combos: products.filter((p) => p.kind === 'BUNDLE').map((p) => p.id),
    featured: (featuredIds.length ? featuredIds : quick).slice(0, 12),
    offers,
    openMenus: avail.data.openMenus,
  };
}

/**
 * Card at the kiosk. 'stripe' needs the business's Stripe key and a reader id on this kiosk (device settings);
 * 'test' is a simulated reader for trying the flow, never available in production.
 */
export function kioskCardMode(settings, device) {
  const mode = settings.cardPayments || 'off';
  if (mode === 'test') return env.isProd ? null : 'test';
  if (mode === 'stripe') return settings.stripeKeyEnc && device?.settings?.stripeReaderId ? 'stripe' : null;
  return null;
}

/**
 * Pay on the phone by scanning a QR on the kiosk. 'stripe': Stripe Checkout with the business's key (confirmed
 * automatically). 'upi': a UPI payment QR for the business's UPI ID (INR only; staff confirm it at the counter).
 */
export function kioskPhoneMode(settings, currency) {
  const mode = settings.phonePay || 'off';
  if (mode === 'stripe') return settings.stripeKeyEnc ? 'stripe' : null;
  if (mode === 'upi') return settings.upiId && String(currency).toUpperCase() === 'INR' ? 'upi' : null;
  return null;
}

export function kioskPaymentOptions(settings, device, currency) {
  const card = kioskCardMode(settings, device);
  const phone = kioskPhoneMode(settings, currency);
  const options = [...(card ? ['card'] : []), ...(phone ? ['phone'] : []), ...(settings.payAtCounter !== false || (!card && !phone) ? ['counter'] : [])];
  return { options, cardMode: card, phoneMode: phone };
}

function orderSummary(o, stage) {
  return {
    id: o.id, number: o.number, displayNumber: o.meta?.callout?.number ? String(o.meta.callout.number) : displayNumber(o.number), orderType: o.orderType, status: o.status, channel: o.channel,
    customerName: o.customerName, tent: o.meta?.selfOrder?.tent ?? null, createdAt: o.createdAt,
    kitchenStatus: stage ?? null, payAt: o.meta?.selfOrder?.payAt ?? null, paymentStatus: o.status === 'PAID' ? 'paid' : o.meta?.selfOrder?.payment?.status ?? null,
    subtotalCents: n(o.subtotalCents), discountCents: n(o.lineDiscountCents) + n(o.billDiscountCents), serviceChargeCents: n(o.serviceChargeCents),
    taxCents: n(o.taxCents), totalCents: n(o.totalCents), paidCents: n(o.paidCents),
    offers: (o.promotions || []).filter((p) => p.savingsCents > 0).map((p) => ({ name: p.name, label: p.label, savingsCents: p.savingsCents })),
    lines: (o.lines || []).filter((l) => l.status === undefined || l.status === 'ACTIVE').map((l) => ({
      id: l.id, name: l.name, quantity: Number(l.quantity), modifiers: (l.modifiers || []).map((m) => m.name), notes: l.notes || null,
      totalCents: n(l.totalCents), sent: !!l.sentAt,
    })),
  };
}

/** Checks the basket against the guest menu (on the menu, not sold out) before core orders prices it. */
function guestLines(menu, lines) {
  const byId = new Map(menu.products.map((p) => [p.id, p]));
  return lines.map((l) => {
    const p = byId.get(l.productId);
    if (!p) throw new BusinessRuleError('An item in your basket is no longer on the menu. Please remove it and try again.', 'ITEM_NOT_ON_MENU', { productId: l.productId });
    if (p.soldOut) throw new BusinessRuleError(`Sorry, ${p.name} just sold out.`, 'ITEM_SOLD_OUT', { productId: p.id });
    return { productId: l.productId, variantId: l.variantId ?? null, modifierIds: l.modifierIds || [], quantity: l.quantity, notes: l.notes };
  });
}

/** Table QR: a guest's round joins the table's open bill, or opens one (DINE_IN, channel "qr"). Idempotent on clientId. */
async function placeTableRound(ctx, client, settings, { clientId, lines, customerName, notes }) {
  return withTenant(ctx, async (tx) => {
    const table = await getTableTx(tx, ctx, client.tableId);
    if (table.currentOrderId) {
      const order = await orderRecords.getForUpdate(tx, ctx, table.currentOrderId);
      const so = order.meta?.selfOrder || {};
      if ((so.rounds || []).includes(clientId)) return { order: await orderRecords.get(tx, ctx, order.id), replay: true };
      if (!PAYABLE.includes(order.status)) throw new ConflictError('This table is being closed. Please ask a member of staff.', 'TABLE_CLOSING');
      await insertLines(tx, ctx, order, lines.map((l) => ({ ...l, notes: [customerName, l.notes].filter(Boolean).join(' · ') || undefined })), { send: settings.qrSendToKitchen });
      await orderRecords.update(tx, ctx, order.id, { meta: { ...(order.meta || {}), selfOrder: { ...so, source: so.source || 'qr', payAt: so.payAt || 'table', rounds: [...(so.rounds || []), clientId].slice(-50) } }, version: { increment: 1 } });
      await orderRecords.reprice(tx, ctx, order.id);
      await logChange(tx, ctx, 'order', order.id, 'update', {});
      await emitEvent(tx, ctx, 'order.updated', { orderId: order.id, tableId: table.id, channel: 'qr' });
      return { order: await orderRecords.get(tx, ctx, order.id), replay: false };
    }
    return createOrderTx(tx, ctx, {
      clientId, orderType: 'DINE_IN', channel: 'qr', tableId: table.id, customerName, notes, lines, extraChargesCents: 0,
      sendToKitchen: settings.qrSendToKitchen, meta: { selfOrder: { source: 'qr', payAt: 'table', rounds: [clientId] } },
    });
  });
}

/** A kiosk order this kiosk may pay for (token, same device, unpaid, the payment method available). */
async function kioskOrderForPayment(ctx, client, orderId, token, { allowPaid = false, method = 'card', requireMode = true } = {}) {
  if (client.mode !== 'kiosk') throw new ForbiddenError('Paying here is only on the kiosk.', 'KIOSK_ONLY');
  verifyOrderToken(token, { orderId, businessId: ctx.businessId });
  const settings = await kioskSettings(ctx);
  const order = await withTenant(ctx, (tx) => orderRecords.get(tx, ctx, orderId));
  if (!order || order.channel !== 'kiosk' || order.meta?.selfOrder?.deviceId !== client.device.id) throw new NotFoundError('Order');
  if (order.status === 'PAID' && allowPaid) return { order, settings, mode: null };
  if (!PAYABLE.includes(order.status)) throw new BusinessRuleError('This order cannot be paid here. Please ask a member of staff.', 'ORDER_LOCKED');
  if (!requireMode) return { order, settings, mode: null };
  const mode = method === 'phone' ? kioskPhoneMode(settings, ctx.currency) : kioskCardMode(settings, client.device);
  if (!mode) throw new BusinessRuleError(method === 'phone' ? 'Paying by phone is not available right now. Please pay at the counter.' : 'Card payment is not available on this kiosk right now. Please pay at the counter.', 'PAYMENT_OPTION_OFF');
  return { order, settings, mode };
}

async function savePayment(ctx, orderId, payment) {
  await withTenant(ctx, async (tx) => {
    const o = await orderRecords.getForUpdate(tx, ctx, orderId);
    await orderRecords.update(tx, ctx, orderId, { meta: { ...o.meta, selfOrder: { ...(o.meta?.selfOrder || {}), payment } } });
  });
}

/** Records the confirmed card payment once (idempotent on the provider reference); paying fires the kitchen. */
async function recordKioskCard(ctx, orderId, { amountCents, reference, cardLast4 }) {
  await withTenant(ctx, async (tx) => {
    const o = await orderRecords.getForUpdate(tx, ctx, orderId);
    if (o.payments?.some((p) => p.reference === reference)) return;
    const due = Number(o.totalCents) - Number(o.paidCents);
    if (due <= 0) return;
    await takePaymentsTx(tx, ctx, orderId, [{ method: 'CARD', amountCents: Math.min(amountCents, due), provider: 'kiosk', reference, ...(cardLast4 ? { cardLast4 } : {}), tipCents: 0 }]);
    const fresh = await orderRecords.get(tx, ctx, orderId);
    await orderRecords.update(tx, ctx, orderId, { meta: { ...fresh.meta, selfOrder: { ...(fresh.meta?.selfOrder || {}), payAt: 'kiosk', payment: { ...(fresh.meta?.selfOrder?.payment || {}), status: 'paid', cardLast4 } } } });
    await emitEvent(tx, ctx, 'order.updated', { orderId, channel: 'kiosk' });
  });
}

async function paidView(ctx, orderId) {
  return withTenant(ctx, async (tx) => {
    const o = await repo.order(tx, ctx, orderId);
    const stage = (await kitchenStatusForOrders(tx, ctx, [orderId])).get(orderId);
    return { status: 'paid', order: orderSummary(o, stage) };
  });
}

export const kioskService = {
  /** Who the screen is (kiosk device or table), branding and options. A kiosk gets a fresh device token near expiry. */
  session: (ctx, client) => withTenant(ctx, async (tx) => {
    const s = (await getFoodSettings(tx, ctx)).kiosk;
    const table = client.tableId ? await getTableTx(tx, ctx, client.tableId) : null;
    const renew = client.mode === 'kiosk' && client.tokenExp && client.tokenExp * 1000 - Date.now() < RENEW_DEVICE_TOKEN_DAYS * 86400000;
    return {
      data: {
        mode: client.mode,
        business: { name: ctx.businessName, currency: ctx.currency, timezone: ctx.timezone },
        device: client.device ? { id: client.device.id, name: client.device.name } : null,
        table: table ? { id: table.id, name: table.name } : null,
        branding: { welcomeTitle: s.welcomeTitle, welcomeSubtitle: s.welcomeSubtitle, accentColor: s.accentColor },
        orderTypes: client.mode === 'qr' ? ['DINE_IN'] : s.orderTypes,
        askName: s.askName, idleSeconds: s.idleSeconds,
        // Card on the kiosk needs an integrated card reader (Stripe Terminal); until then guests pay at the counter.
        payment: client.mode === 'qr' ? { options: ['table'] } : kioskPaymentOptions(s, client.device, ctx.currency),
        kitchenTiming: client.mode === 'qr' ? (s.qrSendToKitchen ? 'on_order' : 'staff') : s.kitchenTiming,
        pricing: { pricesIncludeTax: !!ctx.settings?.pricesIncludeTax, serviceChargeRate: Number(ctx.settings?.serviceChargeRate || 0), roundingIncrementCents: ctx.settings?.roundingIncrementCents ?? 1 },
        ...(renew ? { renewedDeviceToken: signDeviceToken(client.device) } : {}),
      },
    };
  }),

  menu: async (ctx) => ({ data: await buildGuestMenu(ctx, await kioskSettings(ctx)) }),

  placeOrder: async (ctx, client, body) => {
    const settings = await kioskSettings(ctx);
    const lines = guestLines(await buildGuestMenu(ctx, settings), body.lines);
    const clientId = `${client.mode}-${body.clientId}`;
    const customerName = body.customerName || undefined;
    let result;
    if (client.mode === 'qr') {
      try {
        result = await placeTableRound(ctx, client, settings, { clientId, lines, customerName, notes: body.notes });
      } catch (err) {
        // Two phones at a free table at the same moment: the second one joins the bill the first one opened.
        if (err.code !== 'TABLE_OCCUPIED') throw err;
        result = await placeTableRound(ctx, client, settings, { clientId, lines, customerName, notes: body.notes });
      }
    } else {
      const orderType = body.orderType || settings.orderTypes[0];
      if (!settings.orderTypes.includes(orderType)) throw new BusinessRuleError('That order type is not available here.', 'ORDER_TYPE_DISABLED');
      const { options } = kioskPaymentOptions(settings, client.device, ctx.currency);
      const method = body.payment || 'counter';
      const payAt = method === 'counter' ? 'counter' : 'kiosk';
      if (!options.includes(method)) {
        throw new BusinessRuleError(method === 'counter' ? 'Please pay on this kiosk.' : `${method === 'card' ? 'Card payment' : 'Paying by phone'} is not available on this kiosk right now. Please pay at the counter.`, 'PAYMENT_OPTION_OFF');
      }
      // Card / phone orders go to the kitchen once paid; counter orders follow the kitchen-timing setting.
      const fireNow = payAt === 'counter' && settings.kitchenTiming === 'on_order';
      result = await withTenant(ctx, (tx) => createOrderTx(tx, ctx, {
        clientId, orderType, channel: 'kiosk', customerName, notes: body.notes, lines, extraChargesCents: 0, sendToKitchen: fireNow,
        meta: { selfOrder: { source: 'kiosk', deviceId: client.device.id, deviceName: client.device.name, payAt, sendOnPay: !fireNow, tent: body.tent || null } },
      }));
    }
    const o = result.order;
    const stage = (await withTenant(ctx, (tx) => kitchenStatusForOrders(tx, ctx, [o.id]))).get(o.id);
    return { data: { ...orderSummary(o, stage), statusToken: signOrderToken({ orderId: o.id, businessId: ctx.businessId }) }, replay: result.replay };
  },

  /** Guest status screen for one order (needs the token handed back when it was placed). */
  orderStatus: (ctx, orderId, token) => {
    verifyOrderToken(token, { orderId, businessId: ctx.businessId });
    return withTenant(ctx, async (tx) => {
      const o = await repo.order(tx, ctx, orderId);
      if (!o || !SELF_ORDER_CHANNELS.includes(o.channel) && !o.meta?.selfOrder) throw new NotFoundError('Order');
      const stage = (await kitchenStatusForOrders(tx, ctx, [o.id])).get(o.id);
      return { data: orderSummary(o, stage) };
    });
  },

  /**
   * Starts paying a kiosk order. method 'card': the reader next to the kiosk shows the amount and waits for a card.
   * method 'phone': returns a QR code (Stripe Checkout page, or a UPI payment request) for the guest's phone.
   */
  startPayment: async (ctx, client, orderId, token, { method = 'card' } = {}) => {
    const { order, settings, mode } = await kioskOrderForPayment(ctx, client, orderId, token, { method });
    const due = Number(order.totalCents) - Number(order.paidCents);
    const attempt = (order.meta?.selfOrder?.payment?.attempt || 0) + 1;
    const startedAt = new Date().toISOString();
    const number = order.meta?.callout?.number ? String(order.meta.callout.number) : displayNumber(order.number);
    if (method === 'phone') {
      let payment;
      let target;
      if (mode === 'stripe') {
        const key = decrypt(settings.stripeKeyEnc);
        const session = await stripeTerminal.createCheckout(key, {
          amountCents: due, currency: order.currency, orderId: order.id, businessId: ctx.businessId, orderNumber: order.number,
          label: `${ctx.businessName || 'Your order'} · Order ${number}`, successUrl: `${env.APP_URL.replace(/\/$/, '')}/pay-done?n=${encodeURIComponent(number)}`,
          idempotencyKey: `abacco-kioskqr-${order.id}-${attempt}`,
        });
        target = session.url;
        payment = { provider: 'stripe_checkout', sessionId: session.id, amountCents: due, attempt, status: 'waiting', startedAt };
        await savePayment(ctx, order.id, payment);
        return { data: { status: 'waiting', method, provider: 'stripe', amountCents: due, qrSvg: await QRCode.toString(target, { type: 'svg', margin: 1, errorCorrectionLevel: 'M' }), testMode: stripeTerminal.isTestKey(key) } };
      }
      // UPI: the guest's UPI app reads payee, amount and order reference from the QR. No gateway, so staff confirm it.
      const params = new URLSearchParams({ pa: settings.upiId, pn: settings.upiName || ctx.businessName || 'Restaurant', am: (due / 100).toFixed(2), cu: 'INR', tn: `Order ${number}`, tr: String(order.number) });
      target = `upi://pay?${params.toString().replace(/\+/g, '%20')}`;
      payment = { provider: 'upi', amountCents: due, attempt, status: 'waiting', startedAt };
      await savePayment(ctx, order.id, payment);
      return { data: { status: 'waiting', method, provider: 'upi', amountCents: due, upiId: settings.upiId, payee: settings.upiName || ctx.businessName || '', qrSvg: await QRCode.toString(target, { type: 'svg', margin: 1, errorCorrectionLevel: 'M' }), testMode: false } };
    }
    let payment;
    if (mode === 'stripe') {
      const key = decrypt(settings.stripeKeyEnc);
      const readerId = client.device.settings.stripeReaderId;
      const intent = await stripeTerminal.createIntent(key, { amountCents: due, currency: order.currency, orderId: order.id, businessId: ctx.businessId, orderNumber: order.number, idempotencyKey: `abacco-kiosk-${order.id}-${attempt}` });
      await stripeTerminal.processOnReader(key, readerId, intent.id);
      payment = { provider: 'stripe', intentId: intent.id, readerId, amountCents: due, attempt, status: 'waiting', startedAt };
    } else {
      payment = { provider: 'test', intentId: `test_${randomUUID()}`, amountCents: due, attempt, status: 'waiting', startedAt };
    }
    await savePayment(ctx, order.id, payment);
    return { data: { status: 'waiting', method, amountCents: due, provider: payment.provider, testMode: mode === 'test' || stripeTerminal.isTestKey(mode === 'stripe' ? decrypt(settings.stripeKeyEnc) : '') } };
  },

  /** Polled by the kiosk: asks the provider (never the kiosk) whether the card was approved, and records the payment. */
  paymentStatus: async (ctx, client, orderId, token) => {
    const { order, settings } = await kioskOrderForPayment(ctx, client, orderId, token, { allowPaid: true, requireMode: false });
    if (order.status === 'PAID') return { data: await paidView(ctx, order.id) };
    const p = order.meta?.selfOrder?.payment;
    if (!p) return { data: { status: 'none' } };
    if (p.provider === 'stripe_checkout' && p.status === 'waiting') {
      const session = await stripeTerminal.retrieveCheckout(decrypt(settings.stripeKeyEnc), p.sessionId);
      if (session.payment_status === 'paid') {
        if (session.metadata?.orderId !== order.id || session.currency !== String(order.currency).toLowerCase()) throw new IntegrationError('This payment does not match the order. Please ask a member of staff.');
        await recordKioskCard(ctx, order.id, { amountCents: Number(session.amount_total), reference: session.payment_intent || session.id, cardLast4: null });
        return { data: await paidView(ctx, order.id) };
      }
      if (session.status === 'expired') {
        const message = 'The QR code expired. Try again or pay at the counter.';
        await savePayment(ctx, order.id, { ...p, status: 'declined', message });
        return { data: { status: 'declined', message } };
      }
      return { data: { status: 'waiting' } };
    }
    if (p.provider !== 'stripe' || p.status !== 'waiting') return { data: { status: p.status, message: p.message || null } };
    const intent = await stripeTerminal.retrieveIntent(decrypt(settings.stripeKeyEnc), p.intentId);
    if (intent.status === 'succeeded') {
      if (intent.metadata?.orderId !== order.id || intent.currency !== String(order.currency).toLowerCase()) throw new IntegrationError('This card payment does not match the order. Please ask a member of staff.');
      const charge = intent.latest_charge && typeof intent.latest_charge === 'object' ? intent.latest_charge : null;
      const last4 = charge?.payment_method_details?.card_present?.last4 || null;
      await recordKioskCard(ctx, order.id, { amountCents: Number(intent.amount_received || intent.amount), reference: intent.id, cardLast4: last4 });
      return { data: await paidView(ctx, order.id) };
    }
    if (intent.status === 'canceled' || (intent.status === 'requires_payment_method' && intent.last_payment_error)) {
      const message = intent.last_payment_error ? 'The card was declined. Try another card or pay at the counter.' : 'The payment was cancelled.';
      await savePayment(ctx, order.id, { ...p, status: 'declined', message });
      return { data: { status: 'declined', message } };
    }
    return { data: { status: 'waiting' } };
  },

  /** Guest pressed "cancel" (or chose to pay at the counter instead): stop the reader and leave the order unpaid. */
  cancelPayment: async (ctx, client, orderId, token, { payAtCounter = false } = {}) => {
    const { order, settings } = await kioskOrderForPayment(ctx, client, orderId, token, { allowPaid: true, requireMode: false });
    if (order.status === 'PAID') return { data: await paidView(ctx, order.id) };
    const p = order.meta?.selfOrder?.payment;
    if (p?.provider === 'stripe_checkout' && p.status === 'waiting') {
      const key = decrypt(settings.stripeKeyEnc);
      // The guest may have paid on the phone at the last moment: check before expiring the page.
      const session = await stripeTerminal.retrieveCheckout(key, p.sessionId);
      if (session.payment_status === 'paid') return kioskService.paymentStatus(ctx, client, orderId, token);
      if (session.status === 'open') await stripeTerminal.expireCheckout(key, p.sessionId).catch(() => {});
    }
    if (p?.provider === 'stripe' && p.status === 'waiting') {
      const key = decrypt(settings.stripeKeyEnc);
      await stripeTerminal.cancelReaderAction(key, p.readerId).catch(() => {});
      // The card may have gone through at the last moment: check before cancelling.
      const intent = await stripeTerminal.retrieveIntent(key, p.intentId);
      if (intent.status === 'succeeded') return kioskService.paymentStatus(ctx, client, orderId, token);
      await stripeTerminal.cancelIntent(key, p.intentId).catch(() => {});
    }
    if (payAtCounter && kioskPaymentOptions(settings, client.device, ctx.currency).options.includes('counter')) {
      await withTenant(ctx, async (tx) => {
        const o = await orderRecords.getForUpdate(tx, ctx, order.id);
        const so = o.meta?.selfOrder || {};
        await orderRecords.update(tx, ctx, o.id, { meta: { ...o.meta, selfOrder: { ...so, payAt: 'counter', payment: so.payment ? { ...so.payment, status: 'cancelled' } : undefined } } });
        await emitEvent(tx, ctx, 'order.updated', { orderId: o.id, channel: 'kiosk' });
      });
    } else if (p) await savePayment(ctx, order.id, { ...p, status: 'cancelled' });
    const o = await withTenant(ctx, (tx) => repo.order(tx, ctx, order.id));
    return { data: orderSummary(o, null) };
  },

  /**
   * Test reader (not in production): "tap" a test card. With a Stripe test key it asks Stripe's simulated reader;
   * with the built-in test reader it records the payment directly.
   */
  simulateTap: async (ctx, client, orderId, token) => {
    const { order, settings } = await kioskOrderForPayment(ctx, client, orderId, token, { requireMode: false });
    const mode = kioskCardMode(settings, client.device);
    const p = order.meta?.selfOrder?.payment;
    if (!p || p.status !== 'waiting') throw new BusinessRuleError('Start the card payment first.', 'NO_PAYMENT');
    if (p.provider === 'stripe_checkout') {
      // A Stripe test key, outside production: pretend the phone paid (a real test payment needs Stripe's test card).
      if (env.isProd || !stripeTerminal.isTestKey(decrypt(settings.stripeKeyEnc))) throw new ForbiddenError('Simulated payments only work with a Stripe test key.', 'TEST_ONLY');
      await recordKioskCard(ctx, order.id, { amountCents: p.amountCents, reference: p.sessionId, cardLast4: null });
      return { data: await paidView(ctx, order.id) };
    }
    if (p.provider === 'upi') throw new BusinessRuleError('UPI payments are confirmed by staff at the counter.', 'NOT_SIMULATED');
    if (mode === 'stripe') {
      const key = decrypt(settings.stripeKeyEnc);
      if (!stripeTerminal.isTestKey(key)) throw new ForbiddenError('Simulated cards only work with a Stripe test key.', 'TEST_ONLY');
      await stripeTerminal.simulateTap(key, p.readerId);
      return kioskService.paymentStatus(ctx, client, orderId, token);
    }
    if (!mode) throw new BusinessRuleError('Card payment is not available on this kiosk right now.', 'PAYMENT_OPTION_OFF');
    await recordKioskCard(ctx, order.id, { amountCents: p.amountCents, reference: p.intentId, cardLast4: '4242' });
    return { data: await paidView(ctx, order.id) };
  },

  /**
   * UPI (no gateway): the guest says they paid in their UPI app. The order moves to "pay at the counter" with a
   * "UPI · check payment" flag; staff confirm the money arrived and take the payment on the POS (which fires the kitchen).
   */
  claimUpi: async (ctx, client, orderId, token) => {
    const { order } = await kioskOrderForPayment(ctx, client, orderId, token, { requireMode: false });
    const p = order.meta?.selfOrder?.payment;
    if (p?.provider !== 'upi' || !['waiting', 'claimed'].includes(p.status)) throw new BusinessRuleError('Start the UPI payment first.', 'NO_PAYMENT');
    const o = await withTenant(ctx, async (tx) => {
      const fresh = await orderRecords.getForUpdate(tx, ctx, order.id);
      const so = fresh.meta?.selfOrder || {};
      await orderRecords.update(tx, ctx, fresh.id, { meta: { ...fresh.meta, selfOrder: { ...so, payAt: 'counter', payment: { ...so.payment, status: 'claimed', claimedAt: new Date().toISOString() } } } });
      await emitEvent(tx, ctx, 'order.updated', { orderId: fresh.id, channel: 'kiosk' });
      return repo.order(tx, ctx, fresh.id);
    });
    return { data: orderSummary(o, null) };
  },

  /** Table QR: call a waiter or ask for the bill (a realtime alert on the POS Table View). */
  tableRequest: (ctx, client, { kind }) => {
    if (client.mode !== 'qr') throw new ForbiddenError('Only table QR ordering can call a waiter.', 'QR_ONLY');
    return withTenant(ctx, async (tx) => {
      const table = await getTableTx(tx, ctx, client.tableId);
      await emitEvent(tx, ctx, 'food.table.request', { tableId: table.id, tableName: table.name, kind, orderId: table.currentOrderId || null });
      return { data: { ok: true, kind, table: table.name } };
    });
  },

  // ── Back office ──────────────────────────────────────────────────────────────────────────────

  /** Printable table QR codes (one per active table). `origin` is the web app address the codes open. */
  qrCodes: async (ctx, { origin } = {}) => {
    const settings = await kioskSettings(ctx);
    const allowed = [env.APP_URL, ...(env.corsOrigins || [])].map((u) => u.replace(/\/$/, ''));
    const base = origin && allowed.includes(origin.replace(/\/$/, '')) ? origin.replace(/\/$/, '') : env.APP_URL.replace(/\/$/, '');
    const floor = (await tablesService.floor(ctx)).data;
    const tables = [];
    for (const area of floor) {
      for (const t of area.tables) {
        const url = `${base}/order/${signTableCode({ businessId: ctx.businessId, tableId: t.id, version: settings.qrVersion })}`;
        tables.push({ tableId: t.id, tableName: t.name, areaName: area.name, url, svg: await QRCode.toString(url, { type: 'svg', margin: 1, errorCorrectionLevel: 'M' }) });
      }
    }
    return { data: { qrEnabled: settings.qrEnabled, version: settings.qrVersion, baseUrl: base, tables } };
  },

  /** New QR version: every printed table code stops working; print the sheet again. */
  rotateQr: async (ctx, query) => {
    await withTenant(ctx, async (tx) => {
      const version = await bumpKioskQrVersion(tx, ctx);
      await writeAudit(tx, ctx, 'food.kiosk.qr.rotated', { entity: 'food_settings', entityId: ctx.businessId, after: { qrVersion: version } });
    });
    return kioskService.qrCodes(ctx, query);
  },
};

/**
 * Order hook (afterPaid): a pay-at-counter kiosk order goes to the kitchen once the cashier takes the payment.
 * Runs inside the payment transaction with the cashier's context.
 */
export async function fireSelfOrderOnPay(tx, ctx, order) {
  if (order.channel !== 'kiosk' || !order.meta?.selfOrder?.sendOnPay) return;
  const full = await orderRecords.get(tx, ctx, order.id);
  await sendLinesTx(tx, ctx, full);
}
