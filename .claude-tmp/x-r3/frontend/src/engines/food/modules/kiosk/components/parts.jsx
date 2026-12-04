import { LuMinus, LuPlus } from 'react-icons/lu';
import { money } from '../../../../../shared/utils/format.js';
import { foodEmoji, foodGradient } from '../utils/foodArt.js';

/** Big, touch-friendly quantity stepper (kiosk and phone). */
export function Stepper({ value, onChange, min = 0, max = 50, size = 'md', label = 'Quantity' }) {
  const btn = size === 'lg' ? 'h-14 w-14 text-xl' : 'h-9 w-9 text-base';
  return (
    <div className="inline-flex items-center gap-2" role="group" aria-label={label}>
      <button type="button" aria-label="Less" disabled={value <= min} onClick={() => onChange(value - 1)} className={`${btn} grid place-items-center rounded-full border-2 border-slate-300 bg-white text-slate-800 active:scale-95 disabled:opacity-30 dark:border-white/20 dark:bg-transparent dark:text-slate-100`}><LuMinus /></button>
      <span className={`${size === 'lg' ? 'w-10 text-2xl' : 'w-6 text-base'} text-center font-bold tabular-nums`} aria-live="polite">{value}</span>
      <button type="button" aria-label="More" disabled={value >= max} onClick={() => onChange(value + 1)} className={`${btn} grid place-items-center rounded-full bg-[var(--accent)] text-white active:scale-95 disabled:opacity-30`}><LuPlus /></button>
    </div>
  );
}

/** Offer ribbon ("Buy 1 get 1 free", "2 for $5.00"). */
export const OfferBadge = ({ children, className = '' }) => (
  <span className={`inline-flex items-center rounded-full bg-rose-600 px-2.5 py-1 text-xs font-bold uppercase tracking-wide text-white shadow ${className}`}>{children}</span>
);

/** Photo, or a warm gradient with a matching food emoji when the item has no photo yet. */
export function ItemImage({ product, className = '' }) {
  if (product.imageUrl) return <div className={`overflow-hidden ${className}`}><img src={product.imageUrl} alt="" loading="lazy" className="h-full w-full object-cover" /></div>;
  return <div aria-hidden style={{ background: foodGradient(product.name) }} className={`grid place-items-center text-5xl ${className}`}><span className="drop-shadow-lg">{foodEmoji(product.name)}</span></div>;
}

export const Price = ({ cents, currency, was, className = '' }) => (
  <span className={className}>
    {was !== undefined && was > cents && <s className="mr-1.5 text-sm font-normal text-slate-400">{money(was, currency)}</s>}
    {money(cents, currency)}
  </span>
);

/** Totals block shared by the kiosk review screen, the phone basket and the order status. */
export function Totals({ bill, currency, savingsLabel = 'You save', big = false }) {
  const row = 'flex justify-between';
  return (
    <dl className={`space-y-1 ${big ? 'text-lg' : 'text-sm'} text-slate-600 dark:text-slate-400`}>
      <div className={row}><dt>Subtotal</dt><dd className="tabular-nums">{money(bill.subtotalCents, currency)}</dd></div>
      {(bill.savingsCents || bill.discountCents) > 0 && <div className={`${row} font-semibold text-rose-600 dark:text-rose-400`}><dt>{savingsLabel}</dt><dd className="tabular-nums">−{money(bill.savingsCents || bill.discountCents, currency)}</dd></div>}
      {bill.serviceChargeCents > 0 && <div className={row}><dt>Service charge</dt><dd className="tabular-nums">{money(bill.serviceChargeCents, currency)}</dd></div>}
      {bill.taxCents > 0 && <div className={row}><dt>Tax</dt><dd className="tabular-nums">{money(bill.taxCents, currency)}</dd></div>}
      <div className={`${row} border-t border-slate-200 pt-2 ${big ? 'text-3xl' : 'text-xl'} font-black text-slate-900 dark:border-white/10 dark:text-white`}><dt>Total</dt><dd className="tabular-nums">{money(bill.totalCents, currency)}</dd></div>
    </dl>
  );
}

const STEPS = [['received', 'Order received'], ['preparing', 'Being prepared'], ['ready', 'Ready'], ['served', 'Served']];
const STEP_OF = { null: 0, sent: 0, accepted: 1, preparing: 1, ready: 2, served: 3 };
/** Received → Being prepared → Ready → Served, from the KDS. */
export function StatusSteps({ kitchenStatus, takeaway }) {
  const at = STEP_OF[kitchenStatus ?? 'null'] ?? 0;
  return (
    <ol className="flex items-start justify-between gap-1" aria-label="Order progress">
      {STEPS.map(([key, label], i) => (
        <li key={key} className="flex flex-1 flex-col items-center text-center" aria-current={i === at ? 'step' : undefined}>
          <span className={`grid h-9 w-9 place-items-center rounded-full text-sm font-bold ${i <= at ? 'bg-[var(--accent)] text-white' : 'bg-slate-200 text-slate-500'} ${i === at && i < 3 ? 'animate-pulse' : ''}`}>{i + 1}</span>
          <span className={`mt-1 text-xs font-semibold ${i <= at ? 'text-slate-900' : 'text-slate-400'}`}>{key === 'served' && takeaway ? 'Collected' : label}</span>
        </li>
      ))}
    </ol>
  );
}

/** Sets the screen's accent colour (from the kiosk settings) as CSS variables. */
export function accentStyle(hex = '#16a34a') {
  return { '--accent': hex, '--accent-soft': `${hex}22` };
}
