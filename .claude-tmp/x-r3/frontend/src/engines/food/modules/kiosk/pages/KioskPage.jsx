import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { LuArrowLeft, LuArrowRight, LuCheck, LuCreditCard, LuFlame, LuMoon, LuSearch, LuShoppingBag, LuSparkles, LuStar, LuStore, LuSun, LuTrash2, LuUtensils, LuX } from 'react-icons/lu';
import { money } from '../../../../../shared/utils/format.js';
import { pairKiosk } from '../api/selfOrder.api.js';
import { useGuestMenu, useOrderStatus, usePlaceOrder, useSelfOrderSession } from '../hooks/useSelfOrder.js';
import { useSelfOrderCart } from '../store/selfOrderCart.store.js';
import { kioskDevice } from '../utils/kioskDevice.js';
import { previewBasket } from '../utils/cart.js';
import { ItemSheet } from '../components/ItemSheet.jsx';
import { OfferCards, ProductCard } from '../components/MenuCards.jsx';
import { ItemImage, StatusSteps, Stepper, Totals, accentStyle } from '../components/parts.jsx';
import { KioskLanding } from '../components/KioskLanding.jsx';
import { KioskPayment } from '../components/KioskPayment.jsx';
import { foodEmoji } from '../utils/foodArt.js';

const DEVICE_GONE = ['DEVICE_TOKEN_INVALID', 'DEVICE_REVOKED', 'NOT_A_KIOSK'];
const TYPE = {
  DINE_IN: { label: 'Eat here', hint: 'Grab a seat, we bring the fun', icon: LuUtensils, tone: 'from-orange-500 to-rose-600' },
  TAKEAWAY: { label: 'Take away', hint: 'Packed up and ready to go', icon: LuShoppingBag, tone: 'from-emerald-500 to-sky-600' },
};
const THEME_KEY = 'abacco.kiosk.theme';
const readTheme = () => { try { return localStorage.getItem(THEME_KEY) === 'dark' ? 'dark' : 'light'; } catch { return 'light'; } };
const CONFETTI = ['#f97316', '#facc15', '#22c55e', '#0ea5e9', '#a855f7', '#ec4899'];

/** A short burst of confetti behind the order number. */
function Confetti() {
  const bits = useMemo(() => Array.from({ length: 70 }, (_, i) => ({
    left: `${(i * 37) % 100}%`, delay: `${(i % 14) * 0.12}s`, duration: `${2.6 + (i % 7) * 0.35}s`, color: CONFETTI[i % CONFETTI.length], rotate: `${(i * 53) % 360}deg`,
  })), []);
  return <div aria-hidden className="pointer-events-none absolute inset-0 overflow-hidden">{bits.map((b, i) => <span key={i} className="ko-confetti" style={{ left: b.left, background: b.color, animationDelay: b.delay, animationDuration: b.duration, transform: `rotate(${b.rotate})` }} />)}</div>;
}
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
    <div className="relative grid h-screen place-items-center overflow-hidden bg-[#0d0b0a] p-6 text-white">
      <span className="ko-blob left-[-10%] top-[-20%] h-[55vh] w-[55vh] bg-emerald-500" />
      <span className="ko-blob bottom-[-25%] right-[-5%] h-[50vh] w-[50vh] bg-orange-500" style={{ animationDelay: '-8s' }} />
      <form onSubmit={submit} className="ko-sheet relative w-full max-w-md rounded-[2rem] bg-white p-8 text-slate-900 shadow-2xl">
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
    <div className="relative grid h-screen place-items-center overflow-hidden bg-[#0d0b0a] p-8 text-center text-white">
      <span className="ko-blob left-[10%] top-[-20%] h-[50vh] w-[50vh] bg-orange-500" />
      <span className="ko-blob bottom-[-20%] right-[10%] h-[45vh] w-[45vh] bg-pink-600" style={{ animationDelay: '-9s' }} />
      <div className="ko-fade-up relative max-w-lg"><p aria-hidden className="ko-float text-7xl">{foodEmoji(title)}</p><h1 className="mt-4 text-4xl font-black">{title}</h1><p className="mt-3 text-xl text-white/70">{text}</p>{action}</div>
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
  const [payWith, setPayWith] = useState(null);
  const [bump, setBump] = useState(0);
  const [theme, setTheme] = useState(readTheme);
  const [query, setQuery] = useState('');
  const toggleTheme = () => setTheme((t) => { const next = t === 'dark' ? 'light' : 'dark'; try { localStorage.setItem(THEME_KEY, next); } catch { /* private mode */ } return next; });
  const status = useOrderStatus(credential, placed);

  const s = session.data;
  const currency = s?.business.currency || 'USD';
  const restart = useCallback(() => { useSelfOrderCart.getState().reset(); setPlaced(null); setError(null); setItem(null); setSection(null); setPayWith(null); setQuery(''); setStage('welcome'); }, []);
  const paid = useCallback((order) => { setPlaced((cur) => ({ ...cur, ...order })); setStage('done'); }, []);
  const payAtCounter = useCallback((order) => { setPlaced((cur) => ({ ...cur, ...order })); setStage('done'); }, []);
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
  if (!s || !menu) return <FullMessage title="Loading the menu…" text="Fresh dishes coming right up." />;
  const options = s.payment?.options?.length ? s.payment.options : ['counter'];
  const method = options.includes(payWith) ? payWith : options[0];

  const pick = (p) => { if (!p.soldOut) setItem(p); };
  const add = (p, opts) => { cart.add(p, opts); setItem(null); setBump((b) => b + 1); };
  const choose = (type) => { cart.setOrderType(type); setStage('menu'); };
  const submit = async () => {
    setError(null);
    try {
      const order = await place.mutateAsync({ ...cart.orderBody(), payment: method });
      setPlaced(order); cart.reset();
      setStage(method === 'card' && order.status !== 'PAID' ? 'pay' : 'done');
    } catch (err) {
      setError(err.message);
      if (['ITEM_SOLD_OUT', 'ITEM_NOT_ON_MENU', 'ITEM_UNAVAILABLE'].includes(err.code)) refetchMenu();
    }
  };

  const shell = (children) => (
    <div style={accentStyle(s.branding.accentColor)} className={`${theme === 'dark' ? 'pos-dark' : 'pos-light'} flex h-screen select-none flex-col overflow-hidden bg-[#f4f5f7] text-slate-900 transition-colors dark:bg-[#0e1015] dark:text-slate-100`}>
      {children}
      {item && <ItemSheet layout="kiosk" product={item} offers={menu.offers} currency={currency} onAdd={add} onClose={() => setItem(null)} />}
      {warning && (
        <div className="fixed inset-0 z-[60] grid place-items-center bg-slate-950/60 backdrop-blur-md" role="alertdialog" aria-label="Are you still there?">
          <div className="ko-pop rounded-[2rem] bg-white p-12 text-center shadow-2xl dark:bg-[#181b22]">
            <p aria-hidden className="text-6xl">👋</p>
            <p className="text-3xl font-black">Still there?</p>
            <p className="mt-2 text-lg text-slate-600 dark:text-slate-400">Starting over in {warning} seconds.</p>
            <button type="button" className="mt-6 rounded-full bg-[var(--accent)] px-12 py-5 text-2xl font-black text-white shadow-lg">I&apos;m still here</button>
          </div>
        </div>
      )}
    </div>
  );

  if (stage === 'welcome') {
    return shell(<KioskLanding session={s} menu={menu} currency={currency} onStart={() => (s.orderTypes.length === 1 ? choose(s.orderTypes[0]) : setStage('type'))} />);
  }

  if (stage === 'type') {
    return shell(
      <div className="relative flex flex-1 flex-col items-center justify-center gap-12 overflow-hidden bg-[#0d0b0a] p-10 text-white">
        <span className="ko-blob left-[-10%] top-[-20%] h-[55vh] w-[55vh]" style={{ background: 'var(--accent)' }} />
        <span className="ko-blob bottom-[-25%] right-[-5%] h-[50vh] w-[50vh] bg-orange-500" style={{ animationDelay: '-8s' }} />
        <h1 className="ko-fade-up relative text-6xl font-black tracking-tight">Where will you eat today?</h1>
        <div className="relative grid w-full max-w-4xl grid-cols-2 gap-8">
          {s.orderTypes.map((t, i) => {
            const I = TYPE[t].icon;
            return (
              <button type="button" key={t} onClick={() => choose(t)} style={{ animationDelay: `${120 + i * 120}ms` }} className="ko-pop group relative flex flex-col items-center gap-5 overflow-hidden rounded-[2.5rem] bg-white/10 p-14 ring-1 ring-white/15 backdrop-blur-xl transition active:scale-95">
                <span className={`grid h-36 w-36 place-items-center rounded-full bg-gradient-to-br ${TYPE[t].tone} shadow-2xl transition group-hover:scale-110`}><I className="h-16 w-16 text-white" /></span>
                <span className="text-4xl font-black">{TYPE[t].label}</span>
                <span className="text-xl text-white/60">{TYPE[t].hint}</span>
              </button>
            );
          })}
        </div>
        <button type="button" onClick={restart} className="relative flex items-center gap-2 text-xl font-semibold text-white/60"><LuArrowLeft className="h-6 w-6" />Back</button>
      </div>,
    );
  }

  if (stage === 'pay' && placed) {
    return shell(<KioskPayment credential={credential} placed={placed} currency={currency} canCounter={options.includes('counter')} onPaid={paid} onCounter={payAtCounter} onAbandon={restart} />);
  }

  if (stage === 'done') {
    const live = { ...placed, ...(status.data || {}) };
    const isPaid = placed?.status === 'PAID' || live.status === 'PAID' || live.paymentStatus === 'paid';
    const unpaid = !isPaid && live.payAt === 'counter';
    return shell(
      <div className="relative flex flex-1 flex-col items-center justify-center overflow-hidden bg-[#0d0b0a] p-10 text-center text-white">
        <span className="ko-blob left-[-10%] top-[-20%] h-[55vh] w-[55vh]" style={{ background: 'var(--accent)' }} />
        <span className="ko-blob bottom-[-25%] right-[-5%] h-[50vh] w-[50vh] bg-orange-500" style={{ animationDelay: '-8s' }} />
        <Confetti />
        <div className="relative z-10 flex flex-col items-center">
          <span className="ko-pop grid h-24 w-24 place-items-center rounded-full bg-[var(--accent)] shadow-[0_0_60px_-5px_var(--accent)]">
            <svg viewBox="0 0 48 48" className="ko-check h-14 w-14" fill="none" stroke="white" strokeWidth="6" strokeLinecap="round" strokeLinejoin="round" aria-hidden><path d="M12 25 L21 34 L37 15" /></svg>
          </span>
          <p className="ko-fade-up mt-6 text-3xl font-semibold text-white/80">Thank you{live.customerName ? `, ${live.customerName}` : ''}! Your order number is</p>
          <p className="ko-pop my-2 bg-gradient-to-b from-white to-white/60 bg-clip-text text-[11rem] font-black leading-none tabular-nums text-transparent" style={{ animationDelay: '150ms' }} aria-live="polite">{live.displayNumber}</p>
          {unpaid ? (
            <p className="ko-fade-up flex items-center gap-3 rounded-full bg-amber-400 px-10 py-5 text-3xl font-black text-amber-950 shadow-xl"><LuStore className="h-8 w-8" />Please pay {money(live.totalCents, currency)} at the counter</p>
          ) : isPaid ? (
            <p className="ko-fade-up flex items-center gap-3 rounded-full bg-emerald-500 px-10 py-5 text-3xl font-black text-white shadow-xl"><LuCheck className="h-8 w-8" />Paid · {money(live.totalCents, currency)}</p>
          ) : null}
          <p className="mt-6 text-2xl text-white/70">{s.kitchenTiming === 'after_payment' && unpaid ? 'We start cooking as soon as you have paid.' : 'We will call your number when it is ready.'}{live.tent ? ` Table tent ${live.tent}.` : ''}</p>
          <div className="ko-glass mt-10 w-full max-w-2xl rounded-[2rem] px-8 py-6 [&_li>span:last-child]:!text-white/85"><StatusSteps kitchenStatus={live.kitchenStatus} takeaway={live.orderType === 'TAKEAWAY'} /></div>
          <button type="button" onClick={restart} className="mt-10 rounded-full bg-white px-12 py-5 text-2xl font-black text-slate-900 shadow-2xl active:scale-95">Start a new order</button>
          <p className="mt-3 text-base text-white/40">This screen resets by itself in a few seconds.</p>
        </div>
      </div>,
    );
  }

  const surface = 'bg-white ring-1 ring-slate-900/5 dark:bg-[#181b22] dark:ring-white/10';
  const muted = 'text-slate-500 dark:text-slate-400';
  const ThemeIcon = theme === 'dark' ? LuSun : LuMoon;
  const header = (
    <header className="z-10 flex h-20 shrink-0 items-center gap-4 border-b border-slate-200/70 bg-white/85 px-5 backdrop-blur-xl dark:border-white/10 dark:bg-[#12141a]/85">
      <div className="flex min-w-0 items-center gap-3">
        <span aria-hidden className="grid h-11 w-11 shrink-0 place-items-center rounded-2xl bg-[var(--accent)] text-xl font-black text-white shadow-md">{s.business.name.slice(0, 1)}</span>
        <div className="min-w-0">
          <p className="truncate text-xl font-black leading-tight tracking-tight">{s.business.name}</p>
          {s.orderTypes.length > 1 ? (
            <button type="button" onClick={() => cart.setOrderType(cart.orderType === 'DINE_IN' ? 'TAKEAWAY' : 'DINE_IN')} className={`flex items-center gap-1.5 text-sm font-semibold ${muted}`}>
              {TYPE[cart.orderType] && (() => { const I = TYPE[cart.orderType].icon; return <I className="h-4 w-4 text-[var(--accent)]" />; })()}
              {TYPE[cart.orderType]?.label || 'Choose'}<span className="underline decoration-dotted underline-offset-2">change</span>
            </button>
          ) : <p className={`text-sm font-semibold ${muted}`}>{TYPE[cart.orderType]?.label}</p>}
        </div>
      </div>
      {stage === 'menu' ? (
        <label className="relative mx-auto w-full max-w-md">
          <LuSearch aria-hidden className={`pointer-events-none absolute left-4 top-1/2 h-5 w-5 -translate-y-1/2 ${muted}`} />
          <input value={query} onChange={(e) => setQuery(e.target.value.slice(0, 40))} placeholder="Search the menu" aria-label="Search the menu" className="h-12 w-full rounded-full bg-slate-100 pl-12 pr-10 text-lg outline-none ring-[var(--accent)] placeholder:text-slate-400 focus:ring-2 dark:bg-white/10 dark:placeholder:text-slate-500" />
          {query && <button type="button" aria-label="Clear search" onClick={() => setQuery('')} className={`absolute right-3 top-1/2 -translate-y-1/2 ${muted}`}><LuX className="h-5 w-5" /></button>}
        </label>
      ) : <span className="flex-1" />}
      <div className="flex shrink-0 items-center gap-2">
        <button type="button" onClick={toggleTheme} aria-label={theme === 'dark' ? 'Light mode' : 'Dark mode'} className="grid h-12 w-12 place-items-center rounded-full bg-slate-100 text-slate-700 transition active:scale-90 dark:bg-white/10 dark:text-amber-300"><ThemeIcon className="h-6 w-6" /></button>
        <button type="button" onClick={restart} className="flex h-12 items-center gap-2 rounded-full bg-slate-100 px-5 text-base font-bold text-slate-700 active:scale-95 dark:bg-white/10 dark:text-slate-200"><LuX className="h-5 w-5" />Start over</button>
      </div>
    </header>
  );

  const lineTotal = (l) => (l.unitPriceCents + l.modifiersCents) * l.quantity;
  // Wide screens: the basket sits on the right. Narrow screens: a floating bar at the bottom.
  const cartPanel = (
    <aside className="hidden w-[340px] shrink-0 flex-col border-l border-slate-200/70 bg-white dark:border-white/10 dark:bg-[#12141a] xl:flex" aria-label="Your order">
      <div className="flex items-center justify-between px-5 pb-2 pt-5">
        <h2 className="text-2xl font-black">Your order</h2>
        {bill.itemCount > 0 && <span key={bump} className="ko-bump rounded-full bg-[var(--accent)] px-3 py-1 text-sm font-bold text-white">{bill.itemCount}</span>}
      </div>
      {!cart.lines.length ? (
        <div className={`flex flex-1 flex-col items-center justify-center px-8 text-center ${muted}`}>
          <span aria-hidden className="ko-float text-6xl">{foodEmoji(sections[0]?.products?.[0]?.name)}</span>
          <p className="mt-4 text-lg font-semibold">Your basket is empty</p>
          <p className="text-sm">Tap a dish to add it.</p>
        </div>
      ) : (
        <ul className="flex-1 space-y-2 overflow-y-auto px-4 py-2">
          {cart.lines.map((l) => (
            <li key={l.key} className="ko-fade-up flex gap-3 rounded-2xl bg-slate-50 p-2.5 dark:bg-white/5">
              <ItemImage product={{ name: l.name, imageUrl: l.imageUrl }} className="h-14 w-14 shrink-0 rounded-xl text-2xl" />
              <div className="min-w-0 flex-1">
                <p className="truncate text-sm font-bold">{l.name}{l.variantName ? ` (${l.variantName})` : ''}</p>
                {l.modifierNames.length > 0 && <p className={`truncate text-xs ${muted}`}>{l.modifierNames.join(', ')}</p>}
                <div className="mt-1 flex items-center justify-between">
                  <Stepper value={l.quantity} onChange={(q) => cart.setQty(l.key, q)} />
                  <span className="text-sm font-black tabular-nums">{money(lineTotal(l), currency)}</span>
                </div>
              </div>
            </li>
          ))}
        </ul>
      )}
      <div className="border-t border-slate-200/70 p-5 dark:border-white/10">
        {bill.savingsCents > 0 && <p className="mb-2 flex justify-between text-sm font-bold text-rose-600 dark:text-rose-400"><span>You save</span><span>{money(bill.savingsCents, currency)}</span></p>}
        <p className="flex items-baseline justify-between"><span className={`text-base font-semibold ${muted}`}>Total</span><span className="text-3xl font-black tabular-nums">{money(bill.totalCents, currency)}</span></p>
        <button type="button" disabled={!cart.lines.length} onClick={() => setStage('review')} className="mt-4 flex w-full items-center justify-center gap-2 rounded-2xl bg-[var(--accent)] py-4 text-xl font-black text-white shadow-lg transition active:scale-[0.98] disabled:opacity-40">Review &amp; pay<LuArrowRight className="h-6 w-6" /></button>
      </div>
    </aside>
  );

  const basketBar = cart.lines.length > 0 && (
    <footer className="px-5 pb-4 pt-2 xl:hidden">
      <div key={bump} className="ko-bump flex items-center gap-4 rounded-3xl bg-slate-900 py-2.5 pl-3 pr-2.5 text-white shadow-[0_20px_50px_-15px_rgba(15,23,42,0.6)] dark:bg-white dark:text-slate-900">
        <div className="flex -space-x-3">
          {cart.lines.slice(-4).map((l) => <ItemImage key={l.key} product={{ name: l.name, imageUrl: l.imageUrl }} className="h-11 w-11 rounded-full text-xl ring-[3px] ring-slate-900 dark:ring-white" />)}
        </div>
        <div className="flex-1">
          <p className="text-sm font-semibold opacity-70">{bill.itemCount} item{bill.itemCount === 1 ? '' : 's'}{bill.savingsCents > 0 ? ` · you save ${money(bill.savingsCents, currency)}` : ''}</p>
          <p className="text-2xl font-black tabular-nums">{money(bill.totalCents, currency)}</p>
        </div>
        {stage === 'menu' && <button type="button" onClick={() => setStage('review')} className="flex items-center gap-2 rounded-2xl bg-[var(--accent)] px-7 py-4 text-xl font-black text-white active:scale-95">Review &amp; pay<LuArrowRight className="h-6 w-6" /></button>}
      </div>
    </footer>
  );

  if (stage === 'review') {
    const payLabel = method === 'card' ? `Pay ${money(bill.totalCents, currency)} by card` : `Place order · ${money(bill.totalCents, currency)}`;
    const field = 'mt-2 w-full rounded-2xl border-2 border-transparent bg-white px-5 py-4 text-xl ring-1 ring-slate-900/5 focus:border-[var(--accent)] focus:outline-none dark:bg-[#181b22] dark:ring-white/10';
    return shell(
      <>
        {header}
        <div className="flex min-h-0 flex-1">
          <div className="flex-1 overflow-y-auto px-8 py-6">
            <div className="mx-auto max-w-5xl">
              <button type="button" onClick={() => setStage('menu')} className={`mb-4 flex items-center gap-2 rounded-full px-4 py-2.5 text-base font-bold ${surface} active:scale-95`}><LuArrowLeft className="h-5 w-5" />Add more</button>
              <h1 className="ko-fade-up text-4xl font-black tracking-tight">Review your order</h1>
              {!cart.lines.length && <p className={`mt-6 text-xl ${muted}`}>Your basket is empty.</p>}
              <ul className="mt-5 space-y-3">
                {cart.lines.map((l, i) => (
                  <li key={l.key} style={{ animationDelay: `${i * 40}ms` }} className={`ko-fade-up flex items-center gap-4 rounded-3xl p-3 pr-4 ${surface}`}>
                    <ItemImage product={{ name: l.name, imageUrl: l.imageUrl }} className="h-20 w-20 shrink-0 rounded-2xl text-3xl" />
                    <div className="min-w-0 flex-1">
                      <p className="text-xl font-extrabold">{l.name}{l.variantName ? ` (${l.variantName})` : ''}</p>
                      {(l.modifierNames.length > 0 || l.notes) && <p className={`text-sm ${muted}`}>{[...l.modifierNames, l.notes].filter(Boolean).join(' · ')}</p>}
                      {bill.lineLabels?.[i]?.length > 0 && <p className="mt-1 w-max rounded-full bg-rose-100 px-3 py-0.5 text-xs font-bold text-rose-700 dark:bg-rose-500/20 dark:text-rose-300">{bill.lineLabels[i].join(' · ')}</p>}
                    </div>
                    <Stepper value={l.quantity} onChange={(q) => cart.setQty(l.key, q)} size="lg" />
                    <p className="w-28 text-right text-xl font-black tabular-nums">{money(lineTotal(l), currency)}</p>
                    <button type="button" aria-label={`Remove ${l.name}`} onClick={() => cart.remove(l.key)} className="grid h-11 w-11 place-items-center rounded-full text-slate-400 hover:bg-slate-100 dark:hover:bg-white/10"><LuTrash2 className="h-5 w-5" /></button>
                  </li>
                ))}
              </ul>
              {upsell.length > 0 && cart.lines.length > 0 && (
                <section className="mt-8">
                  <h2 className="flex items-center gap-2 text-2xl font-black"><LuSparkles className="h-6 w-6 text-[var(--accent)]" />Goes great with…</h2>
                  <div className="mt-3 grid grid-cols-[repeat(auto-fill,minmax(190px,1fr))] gap-4">{upsell.map((p, i) => <ProductCard key={p.id} index={i} product={p} offers={menu.offers} currency={currency} onPick={pick} />)}</div>
                </section>
              )}
              <div className="mt-8 grid gap-5 md:grid-cols-2">
                {s.askName && (
                  <label className="block"><span className="text-lg font-bold">Name for your order <span className={`font-normal ${muted}`}>(optional)</span></span>
                    <input value={cart.customerName} onChange={(e) => cart.setField('customerName', e.target.value.slice(0, 40))} className={field} /></label>
                )}
                {cart.orderType === 'DINE_IN' && (
                  <label className="block"><span className="text-lg font-bold">Table tent number <span className={`font-normal ${muted}`}>(if you took one)</span></span>
                    <input inputMode="numeric" value={cart.tent} onChange={(e) => cart.setField('tent', e.target.value.replace(/[^0-9A-Za-z]/g, '').slice(0, 10))} className={field} /></label>
                )}
              </div>
            </div>
          </div>
          <aside className="flex w-[380px] shrink-0 flex-col border-l border-slate-200/70 bg-white p-6 dark:border-white/10 dark:bg-[#12141a]">
            <h2 className="text-xl font-black">How would you like to pay?</h2>
            <div className="mt-3 space-y-3">
              {options.map((o) => {
                const on = method === o;
                const card = o === 'card';
                const I = card ? LuCreditCard : LuStore;
                return (
                  <button type="button" key={o} aria-pressed={on} onClick={() => setPayWith(o)} className={`relative flex w-full items-center gap-4 rounded-2xl border-2 p-4 text-left transition active:scale-[0.98] ${on ? 'border-[var(--accent)] bg-[var(--accent-soft)]' : 'border-slate-200 dark:border-white/10'}`}>
                    <span className={`grid h-12 w-12 shrink-0 place-items-center rounded-xl ${card ? 'bg-gradient-to-br from-indigo-500 to-sky-500' : 'bg-gradient-to-br from-amber-400 to-orange-500'} text-white`}><I className="h-6 w-6" /></span>
                    <span className="flex-1"><span className="block text-lg font-black">{card ? 'Card here' : 'At the counter'}</span><span className={`block text-sm ${muted}`}>{card ? 'Tap, insert or swipe on the reader' : 'Cash or card when you collect'}</span></span>
                    <span className={`grid h-7 w-7 place-items-center rounded-full border-2 ${on ? 'border-[var(--accent)] bg-[var(--accent)] text-white' : 'border-slate-300 dark:border-white/20'}`}>{on && <LuCheck className="h-4 w-4" />}</span>
                  </button>
                );
              })}
            </div>
            <div className="mt-auto pt-6 [&_dl]:!text-inherit">
              <Totals bill={bill} currency={currency} big />
              {error && <p role="alert" className="ko-shake mt-4 rounded-2xl bg-red-50 px-4 py-3 text-base font-semibold text-red-700 dark:bg-red-500/15 dark:text-red-300">{error}</p>}
              <button type="button" disabled={!cart.lines.length || place.isPending} onClick={submit} className="mt-5 flex w-full items-center justify-center gap-3 rounded-2xl bg-[var(--accent)] py-5 text-2xl font-black text-white shadow-[0_18px_36px_-14px_var(--accent)] active:scale-[0.99] disabled:opacity-40">
                {method === 'card' ? <LuCreditCard className="h-7 w-7" /> : <LuCheck className="h-7 w-7" />}
                {place.isPending ? 'Placing your order…' : payLabel}
              </button>
            </div>
          </aside>
        </div>
      </>,
    );
  }

  // Menu
  const q = query.trim().toLowerCase();
  const results = q ? menu.products.filter((p) => p.name.toLowerCase().includes(q) || (p.description || '').toLowerCase().includes(q)) : null;
  const shown = results || current?.products || [];
  const subtitle = results ? `${results.length} result${results.length === 1 ? '' : 's'} for “${query.trim()}”`
    : current?.deals ? 'Limited-time offers' : current?.id === '__combos' ? 'More food, better price' : current?.id === '__popular' ? 'What everyone is ordering' : `${shown.length} dish${shown.length === 1 ? '' : 'es'}`;
  return shell(
    <>
      {header}
      <div className="flex min-h-0 flex-1">
        <nav className="ko-scroll w-[124px] shrink-0 overflow-y-auto border-r border-slate-200/70 bg-white px-2 py-3 dark:border-white/10 dark:bg-[#12141a]" aria-label="Menu sections">
          {sections.map((x) => {
            const on = !results && x.id === current?.id;
            // Only our own section icons are components; a category's own `icon` is a name string from the back office.
            const I = typeof x.icon === 'function' ? x.icon : null;
            const thumb = x.imageUrl || x.products.find((p) => p.imageUrl)?.imageUrl;
            return (
              <button type="button" key={x.id} aria-current={on ? 'true' : undefined} onClick={() => { setSection(x.id); setQuery(''); }} className={`relative mb-1 flex w-full flex-col items-center gap-1.5 rounded-2xl px-1 py-2.5 text-center transition active:scale-95 ${on ? 'bg-[var(--accent-soft)]' : 'hover:bg-slate-50 dark:hover:bg-white/5'}`}>
                {on && <span aria-hidden className="absolute left-0 top-1/2 h-10 w-1 -translate-y-1/2 rounded-r-full bg-[var(--accent)]" />}
                <span className={`grid h-16 w-16 place-items-center overflow-hidden rounded-2xl transition ${on ? 'shadow-lg ring-2 ring-[var(--accent)]' : 'ring-1 ring-slate-900/5 dark:ring-white/10'} ${I ? (on ? 'bg-[var(--accent)]' : 'bg-slate-100 dark:bg-white/10') : ''}`}>
                  {I ? <I className={`h-7 w-7 ${on ? 'text-white' : 'text-[var(--accent)]'}`} /> : thumb ? <img src={thumb} alt="" className="h-full w-full object-cover" /> : <span aria-hidden className="text-3xl">{foodEmoji(x.name)}</span>}
                </span>
                <span className={`line-clamp-2 text-[13px] font-bold leading-tight ${on ? 'text-slate-900 dark:text-white' : 'text-slate-600 dark:text-slate-300'}`}>{x.name}</span>
              </button>
            );
          })}
        </nav>
        <main className="ko-scroll flex-1 overflow-y-auto px-6 pb-6 pt-5">
          <div key={results ? 'search' : current?.id} className="ko-fade-up mb-4 flex items-end justify-between gap-4">
            <div>
              <h1 className="text-3xl font-black tracking-tight">{results ? 'Search' : current?.name}</h1>
              <p className={`text-base ${muted}`}>{subtitle}</p>
            </div>
          </div>
          {!results && current?.deals && <div className="mb-5"><OfferCards offers={menu.offers} products={menu.products} currency={currency} onPick={pick} /></div>}
          {results && !results.length && <p className={`py-16 text-center text-xl ${muted}`}>Nothing matches. Try another word.</p>}
          <div key={`g-${results ? q : current?.id}`} className="grid grid-cols-[repeat(auto-fill,minmax(190px,1fr))] gap-4">
            {shown.map((p, i) => <ProductCard key={p.id} index={i} product={p} offers={menu.offers} currency={currency} onPick={pick} />)}
          </div>
        </main>
        {cartPanel}
      </div>
      {basketBar}
    </>,
  );
}
