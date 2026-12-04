import { useEffect, useMemo, useRef, useState } from 'react';
import { useParams } from 'react-router-dom';
import { LuBell, LuChevronUp, LuReceipt, LuTrash2, LuX } from 'react-icons/lu';
import { money } from '../../../../../shared/utils/format.js';
import { selfOrderApi } from '../api/selfOrder.api.js';
import { useGuestMenu, useOrderStatus, usePlaceOrder, useSelfOrderSession } from '../hooks/useSelfOrder.js';
import { useSelfOrderCart } from '../store/selfOrderCart.store.js';
import { previewBasket } from '../utils/cart.js';
import { ItemSheet } from '../components/ItemSheet.jsx';
import { OfferCards, ProductCard } from '../components/MenuCards.jsx';
import { StatusSteps, Stepper, Totals, accentStyle } from '../components/parts.jsx';

/** The last order this phone placed at this table (sessionStorage: gone when the browser tab closes). */
const lastOrderKey = (code) => `abacco.qr.${code.slice(-12)}`;
const loadLast = (code) => { try { return JSON.parse(sessionStorage.getItem(lastOrderKey(code)) || 'null'); } catch { return null; } };

function Message({ title, text }) {
  return <div className="grid min-h-screen place-items-center bg-slate-50 p-8 text-center"><div><h1 className="text-2xl font-black text-slate-900">{title}</h1><p className="mt-2 text-slate-600">{text}</p></div></div>;
}

/** Live status of the guest's order, plus call waiter / ask for the bill. */
function OrderTracker({ credential, placed, currency, onMore, onDismiss }) {
  const status = useOrderStatus(credential, placed);
  const [sent, setSent] = useState(null);
  const o = status.data || placed;
  const ask = async (kind) => {
    try { await selfOrderApi.tableRequest(credential, kind); setSent(kind === 'bill' ? 'We are bringing your bill.' : 'A member of staff is on the way.'); } catch (err) { setSent(err.message); }
  };
  return (
    <section className="rounded-3xl bg-white p-5 shadow-sm ring-1 ring-slate-100" aria-label="Your order">
      <div className="flex items-start justify-between">
        <div><p className="text-sm font-semibold text-slate-500">Order {o.displayNumber}</p><p className="text-xl font-black">{o.kitchenStatus ? 'Sent to the kitchen' : 'Order received'}</p></div>
        <button type="button" aria-label="Hide" onClick={onDismiss} className="grid h-9 w-9 place-items-center rounded-full text-slate-400 hover:bg-slate-100"><LuX /></button>
      </div>
      <div className="mt-4"><StatusSteps kitchenStatus={o.kitchenStatus} /></div>
      <details className="mt-4 text-sm"><summary className="cursor-pointer font-semibold text-slate-700">Table bill · {money(o.totalCents, currency)}</summary>
        <ul className="mt-2 space-y-1 text-slate-600">{o.lines.map((l) => <li key={l.id} className="flex justify-between gap-2"><span>{l.quantity} × {l.name}{l.modifiers.length ? ` (${l.modifiers.join(', ')})` : ''}</span><span className="tabular-nums">{money(l.totalCents, currency)}</span></li>)}</ul>
      </details>
      <div className="mt-4 grid grid-cols-3 gap-2">
        <button type="button" onClick={onMore} className="rounded-2xl bg-[var(--accent)] px-2 py-3 text-sm font-bold text-white">Order more</button>
        <button type="button" onClick={() => ask('waiter')} className="flex items-center justify-center gap-1 rounded-2xl bg-slate-100 px-2 py-3 text-sm font-bold"><LuBell />Waiter</button>
        <button type="button" onClick={() => ask('bill')} className="flex items-center justify-center gap-1 rounded-2xl bg-slate-100 px-2 py-3 text-sm font-bold"><LuReceipt />Bill</button>
      </div>
      {sent && <p role="status" className="mt-3 rounded-xl bg-emerald-50 px-3 py-2 text-sm font-semibold text-emerald-800">{sent}</p>}
    </section>
  );
}

/**
 * Table QR ordering on the guest's phone (/order/<code>): deals and combos first, then the menu by category, a
 * basket sheet, and live order progress. Orders join the table's bill (DINE_IN, channel "qr"); paying happens at the
 * table with staff, as usual. The printed code is the only credential.
 */
export function TableOrderPage() {
  const { code } = useParams();
  const credential = useMemo(() => ({ mode: 'qr', code }), [code]);
  const session = useSelfOrderSession(credential);
  const { menu, error: menuError, refetch: refetchMenu } = useGuestMenu(credential);
  const cart = useSelfOrderCart();
  const place = usePlaceOrder(credential);
  const [item, setItem] = useState(null);
  const [basketOpen, setBasketOpen] = useState(false);
  const [placed, setPlaced] = useState(() => loadLast(code));
  const [showTracker, setShowTracker] = useState(!!placed);
  const [error, setError] = useState(null);
  const sectionRefs = useRef({});

  useEffect(() => { cart.setOrderType('DINE_IN'); }, []); // eslint-disable-line react-hooks/exhaustive-deps
  const s = session.data;
  const currency = s?.business.currency || 'USD';
  const bill = useMemo(() => (menu ? previewBasket(cart.lines, menu.byId, menu.offers, { ...s?.pricing, orderType: 'DINE_IN' }) : null), [menu, cart.lines, s?.pricing]);

  const fail = session.error || menuError;
  if (fail) {
    const titles = { QR_REPLACED: 'This QR code was replaced', QR_OFF: 'Ordering from the table is off', QR_INVALID: 'This QR code does not work', RATE_LIMITED: 'One moment please' };
    return <Message title={titles[fail.code] || 'Ordering is not available'} text={fail.message} />;
  }
  if (!s || !menu) return <Message title="Loading the menu…" text="" />;

  const chips = [
    ...(menu.offers.length ? [{ id: '__deals', name: '🔥 Deals' }] : []),
    ...(menu.combos.length ? [{ id: '__combos', name: 'Combos' }] : []),
    ...(menu.featured.length ? [{ id: '__popular', name: 'Popular' }] : []),
    ...menu.sections.map((x) => ({ id: x.id, name: x.name })),
  ];
  const jump = (id) => sectionRefs.current[id]?.scrollIntoView({ behavior: 'smooth', block: 'start' });
  const add = (p, opts) => { cart.add(p, opts); setItem(null); };
  const submit = async () => {
    setError(null);
    try {
      const order = await place.mutateAsync(cart.orderBody());
      sessionStorage.setItem(lastOrderKey(code), JSON.stringify(order));
      setPlaced(order); setShowTracker(true); cart.placed(); setBasketOpen(false);
      window.scrollTo({ top: 0, behavior: 'smooth' });
    } catch (err) {
      setError(err.message);
      if (['ITEM_SOLD_OUT', 'ITEM_NOT_ON_MENU', 'ITEM_UNAVAILABLE'].includes(err.code)) refetchMenu();
    }
  };
  const ref = (id) => (el) => { sectionRefs.current[id] = el; };

  return (
    <div style={accentStyle(s.branding.accentColor)} className="min-h-screen bg-slate-50 pb-28 text-slate-900">
      <header className="bg-gradient-to-br from-[var(--accent)] to-slate-900 px-5 pb-6 pt-8 text-white">
        <p className="text-sm font-semibold uppercase tracking-widest text-white/70">{s.business.name}</p>
        <h1 className="mt-1 text-3xl font-black">{s.table ? `Table ${s.table.name}` : s.branding.welcomeTitle}</h1>
        <p className="mt-1 text-white/85">Order from your phone. We bring it to your table.</p>
      </header>
      <nav className="sticky top-0 z-20 flex gap-2 overflow-x-auto border-b border-slate-200 bg-white/95 px-4 py-3 backdrop-blur" aria-label="Menu sections">
        {chips.map((c) => <button type="button" key={c.id} onClick={() => jump(c.id)} className="shrink-0 rounded-full bg-slate-100 px-4 py-2 text-sm font-bold text-slate-700 active:bg-[var(--accent)] active:text-white">{c.name}</button>)}
      </nav>
      <main className="mx-auto max-w-2xl space-y-8 px-4 pt-5">
        {placed && showTracker && <OrderTracker credential={credential} placed={placed} currency={currency} onMore={() => setShowTracker(false)} onDismiss={() => setShowTracker(false)} />}
        {menu.offers.length > 0 && (
          <section ref={ref('__deals')} className="scroll-mt-20"><h2 className="mb-3 text-xl font-black">Today&apos;s deals</h2><OfferCards layout="phone" offers={menu.offers} products={menu.products} currency={currency} onPick={setItem} /></section>
        )}
        {menu.combos.length > 0 && (
          <section ref={ref('__combos')} className="scroll-mt-20"><h2 className="mb-3 text-xl font-black">Combos</h2>
            <div className="-mx-4 flex snap-x gap-3 overflow-x-auto px-4 pb-1">{menu.combos.map((p) => <div key={p.id} className="w-60 shrink-0 snap-start"><ProductCard product={p} offers={menu.offers} currency={currency} onPick={setItem} /></div>)}</div>
          </section>
        )}
        {menu.featured.length > 0 && (
          <section ref={ref('__popular')} className="scroll-mt-20"><h2 className="mb-3 text-xl font-black">Popular</h2><div className="space-y-2">{menu.featured.map((p) => <ProductCard key={p.id} layout="row" product={p} offers={menu.offers} currency={currency} onPick={setItem} />)}</div></section>
        )}
        {menu.sections.map((x) => (
          <section key={x.id} ref={ref(x.id)} className="scroll-mt-20"><h2 className="mb-3 text-xl font-black">{x.name}</h2><div className="space-y-2">{x.products.map((p) => <ProductCard key={p.id} layout="row" product={p} offers={menu.offers} currency={currency} onPick={setItem} />)}</div></section>
        ))}
      </main>

      {cart.lines.length > 0 && !basketOpen && (
        <div className="fixed inset-x-0 bottom-0 z-30 p-3">
          <button type="button" onClick={() => setBasketOpen(true)} className="mx-auto flex w-full max-w-2xl items-center justify-between rounded-2xl bg-[var(--accent)] px-5 py-4 text-white shadow-2xl">
            <span className="flex items-center gap-2 font-bold"><span className="grid h-7 min-w-7 place-items-center rounded-full bg-white/25 px-2 text-sm">{bill.itemCount}</span>View basket<LuChevronUp /></span>
            <span className="text-lg font-black tabular-nums">{money(bill.totalCents, currency)}</span>
          </button>
        </div>
      )}

      {basketOpen && (
        <div className="fixed inset-0 z-40 flex items-end justify-center bg-black/50" role="dialog" aria-modal="true" aria-label="Your basket" onClick={() => setBasketOpen(false)}>
          <div onClick={(e) => e.stopPropagation()} className="flex max-h-[90vh] w-full max-w-2xl flex-col rounded-t-3xl bg-white">
            <div className="flex items-center justify-between border-b border-slate-100 px-5 py-4"><h2 className="text-xl font-black">Your basket</h2><button type="button" aria-label="Close" onClick={() => setBasketOpen(false)} className="grid h-10 w-10 place-items-center rounded-full hover:bg-slate-100"><LuX className="h-5 w-5" /></button></div>
            <div className="flex-1 overflow-y-auto px-5 py-3">
              <ul className="divide-y divide-slate-100">
                {cart.lines.map((l, i) => (
                  <li key={l.key} className="flex items-center gap-3 py-3">
                    <div className="min-w-0 flex-1">
                      <p className="font-bold">{l.name}{l.variantName ? ` (${l.variantName})` : ''}</p>
                      {(l.modifierNames.length > 0 || l.notes) && <p className="text-sm text-slate-500">{[...l.modifierNames, l.notes].filter(Boolean).join(' · ')}</p>}
                      {bill.lineLabels?.[i]?.length > 0 && <p className="text-xs font-bold text-rose-600">{bill.lineLabels[i].join(' · ')}</p>}
                      <p className="text-sm font-semibold tabular-nums">{money((l.unitPriceCents + l.modifiersCents) * l.quantity, currency)}</p>
                    </div>
                    <Stepper value={l.quantity} onChange={(q) => cart.setQty(l.key, q)} />
                    <button type="button" aria-label={`Remove ${l.name}`} onClick={() => cart.remove(l.key)} className="grid h-9 w-9 place-items-center rounded-full text-slate-400"><LuTrash2 /></button>
                  </li>
                ))}
              </ul>
              {s.askName && (
                <label className="mt-3 block text-sm font-bold">Your name <span className="font-normal text-slate-500">(so we know who ordered what)</span>
                  <input value={cart.customerName} onChange={(e) => cart.setField('customerName', e.target.value.slice(0, 40))} autoComplete="given-name" className="mt-1 w-full rounded-xl border-2 border-slate-200 px-3 py-3 text-base font-normal focus:border-[var(--accent)] focus:outline-none" />
                </label>
              )}
              <label className="mt-3 block text-sm font-bold">Note for the kitchen <span className="font-normal text-slate-500">(optional)</span>
                <input value={cart.notes} onChange={(e) => cart.setField('notes', e.target.value.slice(0, 200))} className="mt-1 w-full rounded-xl border-2 border-slate-200 px-3 py-3 text-base font-normal focus:border-[var(--accent)] focus:outline-none" />
              </label>
              <div className="mt-4"><Totals bill={bill} currency={currency} /></div>
              <p className="mt-3 text-sm text-slate-500">Goes on your table&apos;s bill. Pay with staff when you are ready.</p>
              {error && <p role="alert" className="mt-3 rounded-xl bg-red-50 px-3 py-2 text-sm font-semibold text-red-700">{error}</p>}
            </div>
            <div className="border-t border-slate-100 p-4">
              <button type="button" disabled={!cart.lines.length || place.isPending} onClick={submit} className="w-full rounded-2xl bg-[var(--accent)] py-4 text-lg font-black text-white shadow-lg disabled:opacity-40">
                {place.isPending ? 'Sending…' : `${s.kitchenTiming === 'on_order' ? 'Send to kitchen' : 'Place order'} · ${money(bill.totalCents, currency)}`}
              </button>
            </div>
          </div>
        </div>
      )}
      {item && <ItemSheet product={item} offers={menu.offers} currency={currency} onAdd={add} onClose={() => setItem(null)} />}
    </div>
  );
}
