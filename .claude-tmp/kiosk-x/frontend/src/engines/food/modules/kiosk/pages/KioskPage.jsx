import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { LuArrowLeft, LuFlame, LuShoppingBag, LuSparkles, LuStar, LuTrash2, LuUtensils, LuX } from 'react-icons/lu';
import { money } from '../../../../../shared/utils/format.js';
import { pairKiosk } from '../api/selfOrder.api.js';
import { useGuestMenu, useOrderStatus, usePlaceOrder, useSelfOrderSession } from '../hooks/useSelfOrder.js';
import { useSelfOrderCart } from '../store/selfOrderCart.store.js';
import { kioskDevice } from '../utils/kioskDevice.js';
import { previewBasket } from '../utils/cart.js';
import { ItemSheet } from '../components/ItemSheet.jsx';
import { OfferCards, ProductCard } from '../components/MenuCards.jsx';
import { StatusSteps, Stepper, Totals, accentStyle } from '../components/parts.jsx';

const DEVICE_GONE = ['DEVICE_TOKEN_INVALID', 'DEVICE_REVOKED', 'NOT_A_KIOSK'];
const TYPE = { DINE_IN: { label: 'Eat here', icon: LuUtensils }, TAKEAWAY: { label: 'Take away', icon: LuShoppingBag } };
const DONE_RESET_SECONDS = 25;

/** One-time pairing: a manager adds a kiosk in Kiosk & QR ordering and types its code here. */
function PairScreen({ onPaired }) {
  const [code, setCode] = useState('');
  const [error, setError] = useState(null);
  const [busy, setBusy] = useState(false);
  const submit = async (e) => {
    e.preventDefault();
    setBusy(true); setError(null);
    try { const res = await pairKiosk(code); kioskDevice.save(res); onPaired(); } catch (err) { setError(err.message); } finally { setBusy(false); }
  };
  return (
    <div className="grid h-screen place-items-center bg-slate-900 p-6 text-white">
      <form onSubmit={submit} className="w-full max-w-md rounded-3xl bg-white p-8 text-slate-900 shadow-2xl">
        <h1 className="text-2xl font-black">Set up this kiosk</h1>
        <p className="mt-2 text-slate-600">In the back office open <b>Kiosk &amp; QR ordering</b>, choose <b>Add kiosk</b> and type the 8-character code here.</p>
        <input autoFocus value={code} onChange={(e) => setCode(e.target.value.toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 8))} aria-label="Pairing code" placeholder="ABCD2345" className="mt-6 w-full rounded-2xl border-2 border-slate-200 px-4 py-4 text-center font-mono text-3xl tracking-[0.3em] focus:border-emerald-600 focus:outline-none" />
        {error && <p role="alert" className="mt-3 rounded-xl bg-red-50 px-3 py-2 text-sm text-red-700">{error}</p>}
        <button type="submit" disabled={code.length !== 8 || busy} className="mt-5 w-full rounded-2xl bg-emerald-600 py-4 text-xl font-bold text-white disabled:opacity-40">{busy ? 'Pairing…' : 'Pair kiosk'}</button>
      </form>
    </div>
  );
}

function FullMessage({ title, text, action }) {
  return (
    <div className="grid h-screen place-items-center bg-slate-50 p-8 text-center">
      <div className="max-w-lg"><h1 className="text-3xl font-black text-slate-900">{title}</h1><p className="mt-3 text-lg text-slate-600">{text}</p>{action}</div>
    </div>
  );
}

/** "Still there?" after the idle time; resets the kiosk for the next guest if nobody answers. */
function useIdle(seconds, active, onTimeout) {
  const [warning, setWarning] = useState(null);
  const last = useRef(Date.now());
  useEffect(() => {
    if (!active) { setWarning(null); return undefined; }
    const touch = () => { last.current = Date.now(); setWarning(null); };
    const events = ['pointerdown', 'keydown', 'scroll'];
    events.forEach((e) => window.addEventListener(e, touch, { passive: true, capture: true }));
    last.current = Date.now();
    const id = setInterval(() => {
      const idle = (Date.now() - last.current) / 1000;
      if (idle >= seconds + 15) { setWarning(null); onTimeout(); } else if (idle >= seconds) setWarning(Math.ceil(seconds + 15 - idle));
    }, 1000);
    return () => { clearInterval(id); events.forEach((e) => window.removeEventListener(e, touch, { capture: true })); };
  }, [seconds, active, onTimeout]);
  return warning;
}

/**
 * Full-screen self-order kiosk (food engine "kiosk" module): welcome → eat here / take away → menu with popular items,
 * deals and combos → review (upsell, name, table tent) → order number with live kitchen progress → next guest.
 * Uses the kiosk's own device token; never a staff session.
 */
export function KioskPage() {
  const [device, setDevice] = useState(() => kioskDevice.get());
  const credential = useMemo(() => (device ? { mode: 'kiosk', token: device.token, deviceId: device.device?.id } : null), [device]);
  const session = useSelfOrderSession(credential);
  const { menu, error: menuError, refetch: refetchMenu } = useGuestMenu(credential);
  const cart = useSelfOrderCart();
  const place = usePlaceOrder(credential);
  const [stage, setStage] = useState('welcome');
  const [section, setSection] = useState(null);
  const [item, setItem] = useState(null);
  const [placed, setPlaced] = useState(null);
  const [error, setError] = useState(null);
  const status = useOrderStatus(credential, placed);

  const s = session.data;
  const currency = s?.business.currency || 'USD';
  const restart = useCallback(() => { useSelfOrderCart.getState().reset(); setPlaced(null); setError(null); setItem(null); setSection(null); setStage('welcome'); }, []);
  const warning = useIdle(s?.idleSeconds || 90, ['menu', 'review'].includes(stage) && !place.isPending, restart);

  useEffect(() => { if (s?.renewedDeviceToken) { kioskDevice.renew(s.renewedDeviceToken); setDevice(kioskDevice.get()); } }, [s?.renewedDeviceToken]);
  const gone = [session.error, menuError].find((e) => DEVICE_GONE.includes(e?.code));
  useEffect(() => { if (gone) { kioskDevice.clear(); setDevice(null); } }, [gone]);
  useEffect(() => {
    if (stage !== 'done') return undefined;
    const id = setTimeout(restart, DONE_RESET_SECONDS * 1000);
    return () => clearTimeout(id);
  }, [stage, restart]);

  const sections = useMemo(() => {
    if (!menu) return [];
    const list = [];
    if (menu.featured.length) list.push({ id: '__popular', name: 'Popular', icon: LuStar, products: menu.featured });
    if (menu.offers.length) list.push({ id: '__deals', name: 'Deals', icon: LuFlame, products: menu.offerProducts, deals: true });
    if (menu.combos.length) list.push({ id: '__combos', name: 'Combos', icon: LuSparkles, products: menu.combos });
    return [...list, ...menu.sections];
  }, [menu]);
  const current = sections.find((x) => x.id === section) || sections[0];
  const bill = useMemo(() => (menu ? previewBasket(cart.lines, menu.byId, menu.offers, { ...s?.pricing, orderType: cart.orderType }) : null), [menu, cart.lines, cart.orderType, s?.pricing]);
  const upsell = useMemo(() => {
    if (!menu) return [];
    const inCart = new Set(cart.lines.map((l) => l.productId));
    return [...menu.offerProducts, ...menu.combos, ...menu.featured].filter((p, i, a) => !p.soldOut && !inCart.has(p.id) && a.findIndex((x) => x.id === p.id) === i).slice(0, 4);
  }, [menu, cart.lines]);

  if (!device) return <PairScreen onPaired={() => setDevice(kioskDevice.get())} />;
  if (session.error) {
    return <FullMessage title={session.error.code === 'KIOSK_OFF' ? 'Please order at the counter' : 'This kiosk is unavailable'} text={session.error.message} action={<button type="button" onClick={() => session.refetch()} className="mt-6 rounded-2xl bg-slate-900 px-6 py-3 font-bold text-white">Try again</button>} />;
  }
  if (!s || !menu) return <FullMessage title="Loading the menu…" text="" />;

  const pick = (p) => { if (!p.soldOut) setItem(p); };
  const add = (p, opts) => { cart.add(p, opts); setItem(null); };
  const choose = (type) => { cart.setOrderType(type); setStage('menu'); };
  const submit = async () => {
    setError(null);
    try {
      const order = await place.mutateAsync(cart.orderBody());
      setPlaced(order); cart.reset(); setStage('done');
    } catch (err) {
      setError(err.message);
      if (['ITEM_SOLD_OUT', 'ITEM_NOT_ON_MENU', 'ITEM_UNAVAILABLE'].includes(err.code)) refetchMenu();
    }
  };

  const shell = (children) => (
    <div style={accentStyle(s.branding.accentColor)} className="flex h-screen select-none flex-col overflow-hidden bg-slate-50 text-slate-900">
      {children}
      {item && <ItemSheet layout="kiosk" product={item} offers={menu.offers} currency={currency} onAdd={add} onClose={() => setItem(null)} />}
      {warning && (
        <div className="fixed inset-0 z-[60] grid place-items-center bg-black/60" role="alertdialog" aria-label="Are you still there?">
          <div className="rounded-3xl bg-white p-10 text-center shadow-2xl">
            <p className="text-3xl font-black">Still there?</p>
            <p className="mt-2 text-lg text-slate-600">Starting over in {warning} seconds.</p>
            <button type="button" className="mt-6 rounded-2xl bg-[var(--accent)] px-10 py-4 text-xl font-bold text-white">I&apos;m still here</button>
          </div>
        </div>
      )}
    </div>
  );

  if (stage === 'welcome') {
    return shell(
      <button type="button" onClick={() => (s.orderTypes.length === 1 ? choose(s.orderTypes[0]) : setStage('type'))} className="relative flex flex-1 flex-col items-center justify-center bg-gradient-to-b from-[var(--accent)] to-slate-900 p-10 text-center text-white">
        <p className="text-xl font-semibold uppercase tracking-[0.3em] text-white/70">{s.business.name}</p>
        <h1 className="mt-4 text-6xl font-black leading-tight md:text-7xl">{s.branding.welcomeTitle}</h1>
        {s.branding.welcomeSubtitle && <p className="mt-4 text-2xl text-white/85">{s.branding.welcomeSubtitle}</p>}
        {menu.offers[0] && <p className="mt-10 rounded-full bg-white/15 px-6 py-3 text-xl font-bold">🔥 {menu.offers[0].label} · {menu.offers[0].name}</p>}
        <span className="mt-12 animate-pulse rounded-full bg-white px-12 py-5 text-2xl font-black text-slate-900 shadow-2xl">Touch to order</span>
      </button>,
    );
  }

  if (stage === 'type') {
    return shell(
      <div className="flex flex-1 flex-col items-center justify-center gap-10 p-10">
        <h1 className="text-5xl font-black">Where will you eat today?</h1>
        <div className="grid w-full max-w-3xl grid-cols-2 gap-6">
          {s.orderTypes.map((t) => {
            const I = TYPE[t].icon;
            return <button type="button" key={t} onClick={() => choose(t)} className="flex flex-col items-center gap-4 rounded-[2rem] bg-white p-12 text-3xl font-black shadow-xl ring-4 ring-transparent active:ring-[var(--accent)]"><I className="h-20 w-20 text-[var(--accent)]" />{TYPE[t].label}</button>;
          })}
        </div>
        <button type="button" onClick={restart} className="text-lg font-semibold text-slate-500 underline">Back</button>
      </div>,
    );
  }

  if (stage === 'done') {
    const live = status.data || placed;
    const unpaid = live.status !== 'PAID' && live.payAt === 'counter';
    return shell(
      <div className="flex flex-1 flex-col items-center justify-center p-10 text-center">
        <p className="text-2xl font-semibold text-slate-600">Thank you{live.customerName ? `, ${live.customerName}` : ''}! Your order number is</p>
        <p className="my-4 text-[9rem] font-black leading-none tabular-nums text-[var(--accent)]" aria-live="polite">{live.displayNumber}</p>
        {unpaid ? (
          <p className="rounded-3xl bg-amber-100 px-8 py-5 text-3xl font-black text-amber-900">Please pay {money(live.totalCents, currency)} at the counter</p>
        ) : <p className="text-2xl font-bold">Paid · {money(live.totalCents, currency)}</p>}
        <p className="mt-4 text-xl text-slate-600">{s.kitchenTiming === 'after_payment' && unpaid ? 'We start cooking as soon as you have paid.' : 'We will call your number when it is ready.'}{live.tent ? ` Table tent ${live.tent}.` : ''}</p>
        <div className="mt-10 w-full max-w-xl"><StatusSteps kitchenStatus={live.kitchenStatus} takeaway={live.orderType === 'TAKEAWAY'} /></div>
        <button type="button" onClick={restart} className="mt-12 rounded-2xl bg-slate-900 px-10 py-5 text-2xl font-bold text-white">Start a new order</button>
        <p className="mt-3 text-sm text-slate-400">This screen resets by itself in a few seconds.</p>
      </div>,
    );
  }

  const header = (
    <header className="flex items-center gap-4 border-b border-slate-200 bg-white px-6 py-4">
      <button type="button" onClick={restart} className="flex items-center gap-2 rounded-xl px-3 py-2 text-lg font-semibold text-slate-600 hover:bg-slate-100"><LuX className="h-6 w-6" />Start over</button>
      <p className="flex-1 truncate text-center text-2xl font-black">{s.business.name}</p>
      {s.orderTypes.length > 1 ? (
        <button type="button" onClick={() => cart.setOrderType(cart.orderType === 'DINE_IN' ? 'TAKEAWAY' : 'DINE_IN')} className="rounded-full bg-[var(--accent-soft)] px-5 py-2 text-lg font-bold text-slate-900">{TYPE[cart.orderType]?.label || 'Choose'} · change</button>
      ) : <span className="rounded-full bg-[var(--accent-soft)] px-5 py-2 text-lg font-bold">{TYPE[cart.orderType]?.label}</span>}
    </header>
  );

  const basketBar = cart.lines.length > 0 && (
    <footer className="flex items-center gap-4 border-t border-slate-200 bg-white px-6 py-4 shadow-[0_-8px_30px_rgba(0,0,0,0.06)]">
      <div className="flex-1">
        <p className="text-lg font-semibold text-slate-600">{bill.itemCount} item{bill.itemCount === 1 ? '' : 's'}{bill.savingsCents > 0 ? <span className="ml-2 font-bold text-rose-600">You save {money(bill.savingsCents, currency)}</span> : null}</p>
        <p className="text-3xl font-black tabular-nums">{money(bill.totalCents, currency)}</p>
      </div>
      {stage === 'menu' && <button type="button" onClick={() => setStage('review')} className="rounded-2xl bg-[var(--accent)] px-10 py-5 text-2xl font-black text-white shadow-lg active:scale-[0.98]">Review order</button>}
    </footer>
  );

  if (stage === 'review') {
    return shell(
      <>
        {header}
        <div className="flex-1 overflow-y-auto px-6 py-6">
          <button type="button" onClick={() => setStage('menu')} className="mb-4 flex items-center gap-2 text-lg font-semibold text-slate-600"><LuArrowLeft className="h-6 w-6" />Add more</button>
          <h1 className="text-4xl font-black">Your order</h1>
          {!cart.lines.length && <p className="mt-6 text-xl text-slate-500">Your basket is empty.</p>}
          <ul className="mt-4 divide-y divide-slate-200 rounded-3xl bg-white px-5 shadow-sm">
            {cart.lines.map((l, i) => (
              <li key={l.key} className="flex items-center gap-4 py-4">
                <div className="min-w-0 flex-1">
                  <p className="text-xl font-bold">{l.name}{l.variantName ? ` (${l.variantName})` : ''}</p>
                  {(l.modifierNames.length > 0 || l.notes) && <p className="text-base text-slate-500">{[...l.modifierNames, l.notes].filter(Boolean).join(' · ')}</p>}
                  {bill.lineLabels?.[i]?.length > 0 && <p className="text-sm font-bold text-rose-600">{bill.lineLabels[i].join(' · ')}</p>}
                </div>
                <Stepper value={l.quantity} onChange={(q) => cart.setQty(l.key, q)} size="lg" />
                <p className="w-28 text-right text-xl font-bold tabular-nums">{money((l.unitPriceCents + l.modifiersCents) * l.quantity, currency)}</p>
                <button type="button" aria-label={`Remove ${l.name}`} onClick={() => cart.remove(l.key)} className="grid h-12 w-12 place-items-center rounded-full text-slate-400 hover:bg-slate-100"><LuTrash2 className="h-6 w-6" /></button>
              </li>
            ))}
          </ul>
          {upsell.length > 0 && cart.lines.length > 0 && (
            <section className="mt-8">
              <h2 className="text-2xl font-black">Would you like to add…</h2>
              <div className="mt-3 grid grid-cols-2 gap-4 lg:grid-cols-4">{upsell.map((p) => <ProductCard key={p.id} product={p} offers={menu.offers} currency={currency} onPick={pick} />)}</div>
            </section>
          )}
          <div className="mt-8 grid gap-6 lg:grid-cols-2">
            <div className="space-y-4">
              {s.askName && (
                <label className="block"><span className="text-xl font-bold">Name for your order <span className="font-normal text-slate-500">(optional)</span></span>
                  <input value={cart.customerName} onChange={(e) => cart.setField('customerName', e.target.value.slice(0, 40))} className="mt-2 w-full rounded-2xl border-2 border-slate-200 px-5 py-4 text-2xl focus:border-[var(--accent)] focus:outline-none" /></label>
              )}
              {cart.orderType === 'DINE_IN' && (
                <label className="block"><span className="text-xl font-bold">Table tent number <span className="font-normal text-slate-500">(if you took one)</span></span>
                  <input inputMode="numeric" value={cart.tent} onChange={(e) => cart.setField('tent', e.target.value.replace(/[^0-9A-Za-z]/g, '').slice(0, 10))} className="mt-2 w-full rounded-2xl border-2 border-slate-200 px-5 py-4 text-2xl focus:border-[var(--accent)] focus:outline-none" /></label>
              )}
            </div>
            <div className="rounded-3xl bg-white p-6 shadow-sm">
              <Totals bill={bill} currency={currency} big />
              <p className="mt-4 rounded-2xl bg-slate-100 px-4 py-3 text-lg font-semibold">Pay at the counter when you collect your number.</p>
            </div>
          </div>
          {error && <p role="alert" className="mt-6 rounded-2xl bg-red-50 px-5 py-4 text-xl font-semibold text-red-700">{error}</p>}
        </div>
        <footer className="border-t border-slate-200 bg-white px-6 py-4">
          <button type="button" disabled={!cart.lines.length || place.isPending} onClick={submit} className="w-full rounded-2xl bg-[var(--accent)] py-6 text-3xl font-black text-white shadow-lg active:scale-[0.99] disabled:opacity-40">
            {place.isPending ? 'Placing your order…' : `Place order · ${money(bill.totalCents, currency)}`}
          </button>
        </footer>
      </>,
    );
  }

  // Menu
  return shell(
    <>
      {header}
      <div className="flex min-h-0 flex-1">
        <nav className="w-60 shrink-0 overflow-y-auto border-r border-slate-200 bg-white py-3" aria-label="Menu sections">
          {sections.map((x) => {
            const on = x.id === current?.id;
            const I = x.icon;
            return (
              <button type="button" key={x.id} aria-current={on ? 'true' : undefined} onClick={() => setSection(x.id)} className={`mx-3 mb-2 flex w-[calc(100%-1.5rem)] items-center gap-3 rounded-2xl px-4 py-4 text-left text-lg font-bold ${on ? 'bg-[var(--accent)] text-white shadow' : 'text-slate-700 hover:bg-slate-100'}`}>
                {I ? <I className="h-6 w-6 shrink-0" /> : x.imageUrl ? <img src={x.imageUrl} alt="" className="h-8 w-8 shrink-0 rounded-lg object-cover" /> : null}
                <span className="truncate">{x.name}</span>
              </button>
            );
          })}
        </nav>
        <main className="flex-1 overflow-y-auto p-6">
          <h1 className="mb-4 text-4xl font-black">{current?.name}</h1>
          {current?.deals && <div className="mb-6"><OfferCards offers={menu.offers} products={menu.products} currency={currency} onPick={pick} /></div>}
          <div className="grid grid-cols-2 gap-5 lg:grid-cols-3 2xl:grid-cols-4">
            {(current?.products || []).map((p) => <ProductCard key={p.id} product={p} offers={menu.offers} currency={currency} onPick={pick} />)}
          </div>
        </main>
      </div>
      {basketBar}
    </>,
  );
}
