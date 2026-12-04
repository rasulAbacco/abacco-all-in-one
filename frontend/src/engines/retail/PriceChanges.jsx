import { useState } from 'react';
import { api } from '../../shared/api/client.js';
import { useAuth } from '../../shared/auth/AuthContext.jsx';
import { useApi } from '../../shared/hooks/useApi.js';
import { dateTime, money, toCentsInput } from '../../shared/utils/format.js';
import { Badge, Button, ErrorText, Input, Modal, PageHeader, Spinner, Table } from '../../shared/ui/index.jsx';
import { ScanInput } from '../../shared/components/ScanInput.jsx';
import { printHtml } from '../../core/purchasing/utils/poDocument.js';
import { shelfLabelsHtml } from './shelfLabels.js';

const TONE = { draft: 'amber', applied: 'green', cancelled: 'slate' };

/**
 * Price changes (retail engine): draft a batch of new prices, apply it on the day (prices + price history change
 * together) and print shelf labels for the changed items. Labels can also be printed for any items at today's price.
 */
export function PriceChanges() {
  const { ent } = useAuth();
  const cur = ent.currency;
  const list = useApi(() => api.get('/retail/price-changes').then((r) => r.data), []);
  const [modal, setModal] = useState(null); // new | labels | { batch }
  const [error, setError] = useState(null);
  const [busy, setBusy] = useState(null);
  const [notice, setNotice] = useState(null);

  const print = async (productIds) => {
    // Current product records (price, unit, barcode, flags) for the labels.
    const ids = [...new Set(productIds)];
    const products = (await Promise.all(ids.map((id) => api.get(`/catalog/products/${id}`).then((r) => r.data).catch(() => null)))).filter(Boolean);
    printHtml(shelfLabelsHtml(products, { currency: cur, businessName: ent.businessName }));
    return products.length;
  };
  const act = async (b, what) => {
    setBusy(`${b.id}-${what}`); setError(null); setNotice(null);
    try {
      if (what === 'apply') {
        await api.post(`/retail/price-changes/${b.id}/apply`, {});
        const n = await print(b.lines.map((l) => l.productId));
        setNotice(`${b.number} applied: ${b.lines.length === 1 ? '1 new price is' : `${b.lines.length} new prices are`} live on the till. ${n} shelf label${n === 1 ? '' : 's'} sent to the printer.`);
      } else if (what === 'cancel') await api.post(`/retail/price-changes/${b.id}/cancel`, {});
      else if (what === 'labels') await print(b.lines.map((l) => l.productId));
      list.reload();
    } catch (e) { setError(e); } finally { setBusy(null); }
  };

  return (
    <div>
      <PageHeader title="Price changes" subtitle="Plan new prices, apply them on the day, and print shelf labels."
        actions={<><Button variant="secondary" onClick={() => setModal('labels')}>Print shelf labels</Button><Button onClick={() => setModal('new')}>New price change</Button></>} />
      <ErrorText error={error || list.error} />
      {notice && <p role="status" className="mb-3 rounded-xl bg-emerald-50 px-3 py-2 text-sm text-emerald-900 dark:bg-emerald-500/10 dark:text-emerald-200">{notice}</p>}
      {list.loading ? <Spinner /> : (
        <div className="rounded-2xl border bg-white p-2 dark:bg-[#151918]">
          <Table rows={list.data || []} empty="No price changes yet. Start one with New price change." columns={[
            { key: 'number', label: 'Batch', render: (b) => <span className="font-mono">{b.number}</span> },
            { key: 'status', label: 'Status', render: (b) => <Badge tone={TONE[b.status]}>{b.status}</Badge> },
            { key: 'items', label: 'Items', render: (b) => <span title={b.lines.map((l) => `${l.name}: ${money(l.oldPriceCents, cur)} → ${money(l.newPriceCents, cur)}`).join('\n')}>{b.lines.slice(0, 3).map((l) => `${l.name} ${money(l.oldPriceCents, cur)} → ${money(l.newPriceCents, cur)}`).join(', ')}{b.lines.length > 3 ? ` +${b.lines.length - 3} more` : ''}</span> },
            { key: 'effectiveAt', label: 'Effective', render: (b) => (b.effectiveAt ? String(b.effectiveAt).slice(0, 10) : 'when applied') },
            { key: 'appliedAt', label: 'Applied', render: (b) => (b.appliedAt ? dateTime(b.appliedAt) : '') },
            { key: 'actions', label: '', align: 'right', render: (b) => (
              <div className="flex justify-end gap-1">
                {b.status === 'draft' && <><Button size="sm" loading={busy === `${b.id}-apply`} onClick={() => act(b, 'apply')}>Apply &amp; print</Button><Button size="sm" variant="ghost" loading={busy === `${b.id}-cancel`} onClick={() => act(b, 'cancel')}>Cancel</Button></>}
                {b.status === 'applied' && <Button size="sm" variant="secondary" loading={busy === `${b.id}-labels`} onClick={() => act(b, 'labels')}>Print labels</Button>}
              </div>) },
          ]} />
        </div>)}
      {modal === 'new' && <BatchModal currency={cur} onClose={() => setModal(null)} onSaved={() => { setModal(null); list.reload(); }} />}
      {modal === 'labels' && <LabelsModal currency={cur} onClose={() => setModal(null)} onPrint={async (ids) => { await print(ids); setModal(null); }} />}
    </div>
  );
}

/** Pick items by scanning or searching. */
function ItemPicker({ currency, onPick }) {
  const [q, setQ] = useState('');
  const found = useApi(() => (q.trim().length >= 2 ? api.get('/catalog/products', { query: { q: q.trim(), limit: 8 } }).then((r) => r.data.filter((p) => !p.attributes?.role)) : Promise.resolve([])), [q]);
  return (
    <div className="grid gap-2 sm:grid-cols-2">
      <ScanInput onFound={(hit) => { onPick(hit.product); return true; }} />
      <div>
        <Input label="Or search by name" value={q} onChange={(e) => setQ(e.target.value)} aria-label="Search items" />
        {(found.data || []).length > 0 && <div className="mt-1 flex flex-wrap gap-1">{found.data.map((p) => <button key={p.id} type="button" className="rounded-lg border px-2 py-1 text-left text-sm hover:bg-slate-50 dark:hover:bg-white/5" onClick={() => { onPick(p); setQ(''); }}>{p.name} <span className="text-slate-500 dark:text-slate-400">{money(p.priceCents, currency)}</span></button>)}</div>}
      </div>
    </div>
  );
}

function BatchModal({ currency, onClose, onSaved }) {
  const [lines, setLines] = useState([]); // { product, price (text) }
  const [effective, setEffective] = useState('');
  const [pct, setPct] = useState('');
  const [error, setError] = useState(null);
  const [busy, setBusy] = useState(false);
  const add = (p) => setLines((ls) => (ls.some((l) => l.product.id === p.id) ? ls : [...ls, { product: p, price: (p.priceCents / 100).toFixed(2) }]));
  const applyPct = () => { const f = 1 + Number(pct) / 100; if (!Number.isFinite(f) || f <= 0) return; setLines((ls) => ls.map((l) => ({ ...l, price: ((Math.round(l.product.priceCents * f)) / 100).toFixed(2) }))); };
  const valid = lines.length > 0 && lines.every((l) => /^\d+(\.\d{1,2})?$/.test(String(l.price).trim()));
  const save = async () => {
    setBusy(true); setError(null);
    try {
      await api.post('/retail/price-changes', { lines: lines.map((l) => ({ productId: l.product.id, newPriceCents: toCentsInput(l.price) })), ...(effective ? { effectiveAt: new Date(`${effective}T00:00:00`).toISOString() } : {}) });
      onSaved();
    } catch (e) { setError(e); } finally { setBusy(false); }
  };
  return (
    <Modal open wide title="New price change" onClose={onClose} footer={<><Button variant="secondary" onClick={onClose}>Cancel</Button><Button loading={busy} disabled={!valid} onClick={save}>Save draft</Button></>}>
      <ItemPicker currency={currency} onPick={add} />
      {lines.length > 0 && (
        <table className="mt-4 w-full text-sm">
          <thead className="border-b text-xs uppercase text-slate-500 dark:text-slate-400"><tr><th className="py-2 text-left font-medium">Item</th><th className="py-2 text-right font-medium">Now</th><th className="w-32 py-2 text-right font-medium">New price</th><th className="w-10" /></tr></thead>
          <tbody>{lines.map((l, i) => (
            <tr key={l.product.id} className="border-b last:border-0">
              <td className="py-1.5">{l.product.name}</td>
              <td className="py-1.5 text-right tabular-nums text-slate-500 dark:text-slate-400">{money(l.product.priceCents, currency)}{l.product.soldByWeight ? `/${l.product.unit}` : ''}</td>
              <td className="py-1.5 pl-2"><input aria-label={`New price ${l.product.name}`} inputMode="decimal" className="w-full rounded-lg border px-2 py-1 text-right tabular-nums dark:bg-white/5" value={l.price} onChange={(e) => setLines(lines.map((x, j) => (j === i ? { ...x, price: e.target.value } : x)))} /></td>
              <td className="py-1.5 text-right"><button type="button" aria-label={`Remove ${l.product.name}`} className="rounded px-2 text-red-600 dark:text-red-400" onClick={() => setLines(lines.filter((_, j) => j !== i))}>×</button></td>
            </tr>))}</tbody>
        </table>)}
      <div className="mt-4 grid gap-3 sm:grid-cols-3">
        <div className="flex items-end gap-2 sm:col-span-2"><Input className="flex-1" label="Change all by %" inputMode="decimal" placeholder="e.g. -10 or 5" value={pct} onChange={(e) => setPct(e.target.value)} /><Button variant="secondary" disabled={!lines.length || !pct} onClick={applyPct}>Apply %</Button></div>
        <Input label="Effective date (optional)" type="date" value={effective} onChange={(e) => setEffective(e.target.value)} />
      </div>
      <p className="mt-2 text-xs text-slate-500 dark:text-slate-400">Saving keeps today's prices. Apply the batch when the new prices start: the till changes at once and the shelf labels print.</p>
      <ErrorText error={error} />
    </Modal>
  );
}

function LabelsModal({ currency, onClose, onPrint }) {
  const [items, setItems] = useState([]);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState(null);
  const add = (p) => setItems((xs) => (xs.some((x) => x.id === p.id) ? xs : [...xs, p]));
  return (
    <Modal open wide title="Print shelf labels" onClose={onClose} footer={<><Button variant="secondary" onClick={onClose}>Cancel</Button><Button loading={busy} disabled={!items.length} onClick={async () => { setBusy(true); try { await onPrint(items.map((p) => p.id)); } catch (e) { setError(e); setBusy(false); } }}>Print {items.length || ''} label{items.length === 1 ? '' : 's'}</Button></>}>
      <ItemPicker currency={currency} onPick={add} />
      <ul className="mt-3 flex flex-wrap gap-1">{items.map((p) => <li key={p.id} className="rounded-lg bg-slate-100 px-2 py-1 text-sm dark:bg-white/10">{p.name} · {money(p.priceCents, currency)} <button type="button" aria-label={`Remove ${p.name}`} className="ml-1 text-slate-500" onClick={() => setItems(items.filter((x) => x.id !== p.id))}>×</button></li>)}</ul>
      <ErrorText error={error} />
    </Modal>
  );
}
