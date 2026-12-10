import { useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { newKey } from '../../../../../shared/api/client.js';
import { useAuth } from '../../../../../shared/auth/AuthContext.jsx';
import { computeBill } from '../../../../../shared/utils/pricing.js';
import { money } from '../../../../../shared/utils/format.js';
import { Button, ErrorText, Spinner } from '../../../../../shared/ui/index.jsx';
import { Icon } from '../../../../../shared/ui/icons.jsx';
import { usePosData } from '../../../../../shared/pos/usePosData.js';
import { useManagerOverride } from '../../../../../shared/pos/ManagerOverride.jsx';
import { PaymentModal } from '../../../../../shared/pos/PaymentModal.jsx';
import { ReceiptModal } from '../../../../../shared/pos/Receipt.jsx';
import { TaxSetupNotice } from '../../../../../shared/pos/TaxSetupNotice.jsx';
import { taxRowLabel } from '../../../../../shared/utils/taxTerms.js';
import { POSLayout } from '../../../../../layouts/POSLayout.jsx';
import { useBarPosStore } from '../../../../../store/barPos.store.js';
import { useShellStore } from '../../../../../store/session.store.js';
import { MenuGrid, ModifierModal, orderingApi, useIdCheck, useMenuAvailability } from '../../../modules/ordering/index.js';
import { HappyHourBanner, OpenTabModal, TabRail, barApi, limitUse, previewLinePrice, roundLines, useHappyNow, useTabs } from '../../../modules/bar/index.js';

const SELLABLE = ['MENU_ITEM', 'GOODS', 'BUNDLE'];
const ACTIVE = (l) => l.status === 'ACTIVE';

/**
 * Pub & bar till (food engine, bar service). Left: the open tabs (and "Pay now" for a drink paid on the spot).
 * Middle: the drinks menu, with the happy-hour strip while one is on. Right: the tab — what it has had (rounds
 * sent to the bar, happy-hour prices marked), the round being rung up, its limit — and Send round, Same again,
 * Hold / Resume and Close tab (take payment). The server sets every price: happy hour is locked on each drink
 * when it is ordered, and a round past the tab limit asks for a manager's PIN. Tables are one tap away.
 */
export function BarTillPage() {
  const { ent, can } = useAuth();
  const cur = ent.currency;
  const pos = usePosData(ent.businessId);
  const availability = useMenuAvailability();
  const override = useManagerOverride();
  const idCheck = useIdCheck();
  const s = useBarPosStore();
  const { theme, toggleTheme } = useShellStore();
  const qc = useQueryClient();
  const tabs = useTabs();
  const happy = useHappyNow(!!ent.typeConfig?.barService?.happyHour);
  const live = useMemo(() => happy.data?.live || [], [happy.data]);
  const [addons, setAddons] = useState(null);
  const [modal, setModal] = useState(null); // open | edit | pay | receipt
  const [receipt, setReceipt] = useState(null);
  const [payKey, setPayKey] = useState(newKey);
  const [error, setError] = useState(null);

  const tab = (tabs.data || []).find((t) => t.id === s.tabId) || null;
  const order = useQuery({ queryKey: ['food', 'bar', 'tab', s.tabId], queryFn: () => orderingApi.order(s.tabId), enabled: !!s.tabId });
  const o = s.tabId ? order.data : null;
  const products = useMemo(() => (pos.data?.products || []).filter((p) => SELLABLE.includes(p.kind)), [pos.data]);
  const categories = pos.data?.categories || [];
  const priced = useMemo(() => s.draft.map((d) => ({ ...d, ...previewLinePrice(d, live) })), [s.draft, live]);
  const preview = useMemo(() => computeBill({
    lines: priced.map((d) => ({ quantity: d.quantity, unitPriceCents: d.priceCents, modifiersCents: d.modifiersCents, discountPercent: 0, taxRates: d.taxRates })),
    serviceChargeRate: 0, pricesIncludeTax: !!ent.settings?.pricesIncludeTax, roundingIncrementCents: ent.settings?.roundingIncrementCents || 1,
  }), [priced, ent.settings]);
  const methods = (pos.data?.paymentMethods || []).map((m) => m.method).filter((m) => !['LOYALTY', 'STORE_CREDIT', 'EXCHANGE'].includes(m));
  const lines = (o?.lines || []).filter(ACTIVE);
  const balance = o ? Number(o.totalCents) - Number(o.paidCents) : 0;
  const lim = tab ? limitUse(tab.totalCents, tab.limitCents, preview.totalCents) : null;
  const held = o?.status === 'HELD';

  const refresh = () => { qc.invalidateQueries({ queryKey: ['food', 'bar'] }); };
  const fail = (e) => { if (!['ID_CHECK_CANCELLED', 'ID_CHECK_FAILED'].includes(e.code)) setError(e); else setError(e.code === 'ID_CHECK_FAILED' ? e : null); };
  const pick = (p) => { setError(null); if (p.modifierGroups?.length || p.variants?.length) setAddons(p); else s.addItem(p); };

  const openTab = useMutation({
    mutationFn: (body) => barApi.openTab(body),
    onSuccess: (t) => { setModal(null); s.selectTab(t.id); refresh(); },
    onError: setError,
  });
  const editTab = useMutation({
    mutationFn: (body) => override.run((headers) => barApi.updateTab({ id: s.tabId, headers, ...body })),
    onSuccess: () => { setModal(null); refresh(); },
    onError: setError,
  });
  /** Send the round to the tab: ID check (if needed) → tab limit (manager PIN past it) → bar / kitchen tickets. */
  const send = useMutation({
    mutationFn: () => idCheck.run(() => override.run((headers) => orderingApi.addLines({ id: s.tabId, lines: roundLines(s.draft), sendToKitchen: true, headers })), { orderId: s.tabId }),
    onMutate: () => setError(null),
    onSuccess: () => { s.clearDraft(); refresh(); },
    onError: fail,
  });
  const again = useMutation({
    mutationFn: () => idCheck.run(() => override.run((headers) => barApi.anotherRound({ id: s.tabId, headers })), { orderId: s.tabId }),
    onMutate: () => setError(null),
    onSuccess: refresh,
    onError: fail,
  });
  const hold = useMutation({ mutationFn: () => (held ? barApi.resume(s.tabId) : barApi.hold({ id: s.tabId, label: tab?.name })), onSuccess: refresh, onError: setError });
  /** Close the tab (balance) or a pay-now sale (the round on screen). */
  const pay = useMutation({
    mutationFn: async ({ tenders, changeCents }) => {
      const payments = tenders.map((t) => ({ method: t.method, amountCents: t.amountCents, reference: t.reference, ...(t.tipCents ? { tipCents: t.tipCents } : {}), ...(t.tenderedCents ? { tenderedCents: t.tenderedCents } : {}) }));
      if (s.tabId) return { ...(await barApi.pay({ id: s.tabId, payments, key: `tab-${payKey}` })), changeCents };
      const body = { clientId: payKey, orderType: 'TAKEAWAY', lines: roundLines(s.draft), sendToKitchen: true, payments };
      return { ...(await idCheck.run(() => override.run((headers) => orderingApi.checkout({ key: `sale-${payKey}`, headers, body })))), changeCents };
    },
    onMutate: () => setError(null),
    onSuccess: (r) => {
      setReceipt({ ...r.order, changeCents: r.changeCents }); setModal('receipt'); setPayKey(newKey());
      if (s.tabId) s.selectTab(null); else s.clearDraft();
      refresh();
    },
    onError: (e) => { fail(e); setModal(null); },
  });

  if (pos.loading) return <div className="p-8"><Spinner /></div>;
  const payDue = s.tabId ? balance : preview.totalCents;
  return (
    <POSLayout title="POS · Bar" businessName={ent.businessName} brand={ent.typeConfig?.theme?.accent || '#CA8A04'} theme={theme} onToggleTheme={toggleTheme}
      actions={<button type="button" className="inline-flex h-9 items-center gap-1.5 rounded-lg border border-slate-200 px-3 text-sm font-medium hover:bg-slate-50 dark:border-white/10 dark:hover:bg-white/5" onClick={() => { setError(null); setModal('open'); }}><Icon name="plus" />Open tab</button>}
      tools={<Link to="/pos?view=tables" className="inline-flex h-9 items-center gap-1.5 rounded-lg border border-slate-200 px-3 text-sm font-medium hover:bg-slate-50 dark:border-white/10 dark:hover:bg-white/5"><Icon name="tables" />Tables</Link>}>
      <TabRail tabs={tabs.data || []} loading={tabs.isLoading} selectedId={s.tabId} currency={cur} onSelect={(id) => { setError(null); s.selectTab(id); }} onNew={() => { setError(null); setModal('open'); }} />
      <div className="flex min-h-0 min-w-0 flex-1 flex-col">
        <HappyHourBanner live={live} />
        {pos.fromCache && <div className="bg-amber-50 px-3 py-1 text-xs text-amber-800 dark:bg-amber-500/10 dark:text-amber-200">Offline: showing the saved menu. Tabs need a connection.</div>}
        <div className="flex min-h-0 flex-1">
          <MenuGrid products={products} categories={categories} availability={availability.data} currency={cur} onPick={pick} />
          <aside className="flex w-[340px] shrink-0 flex-col border-l border-slate-200 bg-white xl:w-[380px] dark:border-white/10 dark:bg-[#151918]" aria-label="Tab">
            <div className="border-b border-slate-200 px-3 py-2.5 dark:border-white/10">
              {tab ? (
                <div>
                  <div className="flex items-center gap-2">
                    <h2 className="min-w-0 flex-1 truncate text-base font-bold" aria-label="Tab name">{tab.name}</h2>
                    {held && <span className="rounded bg-slate-200 px-1.5 text-[11px] font-semibold dark:bg-white/10">HELD</span>}
                    <button type="button" className="text-xs font-medium text-[var(--brand)] hover:underline" onClick={() => setModal('edit')}>Edit</button>
                  </div>
                  <div className="text-xs text-slate-500 dark:text-slate-400">{tab.number}{tab.cardOnFile ? ` · card ••${tab.cardOnFile}` : ''}{tab.serverName ? ` · ${tab.serverName}` : ''}</div>
                  {lim && (
                    <div className="mt-1.5 text-xs">
                      <div className="flex justify-between text-slate-500 dark:text-slate-400"><span>Limit {money(tab.limitCents, cur)}</span><span className={lim.over ? 'font-semibold text-red-600' : ''}>{lim.over ? 'Over limit: manager PIN' : `${lim.percent}% used`}</span></div>
                      <div className="mt-0.5 h-1.5 overflow-hidden rounded bg-slate-200 dark:bg-white/10"><div className={`h-full ${lim.tone === 'red' ? 'bg-red-500' : lim.tone === 'amber' ? 'bg-amber-500' : 'bg-emerald-500'}`} style={{ width: `${Math.min(100, lim.percent)}%` }} /></div>
                    </div>
                  )}
                </div>
              ) : <div><h2 className="text-base font-bold">Pay now</h2><p className="text-xs text-slate-500 dark:text-slate-400">Drinks paid on the spot. Open a tab for guests who keep ordering.</p></div>}
            </div>
            <ul className="min-h-0 flex-1 divide-y divide-slate-100 overflow-auto dark:divide-white/5" aria-label="Items">
              {s.tabId && order.isLoading && <li className="p-4"><Spinner small /></li>}
              {lines.map((l) => (
                <li key={l.id} className="flex items-start gap-2 px-3 py-1.5 text-sm" aria-label={`On tab: ${l.name}`}>
                  <span className="w-6 tabular-nums text-slate-500">{Number(l.quantity)}×</span>
                  <div className="min-w-0 flex-1">
                    <div className="truncate">{l.name}</div>
                    {l.priceNote && <div className="text-[11px] font-semibold text-amber-600 dark:text-amber-400">{l.priceNote}{l.regularPriceCents ? <span className="ml-1 font-normal text-slate-400 line-through">{money(l.regularPriceCents, cur)}</span> : null}</div>}
                    {(l.modifiers || []).length > 0 && <div className="text-xs text-slate-500">+ {l.modifiers.map((m) => m.name).join(', ')}</div>}
                  </div>
                  <span className="tabular-nums">{money(l.totalCents, cur)}</span>
                </li>
              ))}
              {s.draft.length > 0 && <li className="bg-[var(--brand)]/10 px-3 py-1 text-[11px] font-bold uppercase tracking-wide text-[var(--brand)]">{s.tabId ? 'New round' : 'This order'}</li>}
              {priced.map((d) => (
                <li key={d.key} className="px-3 py-2">
                  <div className="flex items-start gap-2">
                    <div className="min-w-0 flex-1">
                      <div className="text-sm font-semibold">{d.name}</div>
                      {d.note && <div className="text-[11px] font-semibold text-amber-600 dark:text-amber-400">{d.note} <span className="font-normal text-slate-400 line-through">{money(d.regularCents, cur)}</span></div>}
                      {d.modNames.length > 0 && <div className="text-xs text-slate-500 dark:text-slate-400">+ {d.modNames.join(', ')}</div>}
                    </div>
                    <span className="text-sm tabular-nums">{money((d.priceCents + d.modifiersCents) * d.quantity, cur)}</span>
                  </div>
                  <div className="mt-1 flex items-center gap-1.5">
                    <button type="button" aria-label={`Less ${d.name}`} className="grid h-6 w-6 place-items-center rounded border border-slate-200 dark:border-white/10" onClick={() => (d.quantity > 1 ? s.updateItem(d.key, { quantity: d.quantity - 1 }) : s.removeItem(d.key))}>−</button>
                    <span className="w-5 text-center text-sm tabular-nums">{d.quantity}</span>
                    <button type="button" aria-label={`More ${d.name}`} className="grid h-6 w-6 place-items-center rounded border border-slate-200 dark:border-white/10" onClick={() => s.updateItem(d.key, { quantity: d.quantity + 1 })}>+</button>
                    <input aria-label={`Note for ${d.name}`} placeholder="Note (no ice, lime…)" maxLength={120} className="ml-1 h-6 min-w-0 flex-1 rounded border border-slate-200 bg-transparent px-1.5 text-xs dark:border-white/10" value={d.notes} onChange={(e) => s.updateItem(d.key, { notes: e.target.value })} />
                    <button type="button" aria-label={`Remove ${d.name}`} className="text-slate-400 hover:text-red-600" onClick={() => s.removeItem(d.key)}><Icon name="trash" className="h-4 w-4" /></button>
                  </div>
                </li>
              ))}
              {!lines.length && !s.draft.length && !(s.tabId && order.isLoading) && <li className="px-3 py-8 text-center text-sm text-slate-500 dark:text-slate-400">{s.tabId ? 'Tap drinks to start the first round.' : 'Tap drinks, then Charge.'}</li>}
            </ul>
            <dl className="space-y-0.5 border-t border-slate-200 px-3 py-2 text-[13px] text-slate-600 dark:border-white/10 dark:text-slate-300">
              {o && <div className="flex justify-between"><dt>On the tab</dt><dd className="tabular-nums" aria-label="Tab total">{money(o.totalCents, cur)}</dd></div>}
              {o && Number(o.paidCents) > 0 && <div className="flex justify-between"><dt>Paid</dt><dd className="tabular-nums">− {money(o.paidCents, cur)}</dd></div>}
              {s.draft.length > 0 && <div className="flex justify-between"><dt>{s.tabId ? 'New round' : taxRowLabel(ent, ent.settings?.pricesIncludeTax)}</dt><dd className="tabular-nums">{s.tabId ? money(preview.totalCents, cur) : money(preview.taxCents, cur)}</dd></div>}
              <div className="flex justify-between pt-1 text-base font-bold text-slate-900 dark:text-white"><dt>{s.tabId ? 'Balance' : 'Total'}</dt><dd className="tabular-nums">{money(s.tabId ? balance + (s.draft.length ? preview.totalCents : 0) : preview.totalCents, cur)}</dd></div>
            </dl>
            <TaxSetupNotice products={products} ent={ent} canManage={can('tax.rate.manage')} />
            {error && <div className="px-3"><ErrorText error={error} /></div>}
            <div className="grid grid-cols-2 gap-2 p-3 pt-2">
              {s.tabId ? (
                <>
                  <Button className="col-span-2" size="lg" disabled={!s.draft.length || held} loading={send.isPending} onClick={() => send.mutate()}>Send round {s.draft.length ? money(preview.totalCents, cur) : ''}</Button>
                  <Button variant="secondary" disabled={!tab?.rounds || held || s.draft.length > 0} loading={again.isPending} onClick={() => again.mutate()}>Same again</Button>
                  <Button variant="secondary" disabled={!lines.length || s.draft.length > 0} loading={hold.isPending} onClick={() => hold.mutate()}>{held ? 'Resume' : 'Hold'}</Button>
                  <Button className="col-span-2" variant="secondary" disabled={balance <= 0 || s.draft.length > 0} onClick={() => setModal('pay')}>Close tab · {money(balance, cur)}</Button>
                  {s.draft.length > 0 && <p className="col-span-2 text-center text-[11px] text-slate-500">Send or remove the new round before closing.</p>}
                </>
              ) : (
                <Button className="col-span-2" size="lg" disabled={!s.draft.length} loading={pay.isPending} onClick={() => setModal('pay')}>Charge {money(preview.totalCents, cur)}</Button>
              )}
            </div>
          </aside>
        </div>
      </div>
      {addons && <ModifierModal product={addons} currency={cur} onClose={() => setAddons(null)} onAdd={(mods, variant) => { s.addItem(addons, mods, variant); setAddons(null); }} />}
      <OpenTabModal key={modal === 'open' ? 'open' : 'closed'} open={modal === 'open'} busy={openTab.isPending} error={openTab.error} onClose={() => setModal(null)} onSave={(b) => openTab.mutate(b)} />
      {tab && <OpenTabModal key={`edit-${tab.id}-${modal}`} editing open={modal === 'edit'} initial={tab} busy={editTab.isPending} error={editTab.error} onClose={() => setModal(null)} onSave={(b) => editTab.mutate(b)} />}
      <PaymentModal key={payKey} open={modal === 'pay'} dueCents={payDue} currency={cur} methods={methods.length ? methods : ['CASH', 'CARD']} busy={pay.isPending} error={error} onClose={() => setModal(null)} onPay={(tenders, changeCents) => pay.mutate({ tenders, changeCents })} />
      <ReceiptModal open={modal === 'receipt'} order={receipt} business={ent} onClose={() => setModal(null)} />
      {override.modal}
      {idCheck.modal}
    </POSLayout>
  );
}
