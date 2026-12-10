import { useEffect, useMemo, useState } from 'react';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { newKey } from '../../../../../shared/api/client.js';
import { queueSale } from '../../../../../offline/outbox.js';
import { useAuth } from '../../../../../shared/auth/AuthContext.jsx';
import { computeBill } from '../../../../../shared/utils/pricing.js';
import { money } from '../../../../../shared/utils/format.js';
import { Button, ErrorText, Spinner } from '../../../../../shared/ui/index.jsx';
import { Icon } from '../../../../../shared/ui/icons.jsx';
import { bridge } from '../../../../../shared/bridge/bridge.js';
import { printDocument } from '../../../../../shared/utils/printDocument.js';
import { usePosData } from '../../../../../shared/pos/usePosData.js';
import { useManagerOverride } from '../../../../../shared/pos/ManagerOverride.jsx';
import { PaymentModal } from '../../../../../shared/pos/PaymentModal.jsx';
import { ReceiptModal } from '../../../../../shared/pos/Receipt.jsx';
import { TaxSetupNotice } from '../../../../../shared/pos/TaxSetupNotice.jsx';
import { taxRowLabel } from '../../../../../shared/utils/taxTerms.js';
import { POSLayout } from '../../../../../layouts/POSLayout.jsx';
import { useCounterPosStore } from '../../../../../store/counterPos.store.js';
import { useShellStore } from '../../../../../store/session.store.js';
import { CustomerPicker, MenuGrid, ModifierModal, orderingApi, useMenuAvailability } from '../../../modules/ordering/index.js';
import { useFoodSettings } from '../../../modules/settings/index.js';
import { PickupStrip, StampCard, TipPrompt, UsualPanel, applyTip, cupLabels, labelsDocument, linesWithReward, useStamps, usualToDraft } from '../../../modules/counter/index.js';

const SELLABLE = ['MENU_ITEM', 'GOODS', 'BUNDLE'];
const TYPE_LABEL = { TAKEAWAY: 'To go', DINE_IN: 'For here', PICKUP: 'Pickup', COUNTER: 'Counter' };
const COUNTER_TYPES = ['TAKEAWAY', 'DINE_IN', 'PICKUP', 'COUNTER'];
const inputCls = 'h-8 w-full rounded-lg border border-slate-200 bg-white px-2 text-sm outline-none focus:border-[var(--brand)] dark:border-white/10 dark:bg-white/5';

/** Prints cup labels: Device Bridge label printer when paired, otherwise the browser print dialog. */
async function printLabels(order, opts) {
  const labels = cupLabels(order, opts);
  if (!labels.length) return 0;
  if (bridge.isPaired()) { try { await bridge.printLabels(labels); return labels.length; } catch { /* fall back to the browser */ } }
  printDocument(labelsDocument(labels), 'Cup labels');
  return labels.length;
}

/**
 * Coffee shop counter POS (food engine, counter service). Pay first: tap drinks (size → milk → temperature →
 * shots & syrups in one sheet), type the name to call, pick the customer (stamp card, "the usual"), Charge →
 * tip prompt → payment. The sale goes to the barista screen with its call number, cup labels print, and the
 * strip at the bottom shows what is being made and what is ready. Works offline like the restaurant counter
 * (queued in the outbox, call number given when it syncs); the free drink needs a connection.
 */
export function CoffeePosPage() {
  const { ent, can, hasModule } = useAuth();
  const cfg = ent.typeConfig?.counterService || {};
  const cur = ent.currency;
  const pos = usePosData(ent.businessId);
  const availability = useMenuAvailability();
  const settings = useFoodSettings();
  const counter = settings.data?.counter || { tipPercents: [10, 15, 20], autoPrintLabels: false };
  const override = useManagerOverride();
  const s = useCounterPosStore();
  const { theme, toggleTheme } = useShellStore();
  const qc = useQueryClient();
  const orderTypes = (ent.typeConfig?.orderTypes || ['TAKEAWAY']).filter((t) => COUNTER_TYPES.includes(t));
  const [addons, setAddons] = useState(null);
  const [modal, setModal] = useState(null); // tip | pay | receipt
  const [tip, setTip] = useState(0);
  const [receipt, setReceipt] = useState(null);
  const [saleKey, setSaleKey] = useState(newKey);
  const [error, setError] = useState(null);
  const [rewardPick, setRewardPick] = useState(false);
  const [labelNote, setLabelNote] = useState(null);
  const stampsOn = !!cfg.stamps && hasModule('loyalty');
  const stamps = useStamps(stampsOn ? s.customer?.id : null);

  useEffect(() => { if (!s.orderType || !orderTypes.includes(s.orderType)) s.setOrderType(orderTypes[0] || 'TAKEAWAY'); }, []); // eslint-disable-line react-hooks/exhaustive-deps

  const products = useMemo(() => (pos.data?.products || []).filter((p) => SELLABLE.includes(p.kind)), [pos.data]);
  const categories = pos.data?.categories || [];
  const preview = useMemo(() => computeBill({
    lines: s.draft.map((d) => ({ quantity: d.quantity, unitPriceCents: d.priceCents, modifiersCents: d.modifiersCents, discountPercent: d.reward ? 100 : 0, taxRates: d.taxRates })),
    serviceChargeRate: 0, pricesIncludeTax: !!ent.settings?.pricesIncludeTax, roundingIncrementCents: ent.settings?.roundingIncrementCents || 1,
  }), [s.draft, ent.settings]);
  const methods = (pos.data?.paymentMethods || []).map((m) => m.method).filter((m) => !['LOYALTY', 'STORE_CREDIT', 'EXCHANGE'].includes(m));
  const hasReward = s.draft.some((d) => d.reward);
  const card = stamps.data?.enabled ? stamps.data : null;
  const pendingEarn = s.draft.filter((d) => d.made && !d.reward).reduce((n, d) => n + d.quantity, 0);

  const pick = (p) => { setError(null); if (p.modifierGroups?.length || p.variants?.length) setAddons(p); else s.addItem(p); };
  const addUsual = (line) => {
    const d = usualToDraft(line, products);
    if (!d) { setError(new Error(`${line.name} is not on today's menu with those options.`)); return; }
    setError(null); s.addItem(d.product, d.modifiers, d.variant, { quantity: d.quantity, notes: d.notes });
  };
  const onLineTap = (d) => { if (rewardPick && d.made) { s.toggleReward(d.key); setRewardPick(false); } };

  const charge = useMutation({
    mutationFn: async ({ tenders, changeCents }) => {
      const { lines, stampReward } = linesWithReward(s.draft);
      const customer = s.customer;
      const body = {
        clientId: saleKey, orderType: s.orderType, lines, sendToKitchen: true,
        customerId: customer?.id, customerName: customer?.name || s.callName || undefined, customerPhone: customer?.phone || undefined,
        meta: { ...(s.callName.trim() ? { callName: s.callName.trim() } : {}), ...(stampReward ? { stampReward } : {}) },
        payments: applyTip(tenders, tip).map((t) => ({ method: t.method, amountCents: t.amountCents, reference: t.reference, ...(t.tipCents ? { tipCents: t.tipCents } : {}), ...(t.tenderedCents ? { tenderedCents: t.tenderedCents } : {}) })),
      };
      const queue = async () => {
        if (stampReward) throw new Error('The free drink needs a connection. Remove it or wait until the POS is back online.');
        await queueSale(ent.businessId, { ...body, clientTotalCents: preview.totalCents, soldAt: new Date().toISOString() });
        return { offline: true, changeCents, order: { ...preview, number: null, tipCents: tip, customerName: body.customerName, lines: s.draft.map((d, i) => ({ name: d.name, quantity: d.quantity, modifiers: d.modNames, notes: d.notes, made: d.made, totalCents: preview.lines[i]?.totalCents })), payments: body.payments } };
      };
      if (!navigator.onLine) return queue();
      try {
        return await override.run((headers) => orderingApi.checkout({ key: `sale-${saleKey}`, headers, body }));
      } catch (err) {
        if (err instanceof TypeError) return queue(); // the request never reached the server
        throw err;
      }
    },
    onMutate: () => setError(null),
    onSuccess: (r) => {
      const name = s.callName.trim() || null;
      const done = { ...r.order, changeCents: r.changeCents, offline: !!r.offline, callName: name };
      setReceipt(done); setModal('receipt'); setLabelNote(null);
      if (cfg.cupLabels && counter.autoPrintLabels) printLabels(done, { name: done.meta?.callout?.name ?? name }).catch((e) => setLabelNote(e.message));
      s.clear(); setTip(0); setSaleKey(newKey()); setRewardPick(false);
      qc.invalidateQueries({ queryKey: ['food', 'counter'] });
    },
    onError: (e) => { setError(e); setModal(null); },
  });
  const startCharge = () => {
    setError(null);
    if (preview.totalCents <= 0) { charge.mutate({ tenders: [], changeCents: 0 }); return; } // only a free drink: nothing to pay
    if (cfg.tipPrompt && (counter.tipPercents || []).length) setModal('tip'); else setModal('pay');
  };

  if (pos.loading) return <div className="p-8"><Spinner /></div>;
  const call = receipt?.meta?.callout;
  return (
    <POSLayout title="POS · Counter" businessName={ent.businessName} brand={ent.typeConfig?.theme?.accent || '#7C4A2D'} theme={theme} onToggleTheme={toggleTheme}
      actions={<button type="button" className="inline-flex h-9 items-center gap-1.5 rounded-lg border border-slate-200 px-3 text-sm font-medium hover:bg-slate-50 dark:border-white/10 dark:hover:bg-white/5" onClick={() => { s.clear(); setError(null); setTip(0); }}><Icon name="plus" />New order</button>}
      tools={<a href="/pickup" target="_blank" rel="noreferrer" className="hidden h-9 items-center gap-1.5 rounded-lg border border-slate-200 px-3 text-sm font-medium hover:bg-slate-50 md:inline-flex dark:border-white/10 dark:hover:bg-white/5"><Icon name="bell" />Pickup display</a>}>
      <div className="flex min-h-0 min-w-0 flex-1 flex-col">
        {pos.fromCache && <div className="bg-amber-50 px-3 py-1 text-xs text-amber-800 dark:bg-amber-500/10 dark:text-amber-200">Offline: showing the saved menu.</div>}
        <div className="flex min-h-0 flex-1">
          <MenuGrid products={products} categories={categories} availability={availability.data} currency={cur} onPick={pick} />
          <aside className="flex w-[340px] shrink-0 flex-col border-l border-slate-200 bg-white xl:w-[380px] dark:border-white/10 dark:bg-[#151918]" aria-label="Order ticket">
            <div className="space-y-2 border-b border-slate-200 px-3 pb-2.5 pt-2.5 dark:border-white/10">
              {orderTypes.length > 1 && (
                <div className="grid gap-1 rounded-lg bg-slate-100 p-0.5 dark:bg-white/5" style={{ gridTemplateColumns: `repeat(${orderTypes.length}, minmax(0, 1fr))` }} role="tablist" aria-label="Order type">
                  {orderTypes.map((t) => <button type="button" role="tab" key={t} aria-selected={s.orderType === t} className={`rounded-md py-1.5 text-xs font-semibold ${s.orderType === t ? 'bg-[var(--brand)] text-white shadow-sm' : 'text-slate-600 hover:bg-white dark:text-slate-300 dark:hover:bg-white/10'}`} onClick={() => s.setOrderType(t)}>{TYPE_LABEL[t] || t}</button>)}
                </div>
              )}
              {cfg.callNumbers && (
                <label className="flex items-center gap-2 text-xs">
                  <span className="w-[72px] shrink-0 font-medium uppercase tracking-wide text-slate-400">Name</span>
                  <input aria-label="Name to call" placeholder={ent.labels?.callName || 'Name for the cup'} maxLength={30} className={inputCls} value={s.callName} onChange={(e) => s.setCallName(e.target.value)} />
                </label>
              )}
              <div className="flex items-center gap-2 text-xs">
                <span className="w-[72px] shrink-0 font-medium uppercase tracking-wide text-slate-400">Customer</span>
                <div className="min-w-0 flex-1"><CustomerPicker customer={s.customer} canCreate={can('customers.customer.manage')} onPick={(c) => s.setCustomer(c ? { id: c.id, name: c.name, phone: c.phone } : null)} onClear={() => s.setCustomer(null)} /></div>
              </div>
              {s.customer && card && <StampCard stamps={card.stamps} required={card.required} pendingEarn={pendingEarn} rewardOn={hasReward} canReward={navigator.onLine && s.draft.some((d) => d.made)} onReward={() => (hasReward ? s.draft.filter((d) => d.reward).forEach((d) => s.toggleReward(d.key)) : setRewardPick(true))} />}
              {s.customer && cfg.usual && <UsualPanel customerId={s.customer.id} onAdd={addUsual} onAddAll={(lines) => lines.forEach(addUsual)} />}
            </div>
            {rewardPick && <p className="bg-amber-100 px-3 py-1.5 text-xs font-medium text-amber-900 dark:bg-amber-500/20 dark:text-amber-100">Tap the drink that is free. <button type="button" className="underline" onClick={() => setRewardPick(false)}>Cancel</button></p>}
            <ul className="min-h-0 flex-1 divide-y divide-slate-100 overflow-auto dark:divide-white/5" aria-label="Items">
              {s.draft.map((d) => (
                <li key={d.key} className={`px-3 py-2 ${rewardPick && d.made ? 'cursor-pointer bg-amber-50 hover:bg-amber-100 dark:bg-amber-500/10' : ''}`} onClick={() => onLineTap(d)}>
                  <div className="flex items-start gap-2">
                    <div className="min-w-0 flex-1">
                      <div className="text-sm font-semibold">{d.name}{d.reward && <span className="ml-1.5 rounded bg-amber-500 px-1 text-[10px] font-bold text-white">FREE</span>}</div>
                      {d.modNames.length > 0 && <div className="text-xs text-slate-500 dark:text-slate-400">+ {d.modNames.join(', ')}</div>}
                    </div>
                    <span className="text-sm tabular-nums">{money(d.reward ? 0 : (d.priceCents + d.modifiersCents) * d.quantity, cur)}</span>
                  </div>
                  {!rewardPick && (
                    <div className="mt-1 flex items-center gap-1.5">
                      <button type="button" aria-label={`Less ${d.name}`} className="grid h-6 w-6 place-items-center rounded border border-slate-200 dark:border-white/10" disabled={d.reward} onClick={() => (d.quantity > 1 ? s.updateItem(d.key, { quantity: d.quantity - 1 }) : s.removeItem(d.key))}>−</button>
                      <span className="w-5 text-center text-sm tabular-nums">{d.quantity}</span>
                      <button type="button" aria-label={`More ${d.name}`} className="grid h-6 w-6 place-items-center rounded border border-slate-200 disabled:opacity-40 dark:border-white/10" disabled={d.reward} onClick={() => s.updateItem(d.key, { quantity: d.quantity + 1 })}>+</button>
                      <input aria-label={`Note for ${d.name}`} placeholder="Note (extra hot, no lid…)" maxLength={120} className="ml-1 h-6 min-w-0 flex-1 rounded border border-slate-200 bg-transparent px-1.5 text-xs dark:border-white/10" value={d.notes} onChange={(e) => s.updateItem(d.key, { notes: e.target.value })} />
                      <button type="button" aria-label={`Remove ${d.name}`} className="text-slate-400 hover:text-red-600" onClick={() => s.removeItem(d.key)}><Icon name="trash" className="h-4 w-4" /></button>
                    </div>
                  )}
                </li>
              ))}
              {!s.draft.length && <li className="px-3 py-8 text-center text-sm text-slate-500 dark:text-slate-400">{ent.labels?.emptyTicket || 'Tap a drink to start the order.'}</li>}
            </ul>
            <dl className="space-y-0.5 border-t border-slate-200 px-3 py-2 text-[13px] text-slate-600 dark:border-white/10 dark:text-slate-300">
              <div className="flex justify-between"><dt>Subtotal</dt><dd className="tabular-nums">{money(preview.subtotalCents, cur)}</dd></div>
              {preview.discountTotalCents > 0 && <div className="flex justify-between"><dt>{hasReward ? 'Free drink' : 'Discount'}</dt><dd className="tabular-nums">− {money(preview.discountTotalCents, cur)}</dd></div>}
              <div className="flex justify-between"><dt>{taxRowLabel(ent, ent.settings?.pricesIncludeTax)}</dt><dd className="tabular-nums">{money(preview.taxCents, cur)}</dd></div>
              <div className="flex justify-between pt-1 text-base font-bold text-slate-900 dark:text-white"><dt>Total</dt><dd className="tabular-nums">{money(preview.totalCents, cur)}</dd></div>
            </dl>
            <TaxSetupNotice products={products} ent={ent} canManage={can('tax.rate.manage')} />
            {error && <div className="px-3"><ErrorText error={error} /></div>}
            <div className="p-3 pt-2">
              <Button className="w-full" size="lg" disabled={!s.draft.length || rewardPick} loading={charge.isPending} onClick={startCharge}>{preview.totalCents > 0 ? `Charge ${money(preview.totalCents, cur)}` : 'Complete free order'}</Button>
            </div>
          </aside>
        </div>
        {cfg.pickupBoard && <PickupStrip />}
      </div>
      {addons && <ModifierModal product={addons} currency={cur} onClose={() => setAddons(null)} onAdd={(mods, variant) => { s.addItem(addons, mods, variant); setAddons(null); }} />}
      <TipPrompt open={modal === 'tip'} billCents={preview.totalCents} currency={cur} percents={counter.tipPercents} onClose={() => setModal(null)} onChoose={(c) => { setTip(c); setModal('pay'); }} />
      <PaymentModal key={saleKey} open={modal === 'pay'} dueCents={preview.totalCents + tip} currency={cur} methods={methods.length ? methods : ['CASH', 'CARD']} busy={charge.isPending} error={error} onClose={() => { setModal(null); setTip(0); }} onPay={(tenders, changeCents) => charge.mutate({ tenders, changeCents })} />
      <ReceiptModal open={modal === 'receipt'} order={receipt} business={ent} offline={!!receipt?.offline} onClose={() => setModal(null)}
        headline={(call || receipt?.callName) && (
          <div className="mb-3 rounded-2xl bg-[var(--brand,#7C4A2D)]/10 py-3 text-center" aria-label="Call number">
            <div className="text-xs font-semibold uppercase tracking-widest text-slate-500 dark:text-slate-400">{call ? 'Call number' : 'Number given when it syncs'}</div>
            {call && <div className="text-5xl font-black tabular-nums">#{call.number}</div>}
            {(call?.name || receipt?.callName) && <div className="text-lg font-semibold">{call?.name || receipt.callName}</div>}
            {Number(receipt?.tipCents) > 0 && <div className="text-xs text-slate-500 dark:text-slate-400">Tip {money(receipt.tipCents, cur)} — thank you!</div>}
            {labelNote && <div className="text-xs text-red-600">{labelNote}</div>}
          </div>
        )}
        actions={cfg.cupLabels && <Button variant="secondary" onClick={() => printLabels(receipt, { name: call?.name ?? receipt?.callName }).catch((e) => setLabelNote(e.message))}>Cup labels</Button>} />
      {override.modal}
    </POSLayout>
  );
}
