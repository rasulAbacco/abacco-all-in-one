import { useCallback, useMemo, useRef, useState } from 'react';
import { api, newKey } from '../../shared/api/client.js';
import { useAuth } from '../../shared/auth/AuthContext.jsx';
import { useHotkeys } from '../../shared/hooks/useHotkeys.js';
import { useBarcodeScanner } from '../../shared/hooks/useBarcodeScanner.js';
import { barcodeCandidates, parseScaleLabel } from '../../shared/utils/barcode.js';
import { computeBill } from '../../shared/utils/pricing.js';
import { applyPromotions } from '../../shared/utils/promotions.js';
import { money, qty as fmtQty } from '../../shared/utils/format.js';
import { Button, ErrorText, Input, Modal, Spinner } from '../../shared/ui/index.jsx';
import { bridge } from '../../shared/bridge/bridge.js';
import { PaymentModal } from '../../shared/pos/PaymentModal.jsx';
import { ReceiptModal } from '../../shared/pos/Receipt.jsx';
import { useManagerOverride } from '../../shared/pos/ManagerOverride.jsx';
import { Thumb, TileImage } from '../../shared/components/ImageField.jsx';
import { buildIndex, usePosData } from '../../shared/pos/usePosData.js';
import { queueSale, flushOutbox } from '../../offline/outbox.js';
import { Icon } from '../../shared/ui/icons.jsx';
import { POSLayout } from '../../layouts/POSLayout.jsx';
import { useShellStore } from '../../store/session.store.js';
import { TaxSetupNotice } from '../../shared/pos/TaxSetupNotice.jsx';
import { taxRowLabel } from '../../shared/utils/taxTerms.js';
import { tradeApi } from './modules/trade/api/trade.api.js';
import { MEASURE_PRESETS, STANDING_LABEL, measureKind, roundQty, tradeUnitPrice } from './modules/trade/utils/trade.rules.js';

const WIDTHS = { hidden: 0, compact: 300, wide: 420 };
const beep = (ok = true) => { try { const a = new AudioContext(); const o = a.createOscillator(); o.frequency.value = ok ? 880 : 220; o.connect(a.destination); o.start(); setTimeout(() => { o.stop(); a.close(); }, ok ? 80 : 250); } catch { /* audio unavailable */ } };

/**
 * Full-screen till (supermarket, hardware, sports, produce, liquor, and counter mode for coffee/juice/hotel).
 * Keyboard map: F2 search · F3 bill width · F4 hold · F7 scanner setup · F8 pay · F9 held bills · Esc close.
 * Prices shown are a preview from the shared pricing engine; the server recomputes every bill.
 */
export function RetailPos({ mode = 'retail' }) {
  const { ent, can } = useAuth();
  const { theme, toggleTheme } = useShellStore();
  const bid = ent.businessId;
  const cur = ent.currency;
  const pos = usePosData(bid);
  const [cart, setCart] = useState([]);
  const [customer, setCustomer] = useState(null);
  const [billDiscount, setBillDiscount] = useState(null);
  const [coupon, setCoupon] = useState(null); // { code, name, type, value, minSpendCents } checked with the server
  const [catId, setCatId] = useState(null);
  const [search, setSearch] = useState('');
  const [width, setWidth] = useState(() => localStorage.getItem('abacco.pos.billWidth') || 'wide');
  const [modal, setModal] = useState(null); // pay | held | scale | scanner | discount | customer | receipt
  const [scaleItem, setScaleItem] = useState(null);
  const [receipt, setReceipt] = useState(null);
  const [held, setHeld] = useState([]);
  const [error, setError] = useState(null);
  const [busy, setBusy] = useState(false);
  const [flash, setFlash] = useState(null);
  const [activeOrder, setActiveOrder] = useState(null); // a resumed held bill, paid against the server order
  const [saleNo, setSaleNo] = useState(0); // new payment screen (no tenders left over) for every sale
  const [ageOk, setAgeOk] = useState(0); // highest minimum age the cashier has checked ID for on this sale
  const [ageAsk, setAgeAsk] = useState(null); // { p, quantity, priceCents } waiting for the ID check
  const searchRef = useRef(null);
  const clientIdRef = useRef(newKey());
  const override = useManagerOverride();
  const scanCfg = JSON.parse(localStorage.getItem('abacco.scanner') || '{"prefix":"","suffix":""}');

  const products = useMemo(() => pos.data?.products || [], [pos.data]);
  const byId = useMemo(() => new Map(products.map((p) => [p.id, p])), [products]);
  // Fee items (bottle deposits, bag fee) are added by the till, not picked from the grid.
  const bagFee = products.find((p) => p.attributes?.role === 'fee');
  const index = useMemo(() => buildIndex(products), [products]);
  const methods = (pos.data?.paymentMethods || []).map((m) => m.method).filter((m) => !['LOYALTY', 'STORE_CREDIT', 'EXCHANGE'].includes(m));
  const visible = useMemo(() => {
    const q = search.trim().toLowerCase();
    return products.filter((p) => p.isAvailable !== false && !p.attributes?.role && (!catId || p.categoryId === catId) && (!q || p.name.toLowerCase().includes(q) || [p.sku, p.barcode, p.shortCode, p.plu].some((c) => c && String(c).toLowerCase() === q)));
  }, [products, catId, search]);
  const quickKeys = products.filter((p) => p.isQuickKey && !p.attributes?.role).slice(0, 12);

  // Container deposits follow their item: quantity × containers per unit, one line per deposit item.
  const deposits = useMemo(() => {
    const m = new Map();
    for (const l of cart) {
      const d = !l.locked && byId.get(byId.get(l.productId)?.attributes?.depositProductId);
      if (!d) continue;
      const units = l.quantity * Number(byId.get(l.productId).attributes.depositUnits || 1);
      const cur = m.get(d.id);
      m.set(d.id, cur ? { ...cur, quantity: cur.quantity + units } : { key: `dep-${d.id}`, productId: d.id, name: d.name, quantity: units, priceCents: d.priceCents, unit: 'each', taxRates: d.taxRates, discountPercent: 0, deposit: true });
    }
    return [...m.values()];
  }, [cart, byId]);
  // Contractor on trade terms (Hardware store): new lines at list price show the trade price; the server applies the
  // same rule (order hook) when the bill is saved. Resumed bills are already priced by the server.
  const trade = customer?.trade?.isActive ? customer.trade : null;
  const pricedCart = useMemo(() => (!trade ? cart : cart.map((l) => {
    const p = byId.get(l.productId);
    if (l.locked || !p || l.priceCents !== p.priceCents) return l;
    const price = tradeUnitPrice(p.priceCents, trade.discountPercent);
    return price === l.priceCents ? l : { ...l, priceCents: price, listPriceCents: p.priceCents };
  })), [cart, trade, byId]);
  const allLines = useMemo(() => [...pricedCart, ...deposits], [pricedCart, deposits]);
  // SNAP-eligible part of the bill (EBT SNAP can pay only this much).
  const isSnap = (productId) => byId.get(productId)?.attributes?.snap === true;

  // Promotions (sale prices, member prices, buy X get Y, mix & match): same engine as the server, so the till shows
  // the deal the moment the item is scanned, also offline. The server prices the bill again when it is saved.
  const promotions = useMemo(() => pos.data?.promotions || [], [pos.data]);
  const promo = useMemo(() => applyPromotions(allLines.map((l) => ({ productId: l.productId, categoryId: byId.get(l.productId)?.categoryId, quantity: l.quantity, unitPriceCents: l.priceCents, soldByWeight: l.soldByWeight || byId.get(l.productId)?.soldByWeight })), promotions, { member: !!customer }), [allLines, promotions, customer, byId]);
  const priceWith = useCallback((discount) => computeBill({ lines: allLines.map((l, i) => ({ quantity: l.quantity, unitPriceCents: l.priceCents, discountPercent: l.discountPercent || 0, promoDiscountCents: (l.discountPercent || 0) >= 100 ? 0 : promo.lineDiscountCents[i], taxRates: l.taxRates })), billDiscount: discount, pricesIncludeTax: ent.settings?.pricesIncludeTax, roundingIncrementCents: ent.settings?.roundingIncrementCents }), [allLines, promo, ent.settings]);
  const preview = useMemo(() => {
    if (!coupon) return { ...priceWith(billDiscount), couponOk: false };
    const base = priceWith(null);
    const ok = base.subtotalCents - base.lineDiscountCents >= Number(coupon.minSpendCents || 0);
    return { ...(ok ? priceWith({ type: coupon.type === 'PERCENT' ? 'percent' : 'FLAT', value: Number(coupon.value) }) : base), couponOk: ok };
  }, [priceWith, billDiscount, coupon]);

  const bill = activeOrder ? { ...preview, subtotalCents: activeOrder.subtotalCents, taxCents: activeOrder.taxCents, totalCents: activeOrder.totalCents - activeOrder.paidCents, discountTotalCents: Number(activeOrder.lineDiscountCents || 0) + Number(activeOrder.billDiscountCents || 0) } : preview;
  const snapCents = allLines.reduce((t, l, i) => t + (isSnap(l.productId) ? (bill.lines[i]?.totalCents || 0) : 0), 0);
  const addProduct = (p, quantity = 1, priceCents) => {
    // Age-restricted item: the cashier checks ID once per sale for the highest age needed.
    if (p.ageRestricted && p.ageRestricted > ageOk) { setAgeAsk({ p, quantity, priceCents }); setModal('age'); return; }
    if (p.soldByWeight && quantity === 1 && priceCents === undefined) { setScaleItem(p); setModal('scale'); return; }
    if (activeOrder) {
      const dep = byId.get(p.attributes?.depositProductId);
      const lines = [{ productId: p.id, quantity }, ...(dep ? [{ productId: dep.id, quantity: quantity * Number(p.attributes.depositUnits || 1) }] : [])];
      api.post(`/orders/${activeOrder.id}/lines`, { lines }).then((r) => { loadActive(r.data?.id ? r.data : activeOrder); beep(true); }).catch((e) => { setError(e); beep(false); });
      return;
    }
    setCart((c) => {
      const i = c.findIndex((l) => l.productId === p.id && !p.soldByWeight && l.priceCents === (priceCents ?? p.priceCents));
      if (i >= 0) return c.map((l, j) => (j === i ? { ...l, quantity: l.quantity + quantity } : l));
      return [...c, { key: newKey(), productId: p.id, name: p.name, quantity, priceCents: priceCents ?? p.priceCents, unit: p.unit, taxRates: p.taxRates, discountPercent: p.discountPercent || 0, soldByWeight: p.soldByWeight }];
    });
    setFlash(p.id); setTimeout(() => setFlash(null), 300);
    beep(true);
  };
  const findByCode = (code) => {
    const scale = parseScaleLabel(code);
    // Labels carry a 5-digit, zero-padded PLU (04011); the catalogue stores it as entered (4011).
    if (scale) { const p = index.get(`PLU:${scale.plu}`) || index.get(`PLU:${String(Number(scale.plu))}`); if (p && p.priceCents > 0) return { p, weightFromPrice: scale.priceCents }; }
    for (const c of barcodeCandidates(code)) { const p = index.get(String(c).toUpperCase()); if (p) return { p }; }
    const p = index.get(String(code).toUpperCase());
    return p ? { p } : null;
  };
  const onScan = (code) => {
    if (modal === 'receipt') setModal(null); // scanning the next customer's first item starts the new sale
    const hit = findByCode(code);
    if (!hit) { beep(false); setError(new Error(`No product for code ${code}`)); return; }
    setError(null);
    if (hit.weightFromPrice) { const kg = Math.round((hit.weightFromPrice / hit.p.priceCents) * 1000) / 1000; addProduct(hit.p, kg, hit.p.priceCents); return; }
    addProduct(hit.p);
  };
  useBarcodeScanner(onScan, { prefix: scanCfg.prefix, suffix: scanCfg.suffix, enabled: !modal || modal === 'receipt' });

  /** Attach a customer; a contractor's trade terms and credit come with them (Hardware store). */
  const pickCustomer = async (c) => {
    setModal(null);
    setCustomer(c);
    if (!c || !ent.modules?.includes('tradeAccounts')) return;
    try { const t = await tradeApi.terms(c.id); if (t) setCustomer((cur) => (cur?.id === c.id ? { ...cur, trade: t } : cur)); } catch { /* list prices */ }
  };
  const reset = () => { setCart([]); setCustomer(null); setBillDiscount(null); setCoupon(null); setActiveOrder(null); setAgeOk(0); setSaleNo((n) => n + 1); clientIdRef.current = newKey(); };
  /** Change quantity: on the till for a new bill, on the server for a resumed one. */
  const setQty = async (l, quantity) => {
    if (quantity <= 0) return removeLine(l);
    if (!l.locked) { setCart((c) => c.map((x) => (x.key === l.key ? { ...x, quantity } : x))); return undefined; }
    try { await api.patch(`/orders/${activeOrder.id}/lines/${l.key}`, { quantity }); await loadActive(activeOrder); } catch (e) { setError(e); }
    return undefined;
  };
  /** Remove a line: dropped from a new bill; voided (kept for audit) on a resumed bill. */
  const removeLine = async (l) => {
    if (!l.locked) { setCart((c) => c.filter((x) => x.key !== l.key)); return; }
    try { await override.run((headers) => api.post(`/orders/${activeOrder.id}/lines/${l.key}/void`, { reason: 'Removed at the till' }, { headers })); await loadActive(activeOrder); } catch (e) { setError(e); }
  };
  const loadActive = async (o) => {
    const full = (await api.get(`/orders/${o.id}`)).data;
    setActiveOrder(full);
    if (full.customerId) setCustomer((c) => (c?.id === full.customerId ? c : { id: full.customerId, name: full.customerName }));
    setCart((full.lines || []).filter((l) => l.status === 'ACTIVE').map((l) => ({ key: l.id, productId: l.productId, name: l.name, quantity: Number(l.quantity), priceCents: l.unitPriceCents, unit: l.unit, soldByWeight: l.soldByWeight, taxRates: l.taxRates, discountPercent: Number(l.discountPercent), locked: true, deposit: byId.get(l.productId)?.attributes?.role === 'deposit' })));
  };
  const linesForApi = () => allLines.map((l) => ({ productId: l.productId, quantity: l.quantity, ...(l.discountPercent ? { discountPercent: l.discountPercent } : {}) }));
  const orderType = ent.typeConfig?.orderTypes?.[0] || 'COUNTER';

  // Cash in the tender: kick the drawer through the Bridge (works offline too: the Bridge is on this computer).
  const kickDrawer = (tenders) => { if (bridge.isPaired() && tenders.some((t) => t.method === 'CASH')) bridge.openDrawer().catch(() => {}); };
  const pay = async (tenders, changeCents) => {
    setBusy(true); setError(null);
    const meta = ageOk ? { ageCheck: { minAge: ageOk, checkedAt: new Date().toISOString() } } : {};
    const body = { clientId: clientIdRef.current, orderType, customerId: customer?.id, meta, lines: linesForApi(), ...(coupon ? { couponCode: coupon.code } : {}), billDiscount: !coupon && billDiscount ? { type: billDiscount.type === 'FLAT' ? 'amount' : 'percent', value: billDiscount.value, reason: billDiscount.reason } : null, payments: tenders.map((t) => ({ method: t.method, amountCents: t.amountCents, reference: t.reference })) };
    try {
      if (activeOrder) {
        const r = await override.run((headers) => api.post(`/orders/${activeOrder.id}/payments`, { payments: body.payments, customerId: customer?.id }, { idempotent: `pay-${activeOrder.id}-${clientIdRef.current}`, headers }));
        setReceipt({ order: { ...r.data.order, changeCents: r.data.changeCents }, offline: false });
        kickDrawer(tenders); reset(); setModal('receipt');
        return;
      }
      if (!navigator.onLine) throw new TypeError('offline');
      const r = await override.run((headers) => api.post('/orders/checkout', body, { idempotent: `sale-${clientIdRef.current}`, headers }));
      setReceipt({ order: { ...r.data.order, changeCents: r.data.changeCents }, offline: false });
      kickDrawer(tenders); reset(); setModal('receipt');
    } catch (err) {
      if (err instanceof TypeError) {
        // Network down: queue with the same clientId; the server applies it once when the connection returns.
        if (coupon) { setError(new Error('Coupons need a connection to check them. Take the coupon off to sell offline.')); return; }
        await queueSale(bid, { ...body, clientTotalCents: bill.totalCents, soldAt: new Date().toISOString() });
        kickDrawer(tenders);
        setReceipt({ order: { ...bill, number: null, promotions: promo.applied, lines: allLines.map((l, i) => ({ ...l, lineSubtotalCents: bill.lines[i].lineSubtotalCents, totalCents: bill.lines[i].totalCents })), changeCents }, offline: true });
        reset(); setModal('receipt');
      } else setError(err);
    } finally { setBusy(false); }
  };
  /** Parks the current bill on the server. Returns false (and keeps the bill on screen) when that fails. */
  const hold = async () => {
    if (!cart.length) return true;
    try {
      if (activeOrder) await api.post(`/orders/${activeOrder.id}/hold`, { label: activeOrder.holdLabel || undefined });
      else await api.post('/orders', { clientId: clientIdRef.current, orderType, customerId: customer?.id, ...(coupon && preview.couponOk ? { couponCode: coupon.code } : {}), meta: ageOk ? { ageCheck: { minAge: ageOk } } : {}, lines: linesForApi(), holdLabel: customer?.name || `Bill ${new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}` });
      reset(); setError(null);
      return true;
    } catch (e) { setError(e); return false; }
  };
  const openHeld = async () => { try { const r = await api.get('/orders', { query: { status: 'HELD', limit: 50 } }); setHeld(r.data); setModal('held'); } catch (e) { setError(e); } };
  const resume = async (o) => {
    try {
      // Park whatever is on the till first (a new bill or another resumed one), so nothing is left open or lost.
      if (cart.length && !(await hold())) { setModal(null); return; }
      await api.post(`/orders/${o.id}/resume`, {});
      await loadActive(o);
      setModal(null);
    } catch (e) { setError(e); }
  };

  // Till shortcuts act only on the till itself: with a dialog open (payment, scale, held bills…) F4 must not park
  // the bill behind it. Enter closes the receipt; elsewhere it is left alone so buttons and fields keep working.
  useHotkeys(modal ? {
    Escape: () => setModal(null),
    ...(modal === 'receipt' ? { Enter: () => setModal(null) } : {}),
  } : {
    F2: () => searchRef.current?.focus(),
    F3: () => { const order = ['hidden', 'compact', 'wide']; const next = order[(order.indexOf(width) + 1) % 3]; setWidth(next); localStorage.setItem('abacco.pos.billWidth', next); },
    F4: hold, F7: () => setModal('scanner'), F8: () => cart.length && setModal('pay'), F9: openHeld,
  });

  const shell = (children) => (
    <POSLayout title={ent.typeConfig?.name || 'POS'} businessName={ent.businessName} brand={ent.typeConfig?.theme?.primary || '#2563EB'} theme={theme} onToggleTheme={toggleTheme}
      search={(
        <input ref={searchRef} aria-label="Search products (F2)" placeholder="Search or type code (F2)" className="w-full max-w-md rounded-xl border border-slate-200 bg-white px-3 py-1.5 text-sm placeholder:text-slate-400 dark:border-white/10 dark:bg-white/5 dark:placeholder:text-slate-500" value={search} onChange={(e) => setSearch(e.target.value)}
          onKeyDown={(e) => { if (e.key === 'Enter') { const hit = findByCode(search.trim()) || (visible.length === 1 ? { p: visible[0] } : null); if (hit) { addProduct(hit.p); setSearch(''); } else beep(false); } }} />
      )}
      tools={<>
        {pos.fromCache && <span className="rounded bg-amber-100 px-2 text-xs text-amber-800 dark:bg-amber-500/15 dark:text-amber-300">Offline catalogue</span>}
        {activeOrder && <span className="rounded bg-slate-100 px-2 py-0.5 text-xs dark:bg-white/10">Bill {activeOrder.number}</span>}
        <button type="button" className="rounded-lg px-2 py-1 text-xs text-slate-500 hover:bg-slate-100 dark:text-slate-400 dark:hover:bg-white/5" onClick={() => flushOutbox(bid)}>Sync</button>
      </>}>
      {children}
    </POSLayout>
  );
  if (pos.loading) return shell(<div className="p-8"><Spinner /></div>);
  if (!pos.data) return shell(<div className="p-8"><ErrorText error={pos.error} /></div>);
  const cats = pos.data.categories || [];
  const billW = WIDTHS[width];
  return shell(
    <>
        <nav className="w-36 shrink-0 overflow-y-auto border-r bg-white p-2 text-sm dark:bg-[#151918]" aria-label="Categories">
          <button className={`mb-1 w-full rounded-lg px-2 py-2 text-left ${!catId ? 'bg-[var(--brand)] text-white' : 'hover:bg-slate-100 dark:hover:bg-white/5'}`} onClick={() => setCatId(null)}>All</button>
          {cats.map((c) => <button key={c.id} className={`mb-1 w-full rounded-lg px-2 py-2 text-left ${catId === c.id ? 'bg-[var(--brand)] text-white' : 'hover:bg-slate-100 dark:hover:bg-white/5'}`} onClick={() => setCatId(c.id)}>{c.imageUrl ? <Thumb url={c.imageUrl} name={c.name} size="mr-1.5 inline-block h-6 w-6 align-middle" /> : <span className="mr-1 inline-block h-2 w-2 rounded-full" style={{ background: c.color || '#cbd5e1' }} />}{c.name}</button>)}
        </nav>
        <main className="min-w-0 flex-1 overflow-y-auto p-3">
          {quickKeys.length > 0 && !search && !catId && mode === 'retail' && (
            <div className="mb-3 flex flex-wrap gap-2" aria-label="Quick keys">{quickKeys.map((p) => <button key={p.id} className="rounded-lg border bg-white px-3 py-2 text-sm font-medium hover:border-[var(--brand)] dark:bg-[#151918]" onClick={() => addProduct(p)}>{p.name}</button>)}</div>
          )}
          <div className="grid gap-2" style={{ gridTemplateColumns: `repeat(auto-fill, minmax(${billW > 350 ? 140 : 160}px, 1fr))` }}>
            {visible.map((p) => {
              const inCart = cart.filter((l) => l.productId === p.id).reduce((a, l) => a + (p.soldByWeight ? 1 : l.quantity), 0);
              const low = p.trackStock && p.stock <= (p.lowStockThreshold || 0);
              return (
                <button key={p.id} onClick={() => addProduct(p)} className={`relative flex flex-col rounded-2xl border bg-white p-3 text-left transition hover:border-[var(--brand)] dark:bg-[#151918] ${flash === p.id ? 'ring-2 ring-[var(--brand)]' : ''}`}>
                  {p.discountPercent > 0 && <span className="absolute right-2 top-2 z-10 rounded bg-red-600 px-1.5 text-xs text-white">-{p.discountPercent}%</span>}
                  {inCart > 0 && <span className="absolute left-2 top-2 z-10 rounded-full bg-[var(--brand)] px-1.5 text-xs text-white">{inCart}</span>}
                  {p.imageUrl && <TileImage url={p.imageUrl} />}
                  <span className={`${p.imageUrl ? 'mt-1' : 'mt-3'} line-clamp-2 text-sm font-medium`}>{p.name}</span>
                  <span className="mt-1 text-xs text-slate-500 dark:text-slate-400">{p.sku || p.barcode || p.plu || ''}</span>
                  <span className="mt-auto pt-2 font-semibold tabular-nums">{money(p.priceCents, cur)}{p.soldByWeight ? `/${p.unit}` : ''}</span>
                  {low && <span className="text-xs text-red-600 dark:text-red-400">{p.stock <= 0 ? 'Out of stock' : `Only ${fmtQty(p.stock)} left`}</span>}
                </button>
              );
            })}
            {!visible.length && <p className="col-span-full p-6 text-center text-sm text-slate-500 dark:text-slate-400">No products match.</p>}
          </div>
        </main>
        {billW > 0 && (
          <aside className="flex shrink-0 flex-col border-l bg-white dark:bg-[#151918]" style={{ width: billW }} aria-label="Current bill">
            <div className="flex items-center justify-between border-b px-3 py-2 text-sm">
              <span className="inline-flex items-center gap-1">
                <button className="inline-flex items-center gap-1.5 rounded-lg border px-2 py-1 hover:bg-slate-50 dark:hover:bg-white/5" onClick={() => setModal('customer')}><Icon name={customer ? 'user' : 'plus'} className="h-3.5 w-3.5" />{customer ? customer.name : 'Customer'}</button>
                {trade && <span className="whitespace-nowrap rounded bg-[var(--brand)]/10 px-1.5 py-0.5 text-[11px] font-semibold text-[var(--brand)]" title={`Trade price: ${trade.discountPercent}% off list`} data-trade>Trade −{trade.discountPercent}%</span>}
                {customer && !activeOrder && <button type="button" aria-label="Remove customer" className="rounded px-1 text-slate-400 hover:text-slate-700 dark:hover:text-slate-200" onClick={() => setCustomer(null)}>×</button>}
              </span>
              {bagFee && <button type="button" className="rounded-lg border px-2 py-1 text-xs hover:bg-slate-50 dark:hover:bg-white/5" onClick={() => addProduct(bagFee)} title={`${bagFee.name} ${money(bagFee.priceCents, cur)}`}>+ Bag {money(bagFee.priceCents, cur)}</button>}
              <button className="text-slate-500 hover:text-slate-800 dark:text-slate-400 dark:hover:text-slate-100" onClick={() => setModal('coupon')}>{coupon || activeOrder?.couponCode ? `Coupon ${coupon?.code || activeOrder.couponCode}` : '+ Coupon'}</button>
              <button className="text-slate-500 hover:text-slate-800 dark:text-slate-400 dark:hover:text-slate-100" onClick={() => setModal('discount')}>{billDiscount ? `Discount ${billDiscount.type === 'FLAT' ? money(billDiscount.value, cur) : `${billDiscount.value}%`}` : '+ Discount'}</button>
            </div>
            <ul className="min-h-0 flex-1 overflow-y-auto">
              {allLines.map((l, i) => {
                const p = byId.get(l.productId);
                const weighed = l.soldByWeight || p?.soldByWeight;
                return (
                  <li key={l.key} className={`border-b px-3 py-2 text-sm ${l.deposit ? 'bg-slate-50 dark:bg-white/[0.02]' : ''}`} data-line={l.name}>
                    <div className="flex items-start justify-between gap-2">
                      <span className={l.deposit ? 'text-slate-600 dark:text-slate-300' : 'font-medium'}>{l.name}
                        {isSnap(l.productId) && <span className="ml-1.5 rounded bg-emerald-100 px-1 text-[10px] font-semibold text-emerald-800 dark:bg-emerald-500/15 dark:text-emerald-300" title="SNAP eligible">SNAP</span>}
                        {p?.ageRestricted ? <span className="ml-1.5 rounded bg-amber-100 px-1 text-[10px] font-semibold text-amber-800 dark:bg-amber-500/15 dark:text-amber-300">{p.ageRestricted}+</span> : null}
                      </span>
                      <span className="tabular-nums">{money(bill.lines[i]?.lineSubtotalCents - bill.lines[i]?.lineDiscountCents, cur)}</span>
                    </div>
                    {promo.lineDiscountCents[i] > 0 && (l.discountPercent || 0) < 100 && <div className="mt-0.5 flex justify-between text-xs font-medium text-green-700 dark:text-green-400" data-promo><span>{promo.lineLabels[i].join(' + ')}</span><span className="tabular-nums">-{money(promo.lineDiscountCents[i], cur)}</span></div>}
                    <div className="mt-1 flex items-center gap-2 text-slate-500 dark:text-slate-400">
                      {l.deposit && !l.locked ? <span className="tabular-nums text-xs">{fmtQty(l.quantity)} × {money(l.priceCents, cur)} · follows its item</span> : <>
                        {!weighed ? <>
                          <button type="button" aria-label={`One less ${l.name}`} className="grid h-8 w-8 place-items-center rounded-lg border text-base hover:bg-slate-50 dark:hover:bg-white/5" onClick={() => setQty(l, l.quantity - 1)}>−</button>
                          <span className="w-8 text-center tabular-nums">{fmtQty(l.quantity)}</span>
                          <button type="button" aria-label={`One more ${l.name}`} className="grid h-8 w-8 place-items-center rounded-lg border text-base hover:bg-slate-50 dark:hover:bg-white/5" onClick={() => setQty(l, l.quantity + 1)}>+</button>
                        </> : <span className="tabular-nums">{fmtQty(l.quantity)} {l.unit || p?.unit || ''}</span>}
                        <span className="text-xs">× {l.listPriceCents ? <span className="mr-1 text-slate-400 line-through">{money(l.listPriceCents, cur)}</span> : null}{money(l.priceCents, cur)}{weighed ? `/${l.unit || p?.unit || ''}` : ''}</span>
                        <button type="button" aria-label={`Remove ${l.name}`} title="Remove item" className="ml-auto inline-flex items-center gap-1 rounded-lg border border-red-200 px-2 py-1 text-xs font-medium text-red-600 hover:bg-red-50 dark:border-red-500/30 dark:text-red-400 dark:hover:bg-red-500/10" onClick={() => removeLine(l)}><Icon name="trash" className="h-3.5 w-3.5" />Remove</button>
                      </>}
                    </div>
                  </li>
                );
              })}
              {!cart.length && <li className="p-6 text-center text-sm text-slate-500 dark:text-slate-400">Scan or tap a product to start.</li>}
            </ul>
            <dl className="space-y-1 border-t px-3 py-2 text-sm">
              <div className="flex justify-between"><dt>Subtotal</dt><dd className="tabular-nums">{money(bill.subtotalCents, cur)}</dd></div>
              {bill.discountTotalCents > 0 && <div className="flex justify-between text-green-700 dark:text-green-400"><dt>You save</dt><dd className="tabular-nums">-{money(bill.discountTotalCents, cur)}</dd></div>}
              {coupon && !activeOrder && !preview.couponOk && <p className="text-xs text-amber-700 dark:text-amber-300" role="status">Coupon {coupon.code} needs a spend of {money(coupon.minSpendCents, cur)}.</p>}
              <div className="flex justify-between"><dt>{taxRowLabel(ent, ent.settings?.pricesIncludeTax)}</dt><dd className="tabular-nums">{money(bill.taxCents, cur)}</dd></div>
              <div className="flex justify-between text-xl font-bold"><dt>Total</dt><dd className="tabular-nums">{money(bill.totalCents, cur)}</dd></div>
              {trade && (
                <p className={`text-xs ${trade.status === 'ok' ? 'text-slate-500 dark:text-slate-400' : 'text-red-600 dark:text-red-400'}`} data-account>
                  On account: owes {money(trade.balanceCents, cur)}{trade.availableCents !== null ? ` · credit left ${money(trade.availableCents, cur)}` : ''}{trade.status !== 'ok' ? ` · ${trade.status === 'overdue' ? `overdue ${trade.overdueDays} days` : STANDING_LABEL[trade.status]}` : ''}
                </p>
              )}
            </dl>
            <TaxSetupNotice products={pos.data.products} ent={ent} canManage={can('tax.rate.manage')} />
            <ErrorText error={error} />
            <div className="grid grid-cols-3 gap-2 p-3">
              <Button variant="secondary" onClick={hold} disabled={!cart.length}>Hold F4</Button>
              <Button variant="secondary" onClick={openHeld}>Held F9</Button>
              <Button variant="secondary" onClick={() => (activeOrder ? hold() : reset())} disabled={!cart.length}>{activeOrder ? 'Park' : 'Clear'}</Button>
              <Button size="lg" className="col-span-3" disabled={!cart.length} onClick={() => setModal('pay')}>Pay {money(bill.totalCents, cur)} · F8</Button>
            </div>
          </aside>
        )}

      <PaymentModal key={saleNo} open={modal === 'pay'} limits={{ EBT_SNAP: snapCents }} dueCents={bill.totalCents} currency={cur} methods={methods.length ? methods : ['CASH', 'CARD']} busy={busy} error={error} onClose={() => setModal(null)} onPay={pay} />
      <ReceiptModal open={modal === 'receipt'} order={receipt?.order} offline={receipt?.offline} business={ent} onClose={() => setModal(null)} />
      <ScaleModal item={modal === 'scale' ? scaleItem : null} currency={cur} onClose={() => setModal(null)} onAdd={(kg) => { addProduct(scaleItem, kg, scaleItem.priceCents); setModal(null); }} />
      <Modal open={modal === 'held'} title="Held bills" onClose={() => setModal(null)}>
        {!held.length ? <p className="text-sm text-slate-500 dark:text-slate-400">No held bills.</p> : <ul className="space-y-2">{held.map((o) => <li key={o.id}><button className="flex w-full justify-between rounded-xl border p-3 text-left hover:bg-slate-50 dark:hover:bg-white/5" onClick={() => resume(o)}><span>{o.holdLabel || o.number}</span><span className="tabular-nums">{money(o.totalCents, cur)}</span></button></li>)}</ul>}
      </Modal>
      {modal === 'coupon' && <CouponModal open current={coupon?.code || activeOrder?.couponCode} subtotalCents={preview.subtotalCents - preview.lineDiscountCents} currency={cur} onClose={() => setModal(null)}
        onApply={async (c) => {
          if (activeOrder) { const r = await api.put(`/orders/${activeOrder.id}/coupon`, { code: c?.code ?? null }); await loadActive(r.data); }
          else { setCoupon(c); if (c) setBillDiscount(null); }
          setModal(null);
        }} />}
      <DiscountModal open={modal === 'discount'} current={billDiscount} onClose={() => setModal(null)} onApply={(d) => { setBillDiscount(d); setModal(null); }} />
      <CustomerModal open={modal === 'customer'} onClose={() => setModal(null)} onPick={pickCustomer} />
      <ScannerSetup open={modal === 'scanner'} onClose={() => setModal(null)} />
      <AgeCheckModal ask={modal === 'age' ? ageAsk : null} onCancel={() => { setAgeAsk(null); setModal(null); }}
        onConfirm={() => { const a = ageAsk; setAgeOk((v) => Math.max(v, a.p.ageRestricted)); setAgeAsk(null); setModal(null); addProduct({ ...a.p, ageRestricted: 0 }, a.quantity, a.priceCents); }} />
      {override.modal}
    </>,
  );
}

/** ID check for an age-restricted item: shows the latest birth date allowed today. */
function AgeCheckModal({ ask, onCancel, onConfirm }) {
  if (!ask) return null;
  const age = ask.p.ageRestricted;
  const d = new Date(); d.setFullYear(d.getFullYear() - age);
  return (
    <Modal open title="Check ID" onClose={onCancel} footer={<><Button variant="secondary" onClick={onCancel}>Don't sell</Button><Button onClick={onConfirm}>ID checked, add item</Button></>}>
      <p className="text-sm"><b>{ask.p.name}</b> can only be sold to customers aged {age} or over.</p>
      <p className="mt-3 rounded-xl bg-amber-50 p-3 text-center text-amber-900 dark:bg-amber-500/10 dark:text-amber-200">Born on or before<br /><span className="text-2xl font-bold tabular-nums">{d.toLocaleDateString(undefined, { year: 'numeric', month: 'short', day: 'numeric' })}</span></p>
      <p className="mt-2 text-xs text-slate-500 dark:text-slate-400">The check is saved with the sale. You are asked once per sale.</p>
    </Modal>
  );
}

/**
 * Quantity for an item sold by measure: cut to length (cable, pipe, rope, chain: metres) or weighed (nails, produce:
 * kg / lb). Quick buttons for common amounts; weighed items can read a paired scale through the Device Bridge.
 */
function ScaleModal({ item, currency, onClose, onAdd }) {
  const [w, setW] = useState('');
  const [scaleErr, setScaleErr] = useState(null);
  if (!item) return null;
  const kind = measureKind(item.unit) || 'weight';
  const length = kind === 'length';
  const readScale = async () => {
    setScaleErr(null);
    try {
      const r = await bridge.readScale();
      if (!r.stable) { setScaleErr(new Error('Weight is not stable yet. Try again.')); return; }
      if (r.negative || !(r.weightKg > 0)) { setScaleErr(new Error('Nothing on the scale (or it needs zeroing).')); return; }
      const want = /lb/i.test(item.unit) ? 'lb' : 'kg';
      // Use the reading in the scale's own unit when it matches the price unit (no rounding through kg).
      setW(String(r.unit === want && r.weight > 0 ? r.weight : want === 'lb' ? Math.round((r.weightKg / 0.45359237) * 1000) / 1000 : r.weightKg));
    } catch (e) { setScaleErr(e); }
  };
  const amount = Number(String(w).replace(',', '.'));
  const add = (q) => { if (q > 0) { onAdd(roundQty(q)); setW(''); } };
  return (
    <Modal open title={`${length ? 'Cut' : 'Weigh'} ${item.name}`} onClose={onClose} footer={<Button disabled={!(amount > 0)} onClick={() => add(amount)}>Add {amount > 0 ? `${roundQty(amount)} ${item.unit} · ${money(Math.round(roundQty(amount) * item.priceCents), currency)}` : ''}</Button>}>
      {!length && bridge.isPaired() && <Button variant="secondary" className="mb-2" onClick={readScale}>Read scale</Button>}<ErrorText error={scaleErr} />
      <div className="mb-3 flex flex-wrap gap-2" aria-label="Quick amounts">
        {MEASURE_PRESETS[kind].map((q) => <button key={q} type="button" className="rounded-lg border px-3 py-1.5 text-sm hover:border-[var(--brand)] dark:border-white/10" onClick={() => setW(String(q))}>{q} {item.unit}</button>)}
      </div>
      <Input label={`${length ? 'Length' : 'Weight'} (${item.unit})`} inputMode="decimal" autoFocus value={w} onChange={(e) => setW(e.target.value)} onKeyDown={(e) => { if (e.key === 'Enter') add(amount); }}
        hint={`${money(item.priceCents, currency)} per ${item.unit}.${length ? ' Decimals are fine: 2.5 for two and a half metres.' : ' A paired scale (Device Bridge) fills this in automatically.'}`} />
    </Modal>
  );
}

function DiscountModal({ open, current, onClose, onApply }) {
  const [d, setD] = useState(current || { type: 'PERCENT', value: '', reason: '' });
  if (!open) return null;
  return (
    <Modal open title="Bill discount" onClose={onClose} footer={<><Button variant="secondary" onClick={() => onApply(null)}>Remove</Button><Button onClick={() => onApply({ ...d, value: d.type === 'FLAT' ? Math.round(Number(d.value) * 100) : Number(d.value) })} disabled={!Number(d.value)}>Apply</Button></>}>
      <div className="mb-3 flex gap-2">{['PERCENT', 'FLAT'].map((t) => <button key={t} className={`flex-1 rounded-xl border py-2 ${d.type === t ? 'bg-[var(--brand)] text-white' : 'hover:bg-slate-50 dark:hover:bg-white/5'}`} onClick={() => setD({ ...d, type: t })}>{t === 'PERCENT' ? '%' : 'Amount'}</button>)}</div>
      <Input label={d.type === 'PERCENT' ? 'Percent' : 'Amount'} inputMode="decimal" value={d.value} onChange={(e) => setD({ ...d, value: e.target.value })} />
      <Input className="mt-3" label="Reason" value={d.reason} onChange={(e) => setD({ ...d, reason: e.target.value })} hint="Above your limit, a manager approves with their PIN at payment." />
    </Modal>
  );
}

function CustomerModal({ open, onClose, onPick }) {
  const [q, setQ] = useState('');
  const [rows, setRows] = useState([]);
  const [newName, setNewName] = useState('');
  if (!open) return null;
  const find = async () => setRows((await api.get('/customers', { query: { q, limit: 20 } })).data);
  const create = async () => onPick((await api.post('/customers', { name: newName, phone: q || undefined })).data);
  return (
    <Modal open title="Customer" onClose={onClose}>
      <div className="flex gap-2"><input className="flex-1 rounded-xl border px-3 py-2 dark:bg-white/5" placeholder="Phone or name" value={q} onChange={(e) => setQ(e.target.value)} onKeyDown={(e) => e.key === 'Enter' && find()} /><Button onClick={find}>Find</Button></div>
      <ul className="mt-3 space-y-1">{rows.map((c) => <li key={c.id}><button className="w-full rounded-lg border px-3 py-2 text-left hover:bg-slate-50 dark:hover:bg-white/5" onClick={() => onPick(c)}>{c.name} <span className="text-xs text-slate-500 dark:text-slate-400">{c.phone}</span></button></li>)}</ul>
      <div className="mt-4 flex gap-2 border-t pt-3"><input className="flex-1 rounded-xl border px-3 py-2 dark:bg-white/5" placeholder="New customer name" value={newName} onChange={(e) => setNewName(e.target.value)} /><Button variant="secondary" disabled={!newName} onClick={create}>Add</Button></div>
    </Modal>
  );
}

function ScannerSetup({ open, onClose }) {
  const [cfg, setCfg] = useState(() => JSON.parse(localStorage.getItem('abacco.scanner') || '{"prefix":"","suffix":""}'));
  if (!open) return null;
  return (
    <Modal open title="Scanner setup" onClose={onClose} footer={<Button onClick={() => { localStorage.setItem('abacco.scanner', JSON.stringify(cfg)); onClose(); }}>Save</Button>}>
      <p className="mb-3 text-sm text-slate-600 dark:text-slate-300">USB and Bluetooth scanners in keyboard mode work out of the box. Set a prefix or suffix only if your scanner adds one.</p>
      <div className="grid grid-cols-2 gap-3"><Input label="Prefix" value={cfg.prefix} onChange={(e) => setCfg({ ...cfg, prefix: e.target.value })} /><Input label="Suffix" value={cfg.suffix} onChange={(e) => setCfg({ ...cfg, suffix: e.target.value })} /></div>
    </Modal>
  );
}

/** Coupon typed or scanned at the till. Checked with the server (dates, use limit, minimum spend); needs a connection. */
function CouponModal({ open, current, subtotalCents, currency, onClose, onApply }) {
  const [code, setCode] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState(null);
  if (!open) return null;
  const apply = async (e) => {
    e?.preventDefault();
    if (!code.trim()) return;
    setBusy(true); setError(null);
    try {
      const r = await api.get('/promotions/coupons/check', { query: { code: code.trim(), subtotalCents } });
      await onApply(r.data); setCode('');
    } catch (err) { setError(err instanceof TypeError ? new Error('Coupons need a connection to check them.') : err); } finally { setBusy(false); }
  };
  return (
    <Modal open title="Coupon" onClose={onClose} footer={<>{current && <Button variant="secondary" onClick={async () => { try { await onApply(null); } catch (err) { setError(err); } }}>Remove {current}</Button>}<Button loading={busy} disabled={!code.trim()} onClick={apply}>Apply coupon</Button></>}>
      <form onSubmit={apply}>
        <Input label="Coupon code" autoFocus value={code} onChange={(e) => setCode(e.target.value.toUpperCase())} placeholder="Type or scan the code" aria-label="Coupon code" />
      </form>
      <p className="mt-2 text-xs text-slate-500 dark:text-slate-400">Bill so far {money(subtotalCents, currency)}. A coupon replaces a manual bill discount.</p>
      <ErrorText error={error} />
    </Modal>
  );
}
