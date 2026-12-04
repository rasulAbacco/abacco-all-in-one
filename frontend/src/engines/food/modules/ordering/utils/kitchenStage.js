/**
 * Kitchen stage of a takeaway / delivery order on the POS Table View, from the KDS:
 * Sent to kitchen → Accepted → Preparing → Ready → Served (takeaway) / Delivered (delivery).
 */
export const KITCHEN_FIRST = ['TAKEAWAY', 'DELIVERY'];

const STAGES = {
  sent: { label: 'Sent to kitchen', tone: 'bg-sky-500/15 text-sky-700 dark:text-sky-300' },
  accepted: { label: 'Accepted', tone: 'bg-indigo-500/15 text-indigo-700 dark:text-indigo-300' },
  preparing: { label: 'Preparing', tone: 'bg-blue-500/15 text-blue-700 dark:text-blue-300' },
  ready: { label: 'Ready', tone: 'bg-emerald-500/15 text-emerald-700 dark:text-emerald-300' },
  served: { label: 'Served', tone: 'bg-orange-500/15 text-orange-700 dark:text-orange-300' },
  open: { label: 'Not sent', tone: 'bg-slate-500/15 text-slate-600 dark:text-slate-300' },
};

/** { key, label, tone } for an order from /food/orders/active. */
export function kitchenStage(order) {
  const key = order.kitchenStatus || 'open';
  const st = STAGES[key] || STAGES.open;
  if (key === 'served' && order.orderType === 'DELIVERY') return { key, ...st, label: 'Delivered' };
  if (key === 'open' && !order.unsentCount && order.itemCount > 0) return { key, ...st, label: 'Open' };
  return { key, ...st };
}

/** Served / delivered and not paid yet: the card's next step is the bill. */
export const readyToBill = (order) => order.kitchenStatus === 'served' && order.status !== 'PAID';

/** Label of the POS / KDS button that hands a ready order over. */
export const handOverLabel = (orderType) => (orderType === 'DELIVERY' ? 'Delivered' : 'Served');
