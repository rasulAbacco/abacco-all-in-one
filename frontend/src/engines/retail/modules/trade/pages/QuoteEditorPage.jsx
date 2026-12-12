import { useMemo, useRef, useState } from 'react';
import { Link, useNavigate, useParams, useSearchParams } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import { api, newKey } from '../../../../../shared/api/client.js';
import { useAuth } from '../../../../../shared/auth/AuthContext.jsx';
import { Badge, Button, Card, ErrorText, Input, Modal, PageHeader, Spinner } from '../../../../../shared/ui/index.jsx';
import { date, money, qty as fmtQty } from '../../../../../shared/utils/format.js';
import { computeBill } from '../../../../../shared/utils/pricing.js';
import { usePosData } from '../../../../../shared/pos/usePosData.js';
import { useManagerOverride } from '../../../../../shared/pos/ManagerOverride.jsx';
import { tradeApi } from '../api/trade.api.js';
import { useQuote, useTradeMutation } from '../hooks/useTrade.js';
import { StandingBadge } from '../components/StandingBadge.jsx';
import { CONVERTIBLE, QUOTE_LABEL, fitsCredit, measureKind, tradeUnitPrice, validUntilFrom } from '../utils/trade.rules.js';
import { parseLineQty } from '../validation/trade.schema.js';
import { esc, printDocument } from '../utils/print.js';
import { QUOTE_TONE } from './QuotesPage.jsx';

const cell = 'h-9 rounded-lg border px-2 text-sm dark:border-white/10 dark:bg-white/5';

/** /retail/quotes/new (optionally ?customer=<id>) and /retail/quotes/:id: make, change, send and invoice a quote. */
export function QuoteEditorPage() {
  const { id } = useParams();
  const [params] = useSearchParams();
  const nav = useNavigate();
  const isNew = id === 'new';
  const q = useQuote(isNew ? null : id);
  const [editing, setEditing] = useState(false);
  if (!isNew && q.isLoading) return <Spinner />;
  if (!isNew && q.error) return <ErrorText error={q.error} />;
  if (isNew || editing) {
    return <QuoteForm initial={isNew ? null : q.data} customerId={isNew ? params.get('customer') : null}
      onCancel={() => (isNew ? nav('/retail/quotes') : setEditing(false))}
      onSaved={(saved) => { setEditing(false); if (isNew) nav(`/retail/quotes/${saved.id}`, { replace: true }); else q.refetch(); }} />;
  }
  return <QuoteView quote={q.data} onEdit={() => setEditing(true)} />;
}

/** Contractor terms for the customer on a quote (null for walk-ins and customers not on trade terms). */
function useTerms(customerId) {
  return useQuery({ queryKey: ['retail', 'trade', 'terms', customerId], queryFn: () => tradeApi.terms(customerId), enabled: !!customerId });
}

function QuoteForm({ initial, customerId: presetCustomer, onCancel, onSaved }) {
  const { ent } = useAuth();
  const pos = usePosData(ent.businessId);
  const override = useManagerOverride();
  const products = useMemo(() => (pos.data?.products || []).filter((p) => !p.attributes?.role && p.isAvailable !== false), [pos.data]);
  const byId = useMemo(() => new Map(products.map((p) => [p.id, p])), [products]);
  const [customer, setCustomer] = useState(initial?.customerId ? { id: initial.customerId, name: initial.customerName } : presetCustomer ? { id: presetCustomer, name: '' } : null);
  const [walkIn, setWalkIn] = useState({ name: initial && !initial.customerId ? initial.customerName || '' : '', phone: initial && !initial.customerId ? initial.customerPhone || '' : '' });
  const [lines, setLines] = useState(() => (initial?.lines || []).filter((l) => l.productId).map((l) => ({ key: newKey(), productId: l.productId, variantId: l.variantId, name: l.name, unit: l.unit, qtyText: String(l.quantity), discountPercent: l.discountPercent || 0 })));
  const [notes, setNotes] = useState(initial?.notes || '');
  const [validUntil, setValidUntil] = useState(initial?.validUntil && initial.status !== 'expired' ? initial.validUntil : validUntilFrom());
  const [search, setSearch] = useState('');
  const [pickCustomer, setPickCustomer] = useState(false);
  const terms = useTerms(customer?.id);
  const trade = terms.data?.isActive ? terms.data : null;
  const shownName = customer ? (customer.name || terms.data?.company || terms.data?.name || 'Customer') : null;

  const hits = useMemo(() => {
    const s = search.trim().toLowerCase();
    if (!s) return [];
    return products.filter((p) => p.name.toLowerCase().includes(s) || [p.sku, p.barcode, p.plu].some((c) => c && String(c).toLowerCase() === s)).slice(0, 8);
  }, [products, search]);
  const add = (p) => {
    setLines((ls) => [...ls, { key: newKey(), productId: p.id, name: p.name, unit: p.unit, qtyText: '1', discountPercent: p.discountPercent || 0 }]);
    setSearch('');
  };
  const set = (key, patch) => setLines((ls) => ls.map((l) => (l.key === key ? { ...l, ...patch } : l)));

  // Preview with the shared pricing engine (trade price for contractors); the server prices the quote again on save.
  const priced = lines.map((l) => {
    const p = byId.get(l.productId);
    const list = Number(p?.priceCents ?? 0);
    const parsed = parseLineQty(l.qtyText, l.unit || p?.unit);
    return { ...l, p, list, unitPriceCents: trade ? tradeUnitPrice(list, trade.discountPercent) : list, quantity: parsed.quantity || 0, qtyError: parsed.error, taxRates: p?.taxRates || [] };
  });
  const bill = computeBill({ lines: priced.map((l) => ({ quantity: l.quantity, unitPriceCents: l.unitPriceCents, discountPercent: Number(l.discountPercent) || 0, taxRates: l.taxRates })), pricesIncludeTax: ent.settings?.pricesIncludeTax, roundingIncrementCents: 1 });
  const invalid = !priced.length || priced.some((l) => l.qtyError || !l.p) || (customer && !customer.id);

  const save = useTradeMutation(async () => {
    const body = {
      ...(customer ? { customerId: customer.id } : { customerId: null, customerName: walkIn.name.trim() || undefined, customerPhone: walkIn.phone.trim() || undefined }),
      notes: notes.trim() || null, validUntil,
      lines: priced.map((l) => ({ productId: l.productId, ...(l.variantId ? { variantId: l.variantId } : {}), quantity: l.quantity, ...(Number(l.discountPercent) ? { discountPercent: Number(l.discountPercent) } : {}) })),
    };
    return override.run((headers) => (initial ? tradeApi.updateQuote({ id: initial.id, ...body }, headers) : tradeApi.createQuote(body, headers)));
  }, { onSuccess: onSaved });

  const m = (c) => money(c, ent.currency);
  return (
    <div>
      <PageHeader title={initial ? `Edit quote ${initial.number}` : 'New quote'} subtitle={trade ? `Trade prices for ${shownName}: ${trade.discountPercent}% off list.` : 'Prices are today\'s list prices. Pick a contractor to quote at their trade price.'}
        actions={<div className="flex gap-2"><Button variant="secondary" onClick={onCancel}>Cancel</Button><Button loading={save.isPending} disabled={invalid} onClick={() => save.mutate()}>Save quote</Button></div>} />
      {pos.loading && <Spinner />}
      <ErrorText error={pos.error} />
      <div className="grid gap-4 lg:grid-cols-[1fr_320px]">
        <Card title="Items">
          <div className="relative mb-3">
            <input aria-label="Add item" placeholder="Search item name or scan / type a code" className="w-full rounded-xl border px-3 py-2 text-sm dark:border-white/10 dark:bg-white/5" value={search} onChange={(e) => setSearch(e.target.value)}
              onKeyDown={(e) => { if (e.key === 'Enter' && hits[0]) { e.preventDefault(); add(hits[0]); } }} />
            {hits.length > 0 && (
              <ul className="absolute z-20 mt-1 w-full overflow-hidden rounded-xl border bg-white shadow-lg dark:border-white/10 dark:bg-[#151918]" role="listbox" aria-label="Matching items">
                {hits.map((p) => <li key={p.id}><button type="button" role="option" aria-selected="false" className="flex w-full justify-between px-3 py-2 text-left text-sm hover:bg-slate-50 dark:hover:bg-white/5" onClick={() => add(p)}><span>{p.name}</span><span className="tabular-nums text-slate-500 dark:text-slate-400">{m(p.priceCents)}{measureKind(p.unit) ? ` / ${p.unit}` : ''}</span></button></li>)}
              </ul>
            )}
          </div>
          {!priced.length ? <p className="p-6 text-center text-sm text-slate-500 dark:text-slate-400">Search and add the items for the job. Cable, pipe and rope take metres (2.5); loose nails take kg (0.75).</p> : (
            <div className="overflow-x-auto">
              <table className="w-full text-sm">
                <thead className="border-b text-left text-xs uppercase text-slate-500 dark:text-slate-400"><tr><th className="px-2 py-2">Item</th><th className="px-2 py-2">Qty</th><th className="px-2 py-2 text-right">Price</th><th className="px-2 py-2">Disc %</th><th className="px-2 py-2 text-right">Amount</th><th /></tr></thead>
                <tbody>
                  {priced.map((l, i) => (
                    <tr key={l.key} className="border-b last:border-0" data-line={l.name}>
                      <td className="px-2 py-2 font-medium">{l.name}{!l.p && <span className="block text-xs text-red-600">No longer on sale</span>}</td>
                      <td className="px-2 py-2"><div className="flex items-center gap-1"><input aria-label={`Quantity ${l.name}`} inputMode="decimal" className={`${cell} w-20 ${l.qtyError ? 'border-red-500' : ''}`} value={l.qtyText} onChange={(e) => set(l.key, { qtyText: e.target.value })} /><span className="text-xs text-slate-500">{l.unit !== 'each' ? l.unit : ''}</span></div>{l.qtyError && <span className="text-xs text-red-600">{l.qtyError}</span>}</td>
                      <td className="px-2 py-2 text-right tabular-nums">{l.unitPriceCents !== l.list && <span className="mr-1 text-xs text-slate-400 line-through">{m(l.list)}</span>}{m(l.unitPriceCents)}</td>
                      <td className="px-2 py-2"><input aria-label={`Discount ${l.name}`} inputMode="decimal" className={`${cell} w-16`} value={l.discountPercent} onChange={(e) => set(l.key, { discountPercent: e.target.value })} /></td>
                      <td className="px-2 py-2 text-right tabular-nums">{m((bill.lines[i]?.lineSubtotalCents || 0) - (bill.lines[i]?.lineDiscountCents || 0))}</td>
                      <td className="px-2 py-2 text-right"><button type="button" aria-label={`Remove ${l.name}`} className="rounded-lg px-2 py-1 text-xs text-red-600 hover:bg-red-50 dark:hover:bg-red-500/10" onClick={() => setLines((ls) => ls.filter((x) => x.key !== l.key))}>Remove</button></td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </Card>
        <div className="space-y-4">
          <Card title="Customer" actions={<Button size="sm" variant="secondary" onClick={() => setPickCustomer(true)}>{customer ? 'Change' : 'Pick customer'}</Button>}>
            {customer ? (
              <div className="space-y-1 text-sm">
                <div className="font-medium">{shownName}</div>
                {trade ? <><div className="text-slate-600 dark:text-slate-300">Trade {trade.discountPercent}% off · {trade.termsDays}-day terms</div><StandingBadge account={trade} /></> : <div className="text-slate-500 dark:text-slate-400">Not on trade terms: list prices.</div>}
                <button type="button" className="block text-xs text-slate-500 underline" onClick={() => setCustomer(null)}>Make it a walk-in quote</button>
              </div>
            ) : (
              <div className="space-y-2">
                <Input label="Name (walk-in)" aria-label="Walk-in name" value={walkIn.name} onChange={(e) => setWalkIn({ ...walkIn, name: e.target.value })} />
                <Input label="Phone" aria-label="Walk-in phone" value={walkIn.phone} onChange={(e) => setWalkIn({ ...walkIn, phone: e.target.value })} />
              </div>
            )}
          </Card>
          <Card title="Details">
            <Input label="Valid until" type="date" value={validUntil} onChange={(e) => setValidUntil(e.target.value)} />
            <label className="mt-3 block text-sm"><span className="mb-1 block font-medium text-slate-700 dark:text-slate-200">Notes on the quote</span><textarea className="w-full rounded-xl border px-3 py-2 dark:border-white/15 dark:bg-white/5" rows={3} value={notes} onChange={(e) => setNotes(e.target.value)} placeholder="e.g. Site: Plot 14 rewiring. Delivery extra." /></label>
          </Card>
          <Card title="Total">
            <dl className="space-y-1 text-sm">
              <div className="flex justify-between"><dt>Subtotal</dt><dd className="tabular-nums">{m(bill.subtotalCents)}</dd></div>
              {bill.lineDiscountCents > 0 && <div className="flex justify-between text-green-700 dark:text-green-400"><dt>Discount</dt><dd className="tabular-nums">-{m(bill.lineDiscountCents)}</dd></div>}
              <div className="flex justify-between"><dt>Tax</dt><dd className="tabular-nums">{m(bill.taxCents)}</dd></div>
              <div className="flex justify-between text-lg font-bold"><dt>Total</dt><dd className="tabular-nums" aria-label="Quote total">{m(bill.totalCents)}</dd></div>
            </dl>
            <p className="mt-2 text-xs text-slate-500 dark:text-slate-400">Worked out again by the server when you save.</p>
          </Card>
          <ErrorText error={save.error} />
        </div>
      </div>
      {pickCustomer && <CustomerPicker onClose={() => setPickCustomer(false)} onPick={(c) => { setCustomer({ id: c.id, name: c.company || c.name }); setPickCustomer(false); }} />}
      {override.modal}
    </div>
  );
}

/** Pick a contractor (listed first) or any customer by name / phone. */
function CustomerPicker({ onClose, onPick }) {
  const [qText, setQText] = useState('');
  const contractors = useQuery({ queryKey: ['retail', 'trade', 'accounts', {}], queryFn: () => tradeApi.accounts() });
  const found = useQuery({ queryKey: ['customers', 'search', qText], queryFn: async () => (await api.get('/customers', { query: { q: qText, limit: 15 } })).data, enabled: qText.trim().length > 1 });
  const s = qText.trim().toLowerCase();
  const list = (contractors.data?.data || []).filter((c) => !s || `${c.name} ${c.company || ''} ${c.phone || ''}`.toLowerCase().includes(s));
  return (
    <Modal open title="Pick customer" onClose={onClose}>
      <Input autoFocus placeholder="Name, company or phone" aria-label="Find customer" value={qText} onChange={(e) => setQText(e.target.value)} />
      {list.length > 0 && <p className="mt-3 text-xs font-semibold uppercase text-slate-500">Contractors</p>}
      <ul className="mt-1 space-y-1">{list.map((c) => <li key={c.customerId}><button type="button" className="flex w-full justify-between rounded-lg border px-3 py-2 text-left text-sm hover:bg-slate-50 dark:border-white/10 dark:hover:bg-white/5" onClick={() => onPick({ id: c.customerId, name: c.name, company: c.company })}><span>{c.company || c.name}</span><span className="text-xs text-slate-500">{c.discountPercent}% trade</span></button></li>)}</ul>
      {(found.data || []).length > 0 && <p className="mt-3 text-xs font-semibold uppercase text-slate-500">Customers</p>}
      <ul className="mt-1 space-y-1">{(found.data || []).filter((c) => !list.some((x) => x.customerId === c.id)).map((c) => <li key={c.id}><button type="button" className="w-full rounded-lg border px-3 py-2 text-left text-sm hover:bg-slate-50 dark:border-white/10 dark:hover:bg-white/5" onClick={() => onPick(c)}>{c.company || c.name} <span className="text-xs text-slate-500">{c.phone}</span></button></li>)}</ul>
    </Modal>
  );
}

function printQuote(q, ent) {
  const m = (c) => money(c, ent.currency);
  return printDocument(`Quote ${q.number}`, `
    <h1>${esc(ent.businessName)}</h1><h2>Quotation ${esc(q.number)}</h2>
    <p>Date ${esc(date(q.createdAt))} · Valid until ${esc(q.validUntil ? date(`${q.validUntil}T12:00:00`) : '')}<br/>For <strong>${esc(q.customerName || 'Walk-in customer')}</strong>${q.customerPhone ? ` · ${esc(q.customerPhone)}` : ''}</p>
    <table><thead><tr><th>Item</th><th class="r">Qty</th><th class="r">Unit price</th><th class="r">Disc.</th><th class="r">Amount</th></tr></thead><tbody>
    ${q.lines.map((l) => `<tr><td>${esc(l.name)}${l.priceNote ? `<div class="muted">${esc(l.priceNote)}</div>` : ''}</td><td class="r">${esc(fmtQty(l.quantity))} ${l.unit !== 'each' ? esc(l.unit) : ''}</td><td class="r">${m(l.unitPriceCents)}</td><td class="r">${l.discountPercent ? `${l.discountPercent}%` : ''}</td><td class="r">${m(l.lineSubtotalCents - l.lineDiscountCents)}</td></tr>`).join('')}
    </tbody></table>
    <table style="width:280px;margin-left:auto"><tr><td>Net amount</td><td class="r">${m(q.lines.reduce((t, l) => t + l.lineSubtotalCents - l.lineDiscountCents, 0))}</td></tr>
    ${q.discountCents ? `<tr><td>You save (vs list)</td><td class="r">${m(q.discountCents)}</td></tr>` : ''}
    <tr><td>Tax</td><td class="r">${m(q.taxCents)}</td></tr><tr><td><strong>Total</strong></td><td class="r"><strong>${m(q.totalCents)}</strong></td></tr></table>
    ${q.notes ? `<p>${esc(q.notes)}</p>` : ''}<p class="muted">Prices are held until the date above. Stock is not reserved until the quote is accepted and invoiced.</p>`);
}

function QuoteView({ quote: q, onEdit }) {
  const { ent, can } = useAuth();
  const override = useManagerOverride();
  const terms = useTerms(q.customerId);
  const [done, setDone] = useState(null); // convert result
  const [confirm, setConfirm] = useState(null); // 'account' | 'till'
  const keyRef = useRef(null);
  const status = useTradeMutation(tradeApi.setStatus);
  const convert = useTradeMutation(({ settle }) => {
    keyRef.current = keyRef.current || newKey(); // same key if the click is retried after a network error
    return override.run((headers) => tradeApi.convert({ id: q.id, settle, key: keyRef.current }, headers));
  }, { onSuccess: (r) => { setDone(r); setConfirm(null); keyRef.current = null; } });
  const m = (c) => money(c, ent.currency);
  const open = CONVERTIBLE.includes(q.status);
  const trade = terms.data;
  const canSell = can('orders.order.create') && can('payments.payment.take');
  const fits = !trade || fitsCredit(trade, q.totalCents);
  const listTotal = q.lines.reduce((s, l) => s + Math.round((l.regularPriceCents || l.unitPriceCents) * l.quantity), 0);
  return (
    <div>
      <PageHeader title={<span className="inline-flex items-center gap-2">Quote {q.number} <Badge tone={QUOTE_TONE[q.status]}>{QUOTE_LABEL[q.status]}</Badge></span>}
        subtitle={`${q.customerName || 'Walk-in customer'} · ${date(q.createdAt)}${q.validUntil ? ` · valid until ${date(`${q.validUntil}T12:00:00`)}` : ''}`}
        actions={<div className="flex flex-wrap gap-2">
          <Link to="/retail/quotes" className="rounded-xl border px-4 py-2 text-sm hover:bg-slate-50 dark:border-white/10 dark:hover:bg-white/5">All quotes</Link>
          <Button variant="secondary" onClick={() => printQuote(q, ent)}>Print</Button>
          {(open || q.status === 'declined' || q.status === 'expired') && <Button variant="secondary" onClick={onEdit}>{q.status === 'expired' ? 'Update prices' : 'Edit'}</Button>}
        </div>} />
      {done && (
        <div role="status" className="mb-4 rounded-2xl border border-green-200 bg-green-50 p-4 text-sm text-green-900 dark:border-green-500/30 dark:bg-green-500/10 dark:text-green-200">
          {done.invoice ? <>Invoice <strong>{done.invoice.number}</strong> issued and {m(done.order.totalCents)} charged to the account (bill {done.order.number}).</> : <>Bill <strong>{done.order.number}</strong> is waiting at the till as “Quote {q.number}”. Open <Link className="underline" to="/pos">the till</Link> → Held bills to take payment.</>}
        </div>
      )}
      <div className="grid gap-4 lg:grid-cols-[1fr_320px]">
        <Card title="Items">
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead className="border-b text-left text-xs uppercase text-slate-500 dark:text-slate-400"><tr><th className="px-2 py-2">Item</th><th className="px-2 py-2 text-right">Qty</th><th className="px-2 py-2 text-right">Price</th><th className="px-2 py-2 text-right">Disc.</th><th className="px-2 py-2 text-right">Amount</th></tr></thead>
              <tbody>{q.lines.map((l, i) => (
                <tr key={i} className="border-b last:border-0" data-line={l.name}>
                  <td className="px-2 py-2"><div className="font-medium">{l.name}</div>{l.priceNote && <div className="text-xs text-green-700 dark:text-green-400">{l.priceNote}</div>}</td>
                  <td className="px-2 py-2 text-right tabular-nums">{fmtQty(l.quantity)} {l.unit !== 'each' ? l.unit : ''}</td>
                  <td className="px-2 py-2 text-right tabular-nums">{l.regularPriceCents && <span className="mr-1 text-xs text-slate-400 line-through">{m(l.regularPriceCents)}</span>}{m(l.unitPriceCents)}</td>
                  <td className="px-2 py-2 text-right">{l.discountPercent ? `${l.discountPercent}%` : ''}</td>
                  <td className="px-2 py-2 text-right tabular-nums">{m(l.lineSubtotalCents - l.lineDiscountCents)}</td>
                </tr>
              ))}</tbody>
            </table>
          </div>
          {q.notes && <p className="mt-3 rounded-xl bg-slate-50 p-3 text-sm dark:bg-white/5">{q.notes}</p>}
        </Card>
        <div className="space-y-4">
          <Card title="Total">
            <dl className="space-y-1 text-sm">
              {q.discountCents > 0 && <div className="flex justify-between text-slate-500 dark:text-slate-400"><dt>At list price</dt><dd className="tabular-nums">{m(listTotal)}</dd></div>}
              {q.discountCents > 0 && <div className="flex justify-between text-green-700 dark:text-green-400"><dt>{q.tradeDiscountPercent ? 'Trade price & discounts' : 'Discounts'}</dt><dd className="tabular-nums">-{m(q.discountCents)}</dd></div>}
              <div className="flex justify-between"><dt>Tax</dt><dd className="tabular-nums">{m(q.taxCents)}</dd></div>
              <div className="flex justify-between text-lg font-bold"><dt>Total</dt><dd className="tabular-nums" aria-label="Quote total">{m(q.totalCents)}</dd></div>
            </dl>
          </Card>
          {trade && (
            <Card title="Contractor account">
              <div className="space-y-1 text-sm">
                <StandingBadge account={trade} />
                <div className="flex justify-between"><span>Owes now</span><span className="tabular-nums">{m(trade.balanceCents)}</span></div>
                <div className="flex justify-between"><span>Credit left</span><span className="tabular-nums">{trade.availableCents === null ? 'No limit' : m(trade.availableCents)}</span></div>
                {!fits && <p className="text-xs text-red-600 dark:text-red-400">This quote is more than the credit left. Take a payment first or send it to the till.</p>}
              </div>
            </Card>
          )}
          {q.status === 'converted' && q.order && (
            <Card title="Invoiced">
              <p className="text-sm">Bill {q.order.number}{q.invoice ? <> · invoice <strong>{q.invoice.number}</strong></> : ' · waiting at the till'}.</p>
            </Card>
          )}
          {(open || q.status === 'declined') && (
            <Card title="Next step">
              <div className="grid gap-2">
                {open && canSell && q.status !== 'expired' && <Button disabled={!q.customerId || !fits} title={!q.customerId ? 'Pick a customer on the quote to charge their account' : undefined} onClick={() => setConfirm('account')}>Invoice on account</Button>}
                {open && canSell && q.status !== 'expired' && <Button variant="secondary" onClick={() => setConfirm('till')}>Send to till for payment</Button>}
                {q.status === 'draft' && <Button variant="secondary" loading={status.isPending} onClick={() => status.mutate({ id: q.id, status: 'sent' })}>Mark as sent</Button>}
                {['draft', 'sent'].includes(q.status) && <Button variant="secondary" loading={status.isPending} onClick={() => status.mutate({ id: q.id, status: 'accepted' })}>Customer accepted</Button>}
                {q.status === 'sent' && <Button variant="secondary" onClick={() => status.mutate({ id: q.id, status: 'declined' })}>Customer declined</Button>}
                <Button variant="secondary" className="text-red-600" onClick={() => status.mutate({ id: q.id, status: 'cancelled' })}>Cancel quote</Button>
                {q.status === 'expired' && <p className="text-xs text-amber-700 dark:text-amber-300">Past its valid-until date. Update prices to renew it before invoicing.</p>}
              </div>
              <ErrorText error={status.error} />
            </Card>
          )}
        </div>
      </div>
      {confirm && (
        <Modal open title={confirm === 'account' ? 'Invoice on account' : 'Send to till'} onClose={() => setConfirm(null)}
          footer={<><Button variant="secondary" onClick={() => setConfirm(null)}>Back</Button><Button loading={convert.isPending} onClick={() => convert.mutate({ settle: confirm })}>{confirm === 'account' ? `Charge ${m(q.totalCents)}` : 'Send to till'}</Button></>}>
          <p className="text-sm">{confirm === 'account'
            ? <>A bill at the quoted prices is charged to <strong>{q.customerName}</strong>'s account and the invoice is issued now. Stock comes off now.</>
            : <>A bill at the quoted prices is parked at the till as “Quote {q.number}”. Open it from Held bills to take cash, card or part payment. The invoice is issued when it is paid.</>}</p>
          <ErrorText error={convert.error} />
        </Modal>
      )}
      {override.modal}
    </div>
  );
}
