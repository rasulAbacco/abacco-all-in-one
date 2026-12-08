import { money, qty, dateTime } from '../utils/format.js';
import { Button, Modal } from '../ui/index.jsx';
import { bridge } from '../bridge/bridge.js';
import { taxRowLabel } from '../utils/taxTerms.js';

const TENDER = { CASH: 'Cash', CARD: 'Card', UPI: 'UPI', MOBILE_WALLET: 'Wallet', CHECK: 'Check', GIFT_CARD: 'Gift card', HOUSE_ACCOUNT: 'House account', STORE_CREDIT: 'Store credit', LOYALTY: 'Points', EXCHANGE: 'Exchange credit', EBT_SNAP: 'EBT SNAP', EBT_CASH: 'EBT cash' };

/** Receipt view + print (browser print of an 80 mm layout; the Device Bridge prints ESC/POS when paired). */
/** headline / actions (optional): e.g. the coffee counter's big call number and a "Cup labels" button. */
export function ReceiptModal({ open, order, business, onClose, offline, headline, actions }) {
  if (!open || !order) return null;
  const cur = business?.currency;
  // Voided lines stay on the order for audit but never print; captured tenders show how the bill was paid.
  const payments = (order.payments || []).filter((p) => p.status !== 'voided' && p.status !== 'refunded');
  const discount = order.discountTotalCents ?? (Number(order.lineDiscountCents || 0) + Number(order.billDiscountCents || 0));
  // Promotions and coupon, one line each (what the customer got and why); any other markdown shows as Discount.
  const deals = (order.promotions || []).filter((d) => d.savingsCents > 0);
  const dealCents = deals.reduce((t, d) => t + d.savingsCents, 0);
  const print = async () => {
    // Thermal printer through the paired Device Bridge; browser print (80 mm layout) when there is none.
    if (bridge.isPaired()) { try { await bridge.printReceipt(order, business); return; } catch { /* fall back */ } }
    window.print();
  };
  return (
    <Modal open title={offline ? 'Sale saved offline' : 'Sale complete'} onClose={onClose} footer={<>{actions}<Button variant="secondary" onClick={print}>Print</Button><Button onClick={onClose}>New sale (Enter)</Button></>}>
      {headline}
      <div id="receipt" className="print-area pos-light mx-auto max-w-[300px] rounded-lg bg-white p-2 font-mono text-xs text-slate-900">
        <div className="text-center font-semibold">{business?.businessName}</div>
        {business?.settings?.receiptHeader && <div className="text-center">{business.settings.receiptHeader}</div>}
        <div className="my-1 text-center">{order.number || 'Offline sale'} · {dateTime(order.soldAt || order.createdAt || new Date())}</div>
        <hr className="my-1 border-dashed" />
        {order.meta?.callout?.number && <div className="text-center text-base font-bold">Order #{order.meta.callout.number}{order.meta.callout.name ? ` · ${order.meta.callout.name}` : ''}</div>}
        {(order.lines || []).filter((l) => l.status !== 'VOIDED').map((l, i) => <div key={l.id || i} className="flex justify-between"><span>{qty(l.quantity)} × {l.name}</span><span>{money(l.lineSubtotalCents ?? l.totalCents ?? l.lineTotalCents ?? Math.round(l.unitPriceCents * l.quantity), cur)}</span></div>)}
        <hr className="my-1 border-dashed" />
        <div className="flex justify-between"><span>Subtotal</span><span>{money(order.subtotalCents, cur)}</span></div>
        {deals.map((d, i) => <div key={d.id || i} className="flex justify-between"><span>{d.kind === 'coupon' ? `Coupon ${d.code}` : d.name}</span><span>-{money(d.savingsCents, cur)}</span></div>)}
        {discount - dealCents > 0 && <div className="flex justify-between"><span>Discount</span><span>-{money(discount - dealCents, cur)}</span></div>}
        <div className="flex justify-between"><span>{taxRowLabel(cur, order.pricesIncludeTax ?? business?.settings?.pricesIncludeTax)}</span><span>{money(order.taxCents, cur)}</span></div>
        <div className="flex justify-between font-semibold"><span>Total</span><span>{money(order.totalCents, cur)}</span></div>
        {Number(order.tipCents) > 0 && <div className="flex justify-between"><span>Tip</span><span>{money(order.tipCents, cur)}</span></div>}
        {payments.length > 0 && <hr className="my-1 border-dashed" />}
        {payments.map((p, i) => <div key={p.id || i} className="flex justify-between"><span>{TENDER[p.method] || p.method}{p.splitLabel ? ` · ${p.splitLabel}` : ''}</span><span>{money(p.amountCents, cur)}</span></div>)}
        {order.changeCents > 0 && <div className="flex justify-between"><span>Change</span><span>{money(order.changeCents, cur)}</span></div>}
        {discount > 0 && <div className="mt-1 text-center font-semibold">You saved {money(discount, cur)}</div>}
        {business?.settings?.receiptFooter && <div className="mt-2 text-center">{business.settings.receiptFooter}</div>}
        {offline && <div className="mt-2 text-center text-amber-700">Will sync when back online.</div>}
      </div>
    </Modal>
  );
}
