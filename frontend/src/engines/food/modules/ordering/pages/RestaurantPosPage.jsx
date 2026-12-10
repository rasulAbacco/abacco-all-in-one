import { useEffect, useMemo, useState } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { newKey } from '../../../../../shared/api/client.js';
import { queueSale } from '../../../../../offline/outbox.js';
import { useAuth } from '../../../../../shared/auth/AuthContext.jsx';
import { BUSINESS_TYPES } from '../../../../../shared/config/businessTypes.js';
import { computeBill } from '../../../../../shared/utils/pricing.js';
import { money } from '../../../../../shared/utils/format.js';
import { Button, ErrorText, Spinner } from '../../../../../shared/ui/index.jsx';
import { Icon } from '../../../../../shared/ui/icons.jsx';
import { usePosData } from '../../../../../shared/pos/usePosData.js';
import { useManagerOverride } from '../../../../../shared/pos/ManagerOverride.jsx';
import { PaymentModal } from '../../../../../shared/pos/PaymentModal.jsx';
import { ReceiptModal } from '../../../../../shared/pos/Receipt.jsx';
import { POSLayout } from '../../../../../layouts/POSLayout.jsx';
import { useRestaurantPosStore } from '../../../../../store/restaurantPos.store.js';
import { useShellStore } from '../../../../../store/session.store.js';
import { useFoodSettings } from '../../settings/hooks/useFoodSettings.js';
import { useFloor, flattenTables } from '../../tables/hooks/useFloor.js';
import { tablesApi } from '../../tables/api/tables.api.js';
import { TableActionsModal } from '../../tables/components/TableActionsModal.jsx';
import { orderingApi } from '../api/ordering.api.js';
import { useCourses, useMenuAvailability, useOpenOrders, useOrder, useRefreshOrder } from '../hooks/useRestaurantOrder.js';
import { usePrebill } from '../hooks/usePrebill.js';
import { useIdCheck } from '../hooks/useIdCheck.jsx';
import { MenuGrid } from '../components/MenuGrid.jsx';
import { ModifierModal } from '../components/ModifierModal.jsx';
import { CourseBar } from '../components/CourseBar.jsx';
import { OrderTicket } from '../components/OrderTicket.jsx';
import { ReasonModal } from '../components/ReasonModal.jsx';
import { TableView, primaryBtn, toolBtn } from '../components/TableView.jsx';
import { CustomerPicker } from '../components/CustomerPicker.jsx';
import { MoveItemsModal } from '../components/MoveItemsModal.jsx';
import { KITCHEN_FIRST, readyToBill } from '../utils/kitchenStage.js';
import { TaxSetupNotice } from '../../../../../shared/pos/TaxSetupNotice.jsx';
import { taxRowLabel } from '../../../../../shared/utils/taxTerms.js';
import { PickupStrip } from '../../pickup/components/PickupStrip.jsx';
import { hasPickupScreen } from '../../pickup/utils/pickup.rules.js';

const SELLABLE = ['MENU_ITEM', 'GOODS', 'BUNDLE'];
const OPEN_STATUSES = ['OPEN', 'HELD', 'PARTIALLY_PAID'];
const TYPE_LABEL = { DINE_IN: 'Dine in', TAKEAWAY: 'Takeaway', DELIVERY: 'Delivery', TAB: 'Tab', PICKUP: 'Pickup', COUNTER: 'Counter' };
const label = (t) => TYPE_LABEL[t] || t.replace('_', ' ').toLowerCase();
const pickBest = (rows, q) => rows.find((r) => r.number.toLowerCase() === q.toLowerCase()) || rows.find((r) => r.number.toLowerCase().endsWith(q.toLowerCase())) || rows[0];
const searchBox = 'h-9 w-full rounded-lg border border-slate-200 bg-slate-50 pl-8 pr-3 text-sm outline-none focus:border-[var(--brand)] focus:bg-white dark:border-white/10 dark:bg-white/5 dark:focus:bg-white/10';

/**
 * Food-engine POS (Restaurant, Pub & bar, Coffee shop, Juice center).
 * Restaurants with tables open on the Table View: every table by floor, colour-coded (blank, running, running KOT,
 * printed, paid), plus running takeaway / delivery / tab bills. Tap a table → menu and ticket for that table:
 * add items per seat and course → "Send to kitchen" (or hold later courses and fire them), repeat a round,
 * comp or void lines, print the guest check, then Bill. Tabs stay open like tables.
 * Takeaway / delivery (restaurants with the Table View): "Send to kitchen" opens the bill and it shows as a card on
 * the Table View whose status follows the KDS (sent → accepted → preparing → ready → served / delivered); then Bill.
 * "Pay now" still takes payment first. Counter sales (and food businesses without tables) pay first as before.
 */
export function RestaurantPosPage() {
  const { ent, can, hasModule, businesses, selectBusiness } = useAuth();
  const nav = useNavigate();
  const [params, setParams] = useSearchParams();
  const cur = ent.currency;
  const pos = usePosData(ent.businessId);
  const floor = useFloor({ enabled: hasModule('tables') });
  const availability = useMenuAvailability();
  const settings = useFoodSettings();
  const coursesOn = settings.data?.coursesEnabled !== false;
  const override = useManagerOverride();
  const idCheck = useIdCheck();
  const refresh = useRefreshOrder();
  const prebill = usePrebill();
  const s = useRestaurantPosStore();
  // One theme for the whole app: the same toggle as the back-office top bar.
  const { theme, toggleTheme } = useShellStore();
  const orderTypes = ent.typeConfig?.orderTypes || ['DINE_IN', 'TAKEAWAY'];
  const hasTables = hasModule('tables') && orderTypes.includes('DINE_IN');
  const [addons, setAddons] = useState(null);
  const [modal, setModal] = useState(null); // pay | receipt | { kind: 'comp'|'void', line }
  const [receipt, setReceipt] = useState(null);
  const [saleKey, setSaleKey] = useState(newKey);
  const [tabName, setTabName] = useState('');
  const [guests, setGuests] = useState(2);
  const [error, setError] = useState(null);
  const [billNo, setBillNo] = useState('');
  const [viewTableId, setViewTableId] = useState(null);
  const [kotNo, setKotNo] = useState('');
  const [moveFrom, setMoveFrom] = useState(null); // { orderId, table }
  const [sentNote, setSentNote] = useState(null); // { callNumber, name, number }: takeaway just sent to the kitchen
  const pickupOn = hasPickupScreen(ent.typeConfig);
  useEffect(() => { if (!sentNote) return undefined; const t = setTimeout(() => setSentNote(null), 15_000); return () => clearTimeout(t); }, [sentNote]);
  const qc = useQueryClient();
  const stationsQ = useQuery({ queryKey: ['food', 'kitchen', 'stations'], queryFn: orderingApi.stations, enabled: hasModule('kds'), staleTime: 5 * 60_000 });
  const stations = (stationsQ.data || []).filter((st) => st.isActive !== false && st.kind !== 'expo');

  // Plain /pos (sidebar, login, "Open POS"): always start on the Table View for restaurants with tables,
  // even if this device was last on a takeaway or a table. Deep links (?table / ?order) keep their target.
  useEffect(() => {
    if (params.get('table') || params.get('order')) return;
    const st = useRestaurantPosStore.getState();
    if (orderTypes.includes('DINE_IN') && hasModule('tables')) { st.setOrderType('DINE_IN'); st.leaveTable(); }
  }, []); // eslint-disable-line react-hooks/exhaustive-deps

  // URL → store (deep links from Tables / Billing / the table actions dialog: /pos?table=…&order=…).
  // Runs on every URL change; links this screen sets itself already match the store and change nothing.
  useEffect(() => {
    const table = params.get('table'); const order = params.get('order');
    const st = useRestaurantPosStore.getState();
    if (table) { if (table !== st.tableId || (order && order !== st.orderId)) { st.setOrderType('DINE_IN'); st.selectTable(table, order); } }
    else if (order) { if (order !== st.orderId) { st.setOrderType(st.orderType || 'TAB'); st.selectTable(null, order); } }
    else if (!st.orderType || !orderTypes.includes(st.orderType)) st.setOrderType(orderTypes.includes('DINE_IN') && hasModule('tables') ? 'DINE_IN' : orderTypes[0]);
  }, [params]); // eslint-disable-line react-hooks/exhaustive-deps

  // Courses switched off in restaurant settings: items carry no course; otherwise start at the default course.
  const defaultCourse = coursesOn ? (settings.data?.defaultCourse || 1) : 0;
  useEffect(() => { if (settings.data) s.setCourse(defaultCourse); }, [defaultCourse, settings.data]); // eslint-disable-line react-hooks/exhaustive-deps

  const tables = flattenTables(floor.data || []);
  const table = tables.find((t) => t.id === s.tableId) || null;
  const orderId = s.orderId || table?.order?.id || null;
  const order = useOrder(orderId);
  const courses = useCourses(orderId, s.orderType === 'DINE_IN');
  const o = order.data || null;
  const keepsOpen = s.orderType === 'DINE_IN' || s.orderType === 'TAB';
  // Takeaway / delivery go to the kitchen first and are billed when served (needs the Table View to track them).
  const kitchenFirst = hasTables && KITCHEN_FIRST.includes(s.orderType);
  const showTables = s.orderType === 'DINE_IN' && hasTables && !s.tableId && !s.orderId;
  const openOrders = useOpenOrders(showTables);

  const products = useMemo(() => (pos.data?.products || []).filter((p) => SELLABLE.includes(p.kind)), [pos.data]);
  const categories = pos.data?.categories || [];
  const serviceRate = keepsOpen ? (ent.settings?.serviceChargeRate || 0) : 0;
  const preview = useMemo(() => computeBill({
    lines: [
      ...(o?.lines || []).filter((l) => l.status === 'ACTIVE').map((l) => ({ quantity: Number(l.quantity), unitPriceCents: l.unitPriceCents, modifiersCents: l.modifiersCents, discountPercent: Number(l.discountPercent), taxRates: l.taxRates })),
      ...s.draft.map((d) => ({ quantity: d.quantity, unitPriceCents: d.priceCents, modifiersCents: d.modifiersCents, taxRates: d.taxRates })),
    ],
    billDiscount: o?.billDiscountType ? { type: o.billDiscountType, value: Number(o.billDiscountValue) } : undefined,
    serviceChargeRate: serviceRate, pricesIncludeTax: !!ent.settings?.pricesIncludeTax, roundingIncrementCents: ent.settings?.roundingIncrementCents || 1,
  }), [o, s.draft, serviceRate, ent.settings]);
  const totalCents = o && !s.draft.length ? o.totalCents : preview.totalCents;

  // Seats and courses only mean something at a table.
  const linesForApi = () => s.draftLines().map((l) => (s.orderType === 'DINE_IN' ? l : { ...l, seat: undefined, course: undefined }));
  const pick = (p) => { if (p.modifierGroups?.length || p.variants?.length) setAddons(p); else s.addItem(p); };
  const selectTable = (t) => { setError(null); setViewTableId(null); s.setOrderType('DINE_IN'); s.selectTable(t.id, t.order?.id || null); setParams({ table: t.id }); };
  const openBill = (b) => { setError(null); s.openOrder(b.tableId ? 'DINE_IN' : b.orderType, b.id, b.tableId || null); setParams(b.tableId ? { table: b.tableId } : { order: b.id }); };
  const startNew = (type) => { setError(null); s.setOrderType(type); if (type === 'DINE_IN') s.leaveTable(); setParams({}); };
  const backToTables = () => { setError(null); setViewTableId(null); s.setOrderType('DINE_IN'); s.leaveTable(); setParams({}); };
  const fail = (e) => setError(e);
  const goToBill = (b) => (OPEN_STATUSES.includes(b.status) ? openBill(b) : nav(`/billing?order=${b.id}`));
  /** Table View card: still cooking → back into the ticket (add items); served / delivered or paid → billing. */
  const openCard = (b) => (b.status === 'PAID' || readyToBill(b) ? nav(`/billing?order=${b.id}`) : openBill(b));
  const serve = useMutation({
    mutationFn: (b) => orderingApi.serveOrder(b.id),
    onMutate: () => setError(null),
    onSuccess: () => { qc.invalidateQueries({ queryKey: ['orders', 'open', 'pos'] }); qc.invalidateQueries({ queryKey: ['food', 'kots'] }); },
    onError: fail,
  });

  /** Bill-number lookup from the top bar: open bills load into the POS, closed ones open in Billing. */
  const findBill = useMutation({
    mutationFn: async (q) => {
      const hit = pickBest(await orderingApi.findBills(q), q);
      if (!hit) throw new Error(`No bill matches “${q}”.`);
      return hit;
    },
    onMutate: () => setError(null),
    onSuccess: (b) => { setBillNo(''); goToBill(b); },
    onError: fail,
  });
  /** KOT-number lookup: opens the bill the kitchen ticket belongs to. */
  const findKot = useMutation({
    mutationFn: async (q) => {
      const hit = pickBest(await orderingApi.findKots({ q }), q);
      if (!hit) throw new Error(`No KOT matches “${q}”.`);
      return orderingApi.order(hit.orderId);
    },
    onMutate: () => setError(null),
    onSuccess: (b) => { setKotNo(''); goToBill(b); },
    onError: fail,
  });
  /** Customer on the ticket: saved on the open bill right away, or kept for the bill about to be created. */
  const setCustomer = useMutation({
    mutationFn: (c) => orderingApi.update({ id: o.id, customerId: c?.id ?? null, customerName: c?.name ?? null, customerPhone: c?.phone ?? null }),
    onMutate: () => setError(null),
    onSuccess: (data) => refresh(o.id, data),
    onError: fail,
  });
  const pickCustomer = (c) => (o ? setCustomer.mutate(c) : s.setCustomer(c));
  const customer = o ? ((o.customerId || o.customerName) ? { id: o.customerId, name: o.customerName, phone: o.customerPhone } : null) : s.customer;
  const onMoved = ({ source, target }) => {
    setMoveFrom(null);
    refresh(source.id, source); refresh(target.id, target);
    qc.invalidateQueries({ queryKey: ['food', 'kots'] });
  };

  /** Save the draft to the bill. send=false keeps the items on hold (fire later by course). */
  const save = useMutation({
    mutationFn: async ({ send }) => {
      let id = orderId;
      let created = null;
      if (!id && s.orderType === 'DINE_IN') {
        if (!s.tableId) throw new Error('Pick a table first.');
        id = (await tablesApi.open({ id: s.tableId, guests: Number(guests) || 1, customerId: s.customer?.id })).id;
      } else if (!id) {
        created = await orderingApi.create({ orderType: s.orderType, holdLabel: tabName || undefined, customerId: s.customer?.id, customerName: tabName || s.customer?.name || undefined, customerPhone: s.customer?.phone || undefined });
        id = created.id;
      }
      const lines = linesForApi();
      s.setOrderId(id); // the bill exists now, even if adding the items still needs an ID check or a manager
      const data = await idCheck.run(() => override.run((headers) => orderingApi.addLines({ id, lines, sendToKitchen: send, headers })), { orderId: id });
      return { id, data, toTables: kitchenFirst && send, callout: send ? (created?.meta?.callout || o?.meta?.callout || null) : null, number: created?.number || o?.number };
    },
    onMutate: () => setError(null),
    onSuccess: ({ id, data, toTables, callout, number }) => {
      s.clearDraft(); refresh(id, data);
      // Takeaway with a pickup number: tell the cashier the number to give the customer (it is on the pickup screen).
      if (callout?.number && toTables) setSentNote({ callNumber: callout.number, name: callout.name, number });
      qc.invalidateQueries({ queryKey: ['orders', 'open', 'pos'] });
      // Takeaway / delivery: back to the Table View, where the order now shows as a card with its kitchen status.
      if (toTables) { setTabName(''); backToTables(); } else s.setOrderId(id);
    },
    onError: fail,
  });
  const fire = useMutation({ mutationFn: (course) => orderingApi.fire({ id: orderId, course }), onSuccess: () => refresh(orderId), onError: fail });
  const sendHeld = useMutation({ mutationFn: () => orderingApi.send({ id: orderId }), onSuccess: () => refresh(orderId), onError: fail });
  const repeat = useMutation({ mutationFn: () => orderingApi.repeat({ id: orderId }), onSuccess: () => refresh(orderId), onError: fail });
  const lineAction = useMutation({
    mutationFn: ({ kind, line, reason }) => override.run((headers) => {
      if (kind === 'comp') return orderingApi.compLine({ id: orderId, lineId: line.id, reason, headers });
      if (kind === 'uncomp') return orderingApi.uncompLine({ id: orderId, lineId: line.id, headers });
      return orderingApi.voidLine({ id: orderId, lineId: line.id, reason, headers });
    }),
    onMutate: () => setError(null),
    onSuccess: () => { setModal(null); refresh(orderId); },
    onError: fail,
  });

  // Counter / takeaway: pay first, then the kitchen ticket goes out with the paid order.
  // No connection: the paid sale is queued in the offline outbox with the same clientId and goes to the server
  // (and the kitchen) once, when the connection returns. Dine-in bills stay open on the server, so they need it online.
  const charge = useMutation({
    mutationFn: async ({ tenders, changeCents }) => {
      const body = { clientId: saleKey, orderType: s.orderType, lines: linesForApi(), sendToKitchen: true, customerId: s.customer?.id, customerName: s.customer?.name || undefined, customerPhone: s.customer?.phone || undefined, payments: tenders.map((t) => ({ method: t.method, amountCents: t.amountCents, reference: t.reference })) };
      const queue = async () => {
        await queueSale(ent.businessId, { ...body, clientTotalCents: preview.totalCents, soldAt: new Date().toISOString() });
        return { offline: true, changeCents, order: { ...preview, number: null, lines: s.draft.map((d, i) => ({ name: d.name, quantity: d.quantity, totalCents: preview.lines[i]?.totalCents })), payments: body.payments } };
      };
      if (!navigator.onLine) return queue();
      try {
        return await idCheck.run(() => override.run((headers) => orderingApi.checkout({ key: `sale-${saleKey}`, headers, body })));
      } catch (err) {
        if (err instanceof TypeError) return queue(); // the request never reached the server
        throw err;
      }
    },
    onMutate: () => setError(null),
    onSuccess: (r) => { setReceipt({ ...r.order, changeCents: r.changeCents, offline: !!r.offline }); setModal('receipt'); s.clearDraft(); setSaleKey(newKey()); },
    onError: fail,
  });

  const methods = (pos.data?.paymentMethods || []).map((m) => m.method).filter((m) => !['LOYALTY', 'STORE_CREDIT', 'EXCHANGE'].includes(m));
  const heldCount = (o?.lines || []).filter((l) => l.status === 'ACTIVE' && !l.sentAt).length;
  const busy = save.isPending || charge.isPending;
  const foodBusinesses = (businesses || []).filter((b) => BUSINESS_TYPES[b.type]?.engine === 'food');
  const newOrderType = orderTypes.find((t) => t !== 'DINE_IN');
  const viewTable = viewTableId ? tables.find((t) => t.id === viewTableId) : null;

  if (pos.loading || (hasModule('tables') && floor.isLoading)) return <div className="p-8"><Spinner /></div>;
  const title = `POS · ${o ? o.number : 'New order'}`;
  return (
    <POSLayout title={title} businessName={ent.businessName} brand={ent.typeConfig?.theme?.accent || '#3FA34D'} theme={theme} onToggleTheme={toggleTheme}
      actions={(hasTables || newOrderType) && <button type="button" className={primaryBtn} onClick={() => (hasTables ? backToTables() : startNew(newOrderType))}><Icon name="plus" />New order</button>}
      search={(
        <form className="relative w-full max-w-60" onSubmit={(e) => { e.preventDefault(); if (billNo.trim()) findBill.mutate(billNo.trim()); }}>
          <Icon name="search" className="pointer-events-none absolute left-2.5 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
          <input aria-label="Find bill by number" className={searchBox} placeholder="Bill no. — e.g. 000021" value={billNo} onChange={(e) => setBillNo(e.target.value)} disabled={findBill.isPending} />
        </form>
      )}
      search2={hasModule('kds') && (
        <form className="relative w-full max-w-52" onSubmit={(e) => { e.preventDefault(); if (kotNo.trim()) findKot.mutate(kotNo.trim()); }}>
          <Icon name="search" className="pointer-events-none absolute left-2.5 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
          <input aria-label="Find KOT by number" className={searchBox} placeholder="KOT no. — e.g. 00046" value={kotNo} onChange={(e) => setKotNo(e.target.value)} disabled={findKot.isPending} />
        </form>
      )}
      tools={foodBusinesses.length > 1 && (
        <label className="relative hidden md:block">
          <Icon name="pin" className="pointer-events-none absolute left-2.5 top-1/2 h-4 w-4 -translate-y-1/2 text-[var(--brand)]" />
          <select aria-label="Switch location" className="h-9 max-w-52 appearance-none rounded-lg border border-slate-200 bg-white pl-8 pr-7 text-sm font-medium outline-none dark:border-white/10 dark:bg-white/5" value={ent.businessId}
            onChange={async (e) => { await selectBusiness(e.target.value); window.location.assign('/pos'); }}>
            {foodBusinesses.map((b) => <option key={b.id} value={b.id}>{b.name}</option>)}
          </select>
          <Icon name="chevron" className="pointer-events-none absolute right-2 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-slate-400" />
        </label>
      )}>
      {showTables ? (
        <div className="flex min-h-0 min-w-0 flex-1 flex-col">
          {(error || floor.error) && <div className="px-5 pt-3"><ErrorText error={error || floor.error} /></div>}
          {sentNote && (
            <div role="status" data-testid="pickup-sent-note" className="mx-5 mt-3 flex items-center gap-3 rounded-lg border border-emerald-300 bg-emerald-50 px-4 py-2.5 text-sm text-emerald-900 dark:border-emerald-500/30 dark:bg-emerald-500/10 dark:text-emerald-100">
              <span className="rounded-md bg-emerald-600 px-2.5 py-1 text-xl font-black tabular-nums text-white">#{sentNote.callNumber}</span>
              <span>Sent to the kitchen. Give the customer <b>order number {sentNote.callNumber}</b>{sentNote.name ? ` (${sentNote.name})` : ''}. It shows on the pickup screen and is called out when the kitchen marks it ready.</span>
              <button type="button" className="ml-auto text-xs font-semibold underline" onClick={() => setSentNote(null)}>Dismiss</button>
            </div>
          )}
          <TableView areas={floor.data || []} tables={tables} openOrders={openOrders.data || []} orderTypes={orderTypes} currency={cur}
            canManageFloor={can('food.floor.manage')} canMove={can('food.table.manage')} hasReservations={hasModule('reservations')}
            onServe={hasModule('kds') && (can('food.kds.update') || can('food.table.manage')) ? (b) => serve.mutate(b) : undefined} servingId={serve.isPending ? serve.variables?.id : null}
            onOpenTable={selectTable} onOpenOrder={openCard} onNew={startNew} onView={(t) => setViewTableId(t.id)} onMove={(t) => setMoveFrom({ orderId: t.order.id, table: t })}
            onPrint={(id) => prebill.mutate(id, { onError: fail })} printingId={prebill.isPending ? prebill.variables : null}
            onRefresh={() => { floor.refetch(); openOrders.refetch(); }} refreshing={floor.isFetching}
            onAddTable={() => nav('/floor-plan')} onReservations={() => nav('/reservations')} />
          {pickupOn && <PickupStrip />}
        </div>
      ) : (
        <div className="flex min-h-0 min-w-0 flex-1 flex-col">
          {pos.fromCache && <div className="bg-amber-50 px-3 py-1 text-xs text-amber-800 dark:bg-amber-500/10 dark:text-amber-200">Offline: showing the saved menu.</div>}
          <div className="flex min-h-0 flex-1">
            <MenuGrid products={products} categories={categories} availability={availability.data} currency={cur} onPick={pick} />
            <aside className="flex w-[340px] shrink-0 flex-col border-l border-slate-200 bg-white xl:w-[380px] dark:border-white/10 dark:bg-[#151918]" aria-label="Order ticket">
              <div className="space-y-2 border-b border-slate-200 px-3 pb-2.5 pt-2.5 dark:border-white/10">
                <div className="flex items-center gap-2">
                  {hasTables && <button type="button" className={`${toolBtn} h-7 px-2 text-xs`} onClick={backToTables}><Icon name="back" className="h-3.5 w-3.5" />Tables</button>}
                  <span className="text-[11px] font-bold uppercase tracking-[0.12em] text-slate-500 dark:text-slate-400">Order ticket</span>
                  {o?.meta?.callout?.number && <span className="ml-auto rounded-md bg-[var(--brand)] px-2 py-0.5 text-sm font-black tabular-nums text-white" title="Order number on the pickup screen" data-testid="ticket-call-number">#{o.meta.callout.number}</span>}
                  <span className={`${o?.meta?.callout?.number ? '' : 'ml-auto '}rounded px-1.5 py-0.5 font-mono text-[10px] font-bold ${o ? 'bg-slate-100 text-slate-700 dark:bg-white/10 dark:text-slate-200' : 'bg-[var(--brand)]/15 text-[var(--brand)]'}`}>{o ? o.number : 'NEW'}</span>
                </div>
                {orderTypes.length > 1 && (
                  <div className="grid gap-1 rounded-lg bg-slate-100 p-0.5 dark:bg-white/5" style={{ gridTemplateColumns: `repeat(${orderTypes.length}, minmax(0, 1fr))` }} role="tablist" aria-label="Order type">
                    {orderTypes.map((t) => <button type="button" role="tab" key={t} aria-selected={s.orderType === t} className={`rounded-md py-1.5 text-xs font-semibold ${s.orderType === t ? 'bg-[var(--brand)] text-white shadow-sm' : 'text-slate-600 hover:bg-white dark:text-slate-300 dark:hover:bg-white/10'}`} onClick={() => (t === 'DINE_IN' && hasTables ? backToTables() : startNew(t))}>{label(t)}</button>)}
                  </div>
                )}
                <div className="flex items-center justify-between gap-2 text-sm">
                  <span className="font-semibold">{table ? `Table ${table.name}` : o?.holdLabel || label(s.orderType || 'COUNTER')}{table?.areaName && <span className="ml-1.5 text-xs font-normal text-slate-500 dark:text-slate-400">{table.areaName}</span>}</span>
                  {s.orderType === 'DINE_IN' && table && !o && <label className="flex items-center gap-1 text-xs text-slate-500 dark:text-slate-400">Guests <input type="number" min="1" max="100" className="h-7 w-14 rounded border border-slate-200 bg-white px-1.5 dark:border-white/10 dark:bg-white/5" value={guests} onChange={(e) => setGuests(e.target.value)} /></label>}
                  {o && <span className="text-xs text-slate-500 dark:text-slate-400">{o.guests ? `${o.guests} guests · ` : ''}{o.status.toLowerCase()}</span>}
                </div>
                {stations.length > 1 && (
                  <label className="flex items-center gap-2 text-xs">
                    <span className="w-[72px] shrink-0 font-medium uppercase tracking-wide text-slate-400">Kitchen</span>
                    <select aria-label="Send to kitchen" className="h-8 min-w-0 flex-1 rounded-lg border border-slate-200 bg-slate-50 px-2 text-[13px] outline-none focus:border-[var(--brand)] dark:border-white/10 dark:bg-white/5" value={s.stationId || ''} onChange={(e) => s.setStation(e.target.value)}>
                      <option value="">Auto (menu routing)</option>
                      {stations.map((st) => <option key={st.id} value={st.id}>{st.name}</option>)}
                    </select>
                  </label>
                )}
                <div className="flex items-center gap-2 text-xs">
                  <span className="w-[72px] shrink-0 font-medium uppercase tracking-wide text-slate-400">Customer</span>
                  <div className="min-w-0 flex-1"><CustomerPicker customer={customer} busy={setCustomer.isPending} canCreate={can('customers.customer.manage')} onPick={pickCustomer} onClear={() => pickCustomer(null)} /></div>
                </div>
                {s.orderType === 'TAB' && !o && <input aria-label="Tab name" placeholder="Tab name" maxLength={60} className="h-8 w-full rounded-lg border border-slate-200 bg-white px-2 text-sm dark:border-white/10 dark:bg-white/5" value={tabName} onChange={(e) => setTabName(e.target.value)} />}
              </div>
              {s.orderType === 'DINE_IN' && coursesOn && (table || o) && <CourseBar seats={o?.guests || Number(guests) || table?.capacity || 2} seat={s.seat} onSeat={s.setSeat} course={s.course} onCourse={s.setCourse} courses={courses.data || []} onFire={(c) => fire.mutate(c)} firing={fire.isPending} />}
              <OrderTicket order={o} draft={s.draft} currency={cur} can={can}
                emptyText={s.orderType === 'DINE_IN' && !s.tableId ? 'Pick a table, then add items.' : 'Tap a dish to add it to this ticket.'}
                onDraftChange={s.updateItem} onDraftRemove={s.removeItem}
                onComp={(line) => setModal({ kind: 'comp', line })} onUncomp={(line) => lineAction.mutate({ kind: 'uncomp', line })} onVoid={(line) => setModal({ kind: 'void', line })} />
              <dl className="space-y-0.5 border-t border-slate-200 px-3 py-2 text-[13px] text-slate-600 dark:border-white/10 dark:text-slate-300">
                <div className="flex justify-between"><dt>Subtotal</dt><dd className="tabular-nums">{money(preview.subtotalCents, cur)}</dd></div>
                {preview.discountTotalCents > 0 && <div className="flex justify-between"><dt>Discount</dt><dd className="tabular-nums">− {money(preview.discountTotalCents, cur)}</dd></div>}
                {preview.serviceChargeCents > 0 && <div className="flex justify-between"><dt>Service charge</dt><dd className="tabular-nums">{money(preview.serviceChargeCents, cur)}</dd></div>}
                <div className="flex justify-between"><dt>{taxRowLabel(ent, ent.settings?.pricesIncludeTax)}</dt><dd className="tabular-nums">{money(preview.taxCents, cur)}</dd></div>
                <div className="flex justify-between pt-1 text-base font-bold text-slate-900 dark:text-white"><dt>Total</dt><dd className="tabular-nums">{money(totalCents, cur)}</dd></div>
              </dl>
              <TaxSetupNotice products={products} ent={ent} canManage={can('tax.rate.manage')} />
              {error && <div className="px-3"><ErrorText error={error} /></div>}
              <div className="grid grid-cols-2 gap-1.5 p-3 pt-2">
                {keepsOpen || kitchenFirst ? <>
                  <Button className="col-span-2" disabled={!s.draft.length} loading={save.isPending && save.variables?.send} onClick={() => save.mutate({ send: true })}>{s.orderType === 'TAB' ? 'Add to tab & send to kitchen' : kitchenFirst ? (o ? 'Add & send to kitchen' : 'Send to kitchen') : 'Place order & send to kitchen'}</Button>
                  {kitchenFirst && !o && <Button size="sm" variant="secondary" className="col-span-2" disabled={!s.draft.length} loading={charge.isPending} onClick={() => setModal('pay')}>Pay now {money(preview.totalCents, cur)} & send</Button>}
                  {s.orderType === 'DINE_IN' && coursesOn && <Button size="sm" variant="secondary" disabled={!s.draft.length} loading={save.isPending && !save.variables?.send} onClick={() => save.mutate({ send: false })}>Hold (fire later)</Button>}
                  {heldCount > 0 && <Button size="sm" variant="secondary" loading={sendHeld.isPending} onClick={() => sendHeld.mutate()}>Send held ({heldCount})</Button>}
                  <Button size="sm" variant="secondary" disabled={!o || s.draft.length > 0} loading={repeat.isPending} onClick={() => repeat.mutate()}>Repeat round</Button>
                  <Button size="sm" variant="secondary" disabled={!o} loading={prebill.isPending} onClick={() => prebill.mutate(o.id, { onError: fail })}>Print check</Button>
                  <Button size="sm" variant="secondary" disabled={!o} onClick={() => nav(`/billing?order=${o.id}`)}>Bill</Button>
                  {s.orderType === 'DINE_IN' && o && can('food.table.manage') && <Button size="sm" variant="secondary" className="col-span-2" disabled={s.draft.length > 0} onClick={() => setMoveFrom({ orderId: o.id, table })}>Move KOT / items</Button>}
                </> : <Button className="col-span-2" size="lg" disabled={!s.draft.length} loading={busy} onClick={() => setModal('pay')}>Charge {money(preview.totalCents, cur)}</Button>}
              </div>
            </aside>
          </div>
          {pickupOn && <PickupStrip />}
        </div>
      )}
      {moveFrom && <MoveItemsModal orderId={moveFrom.orderId} table={moveFrom.table} tables={tables} currency={cur} onClose={() => setMoveFrom(null)} onMoved={onMoved} />}
      {viewTable && showTables && <TableActionsModal table={viewTable} tables={tables} currency={cur} onClose={() => setViewTableId(null)} onPrebill={(id) => prebill.mutate(id, { onError: fail })} />}
      {addons && <ModifierModal product={addons} currency={cur} onClose={() => setAddons(null)} onAdd={(mods, variant) => { s.addItem(addons, mods, variant); setAddons(null); }} />}
      {modal?.kind === 'comp' && <ReasonModal title={`Comp ${modal.line.name}`} intro="The item stays on the bill at no charge and is reported as a comp." action="Comp item" presets={['Long wait', 'Quality issue', 'Wrong item', 'Manager guest', 'Birthday']} busy={lineAction.isPending} error={error} onClose={() => setModal(null)} onSubmit={(reason) => lineAction.mutate({ kind: 'comp', line: modal.line, reason })} />}
      {modal?.kind === 'void' && <ReasonModal title={`Void ${modal.line.name}`} intro={modal.line.sentAt ? 'Already sent: the kitchen gets a cancel and a manager may need to approve.' : 'Not sent yet: removed from the bill.'} action="Void item" danger presets={['Customer changed mind', 'Entered by mistake', 'Out of stock']} busy={lineAction.isPending} error={error} onClose={() => setModal(null)} onSubmit={(reason) => lineAction.mutate({ kind: 'void', line: modal.line, reason })} />}
      <PaymentModal key={saleKey} open={modal === 'pay'} dueCents={preview.totalCents} currency={cur} methods={methods.length ? methods : ['CASH', 'CARD']} busy={charge.isPending} error={error} onClose={() => setModal(null)} onPay={(tenders, changeCents) => charge.mutate({ tenders, changeCents })} />
      <ReceiptModal open={modal === 'receipt'} order={receipt} business={ent} offline={!!receipt?.offline} onClose={() => setModal(null)} />
      {override.modal}
      {idCheck.modal}
    </POSLayout>
  );
}
