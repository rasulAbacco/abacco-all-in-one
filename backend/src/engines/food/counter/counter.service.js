import { withTenant } from '../../../shared/db/transaction.js';
import { BusinessRuleError, ForbiddenError, NotFoundError } from '../../../shared/errors/index.js';
import { nextNumber } from '../../../shared/utils/numbers.js';
import { dayRange, todayIn } from '../../../shared/utils/dates.js';
import { BUSINESS_TYPES } from '../../../shared/config/businessTypes.js';
import { postCustomerLedger } from '../../../core/customers/customers.service.js';
import { getFoodSettings } from '../settings/settings.service.js';
import { kitchenService, kitchenTimesForOrders, stationKindsForLines } from '../kitchen/kitchen.service.js';
import { counterRepository as repo } from './counter.repository.js';

/** Order types that get a call number (counter sales; table bills never do). */
const CALL_TYPES = ['COUNTER', 'TAKEAWAY', 'PICKUP', 'DINE_IN'];
/** Drinks earn stamps by default: items made at these stations (unless the owner picked categories). */
const DRINK_STATIONS = ['barista', 'bar', 'juice'];
export const STAMP_REWARD_REASON = 'Stamp card reward';
const firstName = (n) => (n ? String(n).trim().split(/\s+/)[0].slice(0, 20) : null);

/** Counter-service features of this business's platform (config), or null. */
export function counterConfig(ctx) {
  return BUSINESS_TYPES[ctx.businessType]?.counterService || null;
}

/** Route guard: counter screens exist only for platforms whose config switches counter service on. */
export function requireCounter(feature) {
  return (req, _res, next) => {
    const cfg = counterConfig(req.ctx);
    if (!cfg || (feature && !cfg[feature])) return next(new ForbiddenError('Counter service is not part of this business type.', 'FEATURE_OFF'));
    return next();
  };
}

/**
 * Order hook (beforeCreate): counter orders get the next call number of the business's day (1, 2, 3 … from
 * midnight in the business time zone) and the name to call. Stored on the order (meta.callout), printed on the
 * kitchen ticket and the cup labels, and shown on the pickup board. The POS passes the name as meta.callName.
 */
export async function assignCallNumber(tx, ctx, input) {
  const cfg = counterConfig(ctx);
  if (!cfg?.callNumbers || input.tableId || !CALL_TYPES.includes(input.orderType || 'COUNTER')) return;
  const meta = { ...(input.meta || {}) };
  if (meta.callout?.number) return;
  const day = todayIn(ctx.timezone || 'UTC');
  const seq = await nextNumber(tx, ctx.businessId, `call:${day}`, 'C', 1);
  const number = Number(seq.split('-').pop());
  const name = String(meta.callName || input.customerName || '').trim().slice(0, 30) || null;
  delete meta.callName;
  input.meta = { ...meta, callout: { number, name } };
}

async function stampSettings(tx, ctx) {
  const cfg = counterConfig(ctx);
  if (!cfg?.stamps || !ctx.modules?.includes('loyalty')) return null;
  const s = (await getFoodSettings(tx, ctx)).counter;
  if (!s.stampsEnabled) return null;
  return { required: s.stampsRequired || cfg.stamps.required || 9, categoryIds: s.stampCategoryIds || [] };
}

/** Which of these lines earn a stamp (drinks): picked categories, else items made at a barista / bar / juice station. */
async function stampEligible(tx, ctx, lines, settings) {
  const live = lines.filter((l) => l.status === 'ACTIVE' && l.productId);
  if (settings.categoryIds.length) return new Set(live.filter((l) => settings.categoryIds.includes(l.categoryId)).map((l) => l.id));
  const kinds = await stationKindsForLines(tx, ctx, live);
  return new Set(live.filter((l) => kinds.get(l.id)?.productKind === 'MENU_ITEM' && DRINK_STATIONS.includes(kinds.get(l.id)?.kind)).map((l) => l.id));
}

/**
 * Order hook (afterLinesAdded): stamp-card reward. The POS asks for it with meta.stampReward = { lineIndex } on a
 * new order: that line (one drink, quantity 1) becomes free and the customer's card loses `required` stamps, in
 * the same transaction as the sale (no stamps → no sale). Only one reward per order.
 */
export async function applyStampReward(tx, ctx, order, lines) {
  const ask = order.meta?.stampReward;
  if (!ask || ask.lineIndex === undefined) return;
  const settings = await stampSettings(tx, ctx);
  if (!settings) throw new BusinessRuleError('The stamp card is switched off for this business.', 'STAMPS_OFF');
  if (await repo.rewardLines(tx, ctx, order.id, STAMP_REWARD_REASON)) return;
  if (!order.customerId) throw new BusinessRuleError('Attach the customer to use their stamp card.', 'CUSTOMER_REQUIRED');
  const line = lines[ask.lineIndex];
  if (!line) throw new BusinessRuleError('The free drink is not on this order.', 'REWARD_LINE_MISSING');
  if (Number(line.quantity) !== 1) throw new BusinessRuleError('A stamp reward covers one drink: set its quantity to 1.', 'REWARD_QTY');
  if (!(await stampEligible(tx, ctx, [line], settings)).has(line.id)) throw new BusinessRuleError(`${line.name} is not a stamp-card drink.`, 'REWARD_NOT_ELIGIBLE');
  await postCustomerLedger(tx, ctx, { customerId: order.customerId, ledger: 'stamps', type: 'redeem', amount: -settings.required, refType: 'order', refId: order.id, note: `Free ${line.name}` });
  await repo.markReward(tx, ctx, line.id, STAMP_REWARD_REASON);
}

/** Order hook (afterPaid): one stamp per paid drink (free reward drinks do not earn). */
export async function earnStamps(tx, ctx, order) {
  if (!order.customerId) return;
  const settings = await stampSettings(tx, ctx);
  if (!settings) return;
  const lines = (order.lines || []).filter((l) => !l.compReason && Number(l.totalCents) > 0);
  const eligible = await stampEligible(tx, ctx, lines, settings);
  const units = Math.floor(lines.filter((l) => eligible.has(l.id)).reduce((n, l) => n + Number(l.quantity), 0));
  if (units > 0) await postCustomerLedger(tx, ctx, { customerId: order.customerId, ledger: 'stamps', type: 'earn', amount: units, refType: 'order', refId: order.id });
}

/** Order hook (afterVoid): a voided order gives back a redeemed reward and takes back stamps it earned (never below zero). */
export async function reverseStamps(tx, ctx, order) {
  if (!order.customerId) return;
  const net = (await repo.stampEntries(tx, ctx, order.id)).reduce((n, e) => n + Number(e.amount), 0);
  if (!net) return;
  const c = await repo.customer(tx, ctx, order.customerId);
  const amount = net > 0 ? -Math.min(net, c?.stampCount ?? 0) : -net;
  if (amount) await postCustomerLedger(tx, ctx, { customerId: order.customerId, ledger: 'stamps', type: 'reversal', amount, refType: 'order', refId: order.id, note: `Order ${order.number} voided` });
}

const STAGE_COLUMN = { sent: 'preparing', accepted: 'preparing', preparing: 'preparing', ready: 'ready', served: 'collected' };

/** Same line choices (item, size, options) → one "usual" entry. */
const comboKey = (l) => [l.productId, l.variantId || '', ...(l.modifiers || []).map((m) => m.id).sort()].join('|');

export const counterService = {
  /**
   * Pickup board: today's counter orders with a call number, by stage — preparing (sent to the barista),
   * ready (every ticket ready: call it out) and recently collected. Names show as first name only.
   */
  board: (ctx) => withTenant(ctx, async (tx) => {
    const { start } = dayRange(undefined, undefined, ctx.timezone || 'UTC');
    const orders = (await repo.recentOrders(tx, ctx, start)).filter((o) => o.meta?.callout?.number);
    const times = await kitchenTimesForOrders(tx, ctx, orders.map((o) => o.id));
    const out = { preparing: [], ready: [], collected: [] };
    for (const o of orders) {
      const k = times.get(o.id);
      if (!k) continue; // nothing went to the barista (e.g. only bottled drinks), or not sent yet
      const col = STAGE_COLUMN[k.stage];
      out[col].push({
        orderId: o.id, orderNumber: o.number, callNumber: o.meta.callout.number, name: firstName(o.meta.callout.name), status: o.status, orderType: o.orderType, channel: o.channel,
        stage: k.stage, sentAt: k.firstAt, readyAt: k.readyAt, servedAt: k.servedAt,
        items: o.lines.map((l) => ({ name: l.name, quantity: Number(l.quantity), modifiers: (l.modifiers || []).map((m) => m.name) })),
      });
    }
    out.ready.sort((a, b) => new Date(a.readyAt) - new Date(b.readyAt));
    out.collected = out.collected.sort((a, b) => new Date(b.servedAt) - new Date(a.servedAt)).slice(0, 8);
    return { data: out };
  }),

  /** Handed over at the pickup counter: every ready ticket of the order is marked served (same as Expo "served"). */
  collected: async (ctx, orderId) => {
    const o = await withTenant(ctx, (tx) => repo.order(tx, ctx, orderId));
    if (!o) throw new NotFoundError('Order');
    return kitchenService.serveOrder(ctx, orderId);
  },

  /**
   * "The usual": what this customer orders most (same item, size and options) over their last 10 visits, plus
   * their last order. The POS adds a pick to the ticket in one tap (prices come from today's menu on the server).
   */
  usual: (ctx, customerId) => withTenant(ctx, async (tx) => {
    const c = await repo.customer(tx, ctx, customerId);
    if (!c) throw new NotFoundError('Customer');
    const orders = await repo.customerOrders(tx, ctx, customerId, 10);
    const counts = new Map();
    for (const o of orders) for (const l of o.lines) {
      if (l.compReason) continue;
      const key = comboKey(l);
      const row = counts.get(key) || { productId: l.productId, variantId: l.variantId, modifierIds: (l.modifiers || []).map((m) => m.id), name: l.name, modifiers: (l.modifiers || []).map((m) => m.name), notes: l.notes || null, times: 0 };
      row.times += Number(l.quantity);
      counts.set(key, row);
    }
    const favourites = [...counts.values()].sort((a, b) => b.times - a.times).slice(0, 3);
    const last = orders[0] ? { orderId: orders[0].id, number: orders[0].number, at: orders[0].closedAt, lines: orders[0].lines.filter((l) => !l.compReason).map((l) => ({ productId: l.productId, variantId: l.variantId, modifierIds: (l.modifiers || []).map((m) => m.id), name: l.name, modifiers: (l.modifiers || []).map((m) => m.name), quantity: Number(l.quantity), notes: l.notes || null })) } : null;
    return { data: { customer: { id: c.id, name: c.name }, favourites, last } };
  }),

  /** Stamp card of a customer: stamps, stamps per free drink and rewards ready now. */
  stamps: (ctx, customerId) => withTenant(ctx, async (tx) => {
    const c = await repo.customer(tx, ctx, customerId);
    if (!c) throw new NotFoundError('Customer');
    const s = await stampSettings(tx, ctx);
    return { data: { customerId: c.id, enabled: !!s, stamps: c.stampCount, required: s?.required ?? null, rewardsAvailable: s ? Math.floor(c.stampCount / s.required) : 0 } };
  }),

  /** Café report: sales by size, by 15 minutes, top drinks and options, speed of service, remakes and stamps. */
  report: (ctx, { from, to }) => withTenant(ctx, async (tx) => {
    const { start, end } = dayRange(from, to, ctx.timezone);
    const tz = ctx.timezone || 'UTC'; const b = ctx.businessId;
    const [bySize, quarters, topItems, modifiers, speed, remakes, stamps] = await Promise.all([
      repo.bySize(tx, b, start, end), repo.quarterHours(tx, b, start, end, tz), repo.topItems(tx, b, start, end), repo.modifiers(tx, b, start, end),
      repo.speed(tx, b, start, end, tz), repo.remakes(tx, b, start, end), repo.stamps(tx, b, start, end),
    ]);
    const label = (h, m) => `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}`;
    const total = speed.find((r) => r.hour === null) || { orders: 0, avgReadySeconds: 0, p90ReadySeconds: 0, avgHandoffSeconds: 0 };
    const byType = Object.fromEntries(stamps.map((r) => [r.type, r.stamps]));
    return {
      data: {
        range: { from: start, to: end },
        bySize, topItems, modifiers,
        quarterHours: quarters.map((r) => ({ ...r, label: label(r.hour, r.minute) })),
        busiestQuarter: quarters.reduce((best, r) => (!best || r.orders > best.orders ? { ...r, label: label(r.hour, r.minute) } : best), null),
        speed: { orders: total.orders, avgReadySeconds: Math.round(total.avgReadySeconds), p90ReadySeconds: Math.round(total.p90ReadySeconds), avgHandoffSeconds: Math.round(total.avgHandoffSeconds), byHour: speed.filter((r) => r.hour !== null).map((r) => ({ ...r, avgReadySeconds: Math.round(r.avgReadySeconds), p90ReadySeconds: Math.round(r.p90ReadySeconds), avgHandoffSeconds: Math.round(r.avgHandoffSeconds) })) },
        remakes: remakes[0] || { tickets: 0, items: 0 },
        stamps: { earned: byType.earn || 0, redeemed: Math.abs(byType.redeem || 0), freeDrinks: stamps.find((r) => r.type === 'redeem')?.entries || 0 },
      },
    };
  }),
};
