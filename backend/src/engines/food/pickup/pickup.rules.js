/**
 * Pickup screen rules (pure, no imports). Copied to frontend/src/engines/food/modules/pickup/utils/pickup.rules.js by
 * scripts/sync-shared.js; the parity test fails if the copies drift.
 *
 * A counter order (no table) gets a short order number that restarts at 1 every day per business, shows on the
 * customer screen under "Preparing" once it reaches the kitchen, moves to "Ready" when the kitchen bumps it (or staff
 * mark it ready), is called out (chime + spoken number), and leaves the screen when it is collected.
 */

/** Order types that never show: a delivery goes to a driver, a bar tab stays at the bar. */
const NEVER = ['DELIVERY', 'TAB'];
/** Coffee-shop style counter service: every counter order without a table gets a number. */
const COUNTER_CALL_TYPES = ['COUNTER', 'TAKEAWAY', 'PICKUP', 'DINE_IN'];

export const PICKUP_DEFAULTS = Object.freeze({
  chime: true,
  announce: true,
  showNames: true,
  // Ready numbers leave the customer screen after this many minutes even if nobody pressed "Collected" (0 = never).
  clearReadyAfterMinutes: 20,
  // How many collected numbers the staff screen keeps listing.
  collectedShown: 8,
  headline: '',
  voiceTemplate: 'Order {number}{name}, please collect your order',
});

/** True when the business type has a pickup screen (pickupScreen config, or the Coffee shop's pickup board). */
export function hasPickupScreen(typeConfig) {
  return !!(typeConfig?.pickupScreen || typeConfig?.counterService?.pickupBoard);
}

/**
 * Does this order get an order number and show on the pickup screen? `order` needs orderType, channel, tableId and
 * meta (a kiosk dine-in order with a table tent number is brought to the guest, so it never shows).
 */
export function showsOnPickup(typeConfig, order) {
  if (!order || order.tableId) return false;
  const type = order.orderType || 'COUNTER';
  if (NEVER.includes(type) || order.meta?.selfOrder?.tent) return false;
  const cfg = typeConfig?.pickupScreen;
  if (cfg && ((cfg.orderTypes || []).includes(type) || (order.channel && (cfg.channels || []).includes(order.channel)))) return true;
  return !!typeConfig?.counterService?.callNumbers && COUNTER_CALL_TYPES.includes(type);
}

/** First name only (the screen is public): "  Sam  Lee " → "Sam". */
export function displayName(name) {
  return (name ? String(name).trim().split(/\s+/)[0].slice(0, 20) : '') || null;
}

/**
 * Stage of one order on the screen. `kitchen` = { stage, readyAt, servedAt } from the KDS (null when nothing went to
 * the kitchen); `manual` = order.meta.pickup ({ readyAt, collectedAt }) for orders handled without the KDS.
 * Returns 'preparing' | 'ready' | 'collected', or null when the order should not show (nothing to prepare yet).
 */
export function pickupStage({ kitchen, manual, kdsOn }) {
  if (manual?.collectedAt) return 'collected';
  if (kitchen) {
    if (kitchen.stage === 'served') return 'collected';
    if (kitchen.stage === 'ready') return 'ready';
    return 'preparing';
  }
  if (manual?.readyAt) return 'ready';
  // Without a kitchen display every numbered order waits under "Preparing" until staff mark it ready.
  return kdsOn ? null : 'preparing';
}

/** The words the screen speaks: template with {number} and {name} (", Sam" or nothing). */
export function calloutText({ callNumber, name }, { voiceTemplate, showNames = true } = {}) {
  const t = voiceTemplate || PICKUP_DEFAULTS.voiceTemplate;
  const who = showNames && name ? `, ${name}` : '';
  return t.replace('{number}', String(callNumber)).replace('{name}', who).replace(/\s+/g, ' ').trim();
}

/** Customer screen: ready numbers older than the limit drop off; the newest ready number leads. */
export function customerColumns(board, { clearReadyAfterMinutes = PICKUP_DEFAULTS.clearReadyAfterMinutes, now = Date.now() } = {}) {
  const limit = Number(clearReadyAfterMinutes) > 0 ? Number(clearReadyAfterMinutes) * 60000 : Infinity;
  const ready = (board?.ready || []).filter((o) => !o.readyAt || now - new Date(o.readyAt).getTime() <= limit);
  const at = (o) => new Date(o.calledAt || o.readyAt || 0).getTime();
  return { preparing: board?.preparing || [], ready: [...ready].sort((a, b) => at(b) - at(a)) };
}

/** Key that changes each time an order should be called out (turned ready, or "Call again" pressed). */
export const callKey = (o) => `${o.orderId}:${o.calls || 0}:${o.calledAt || o.readyAt || ''}`;
