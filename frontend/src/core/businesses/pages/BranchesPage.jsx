import { useState } from 'react';
import { Link } from 'react-router-dom';
import { useAuth } from '../../../shared/auth/AuthContext.jsx';
import { useApi } from '../../../shared/hooks/useApi.js';
import { money } from '../../../shared/utils/format.js';
import { Badge, Button, Card, Empty, ErrorText, Input, Modal, PageHeader, Select, Spinner, Stat, Table } from '../../../shared/ui/index.jsx';
import { branchesApi } from '../api/branches.api.js';

const iso = (d) => d.toISOString().slice(0, 10);

/** Copy this store's items and prices to another store. */
function CopyModal({ stores, onClose, onDone }) {
  const [target, setTarget] = useState(stores[0]?.id || '');
  const [updatePrices, setUpdatePrices] = useState(true);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState(null);
  const go = async () => { setBusy(true); setError(null); try { onDone(await branchesApi.copyCatalog({ targetBusinessId: target, updatePrices })); } catch (e) { setError(e); setBusy(false); } };
  return (
    <Modal open title="Copy items and prices" onClose={onClose} footer={<><Button variant="secondary" onClick={onClose}>Cancel</Button><Button loading={busy} disabled={!target} onClick={go}>Copy items</Button></>}>
      <p className="mb-3 text-sm text-slate-600 dark:text-slate-300">Items are matched by SKU, then barcode, then name. Missing items and categories are created with no stock. Stock is never copied.</p>
      <Select label="To store" value={target} onChange={(e) => setTarget(e.target.value)} options={stores.map((s) => ({ value: s.id, label: s.name }))} />
      <label className="mt-3 flex items-center gap-2 text-sm"><input type="checkbox" checked={updatePrices} onChange={(e) => setUpdatePrices(e.target.checked)} /> Also update prices and costs of items already there</label>
      <div className="mt-3"><ErrorText error={error} /></div>
    </Modal>
  );
}

/** Send stock from this store to another. Out here and in there happen together, or not at all. */
function TransferModal({ stores, onClose, onDone }) {
  const [target, setTarget] = useState(stores[0]?.id || '');
  const [q, setQ] = useState('');
  const [found, setFound] = useState([]);
  const [lines, setLines] = useState([]);
  const [note, setNote] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState(null);
  const search = async (e) => { e.preventDefault(); if (!q.trim()) return; setError(null); try { const r = await branchesApi.searchProducts(q.trim()); setFound(r.filter((p) => p.trackStock)); if (r.length === 1 && r[0].trackStock) add(r[0]); } catch (x) { setError(x); } };
  const add = (p) => { setLines((l) => (l.some((x) => x.id === p.id) ? l : [...l, { id: p.id, name: p.name, stock: Number(p.stockQuantity ?? p.stock ?? 0), quantity: '1' }])); setFound([]); setQ(''); };
  const valid = target && lines.length && lines.every((l) => Number(l.quantity) > 0);
  const go = async () => {
    setBusy(true); setError(null);
    try { onDone(await branchesApi.transfer({ targetBusinessId: target, note: note.trim() || undefined, lines: lines.map((l) => ({ productId: l.id, quantity: Number(l.quantity) })) })); } catch (e) { setError(e); setBusy(false); }
  };
  return (
    <Modal open wide title="Send stock to another store" onClose={onClose} footer={<><Button variant="secondary" onClick={onClose}>Cancel</Button><Button loading={busy} disabled={!valid} onClick={go}>Send stock</Button></>}>
      <div className="grid gap-3 sm:grid-cols-2">
        <Select label="To store" value={target} onChange={(e) => setTarget(e.target.value)} options={stores.map((s) => ({ value: s.id, label: s.name }))} />
        <Input label="Note" value={note} onChange={(e) => setNote(e.target.value)} placeholder="Optional, e.g. weekend top-up" />
      </div>
      <form onSubmit={search} className="mt-3 flex items-end gap-2">
        <Input className="flex-1" label="Find item" value={q} onChange={(e) => setQ(e.target.value)} placeholder="Name, SKU or scan a barcode" />
        <Button type="submit" variant="secondary">Find</Button>
      </form>
      {found.length > 0 && <ul className="mt-2 max-h-40 overflow-auto rounded-xl border dark:border-white/10">{found.map((p) => <li key={p.id}><button type="button" className="flex w-full justify-between px-3 py-2 text-left text-sm hover:bg-slate-50 dark:hover:bg-white/5" onClick={() => add(p)}><span>{p.name}</span><span className="text-slate-500 dark:text-slate-400">{Number(p.stockQuantity ?? p.stock ?? 0)} in stock</span></button></li>)}</ul>}
      <div className="mt-3 space-y-2">
        {lines.length === 0 ? <Empty text="Add the items to send." /> : lines.map((l) => (
          <div key={l.id} className="flex items-end gap-2">
            <div className="flex-1 text-sm"><p className="font-medium">{l.name}</p><p className="text-slate-500 dark:text-slate-400">{l.stock} here now</p></div>
            <Input className="w-28" label={`Quantity ${l.name}`} type="number" min="0" step="any" value={l.quantity} onChange={(e) => setLines(lines.map((x) => (x.id === l.id ? { ...x, quantity: e.target.value } : x)))} />
            <Button variant="secondary" aria-label={`Remove ${l.name}`} onClick={() => setLines(lines.filter((x) => x.id !== l.id))}>Remove</Button>
          </div>
        ))}
      </div>
      <p className="mt-3 text-xs text-slate-500 dark:text-slate-400">The item must already exist in the other store (copy items first). If any item is short, nothing moves.</p>
      <div className="mt-2"><ErrorText error={error} /></div>
    </Modal>
  );
}

/** Multi-branch: every store in the account side by side, copy items and prices, and stock transfers. */
export function BranchesPage() {
  const { ent } = useAuth();
  const cur = ent?.currency;
  const [range, setRange] = useState(() => ({ from: iso(new Date()), to: iso(new Date()) }));
  const r = useApi(() => branchesApi.overview(range), [range.from, range.to]);
  const [modal, setModal] = useState(null);
  const [done, setDone] = useState(null);
  const rows = r.data?.data || [];
  const others = rows.filter((x) => !x.current);
  const finish = (msg) => { setModal(null); setDone(msg); r.reload(); };
  return (
    <div>
      <PageHeader title="Branches" subtitle="All your stores together. Copy items and prices, and send stock between stores."
        actions={<><Button variant="secondary" disabled={!others.length} onClick={() => setModal('copy')}>Copy items to a store</Button><Button disabled={!others.length} onClick={() => setModal('transfer')}>Send stock</Button></>} />
      {done && <div role="status" className="mb-3 rounded-xl bg-emerald-50 px-3 py-2 text-sm text-emerald-800 dark:bg-emerald-500/10 dark:text-emerald-300">{done}</div>}
      <div className="mb-3 flex flex-wrap items-end gap-3">
        <Input label="From" type="date" value={range.from} onChange={(e) => setRange({ ...range, from: e.target.value })} />
        <Input label="To" type="date" value={range.to} onChange={(e) => setRange({ ...range, to: e.target.value })} />
      </div>
      <ErrorText error={r.error} />
      {r.loading && !r.data ? <Spinner /> : (
        <>
          <div className="mb-4 grid gap-3 sm:grid-cols-4">
            <Stat label="Stores" value={r.data?.totals.stores ?? 0} />
            <Stat label="Bills" value={r.data?.totals.bills ?? 0} />
            <Stat label="Net sales" value={money(r.data?.totals.netCents ?? 0, cur)} />
            <Stat label="Stock value" value={money(r.data?.totals.stockValueCents ?? 0, cur)} />
          </div>
          <Card title="Stores">
            <Table rows={rows} columns={[
              { key: 'name', label: 'Store', render: (x) => <span className="font-medium">{x.name} {x.current && <Badge tone="blue">this store</Badge>}</span> },
              { key: 'bills', label: 'Bills', right: true, render: (x) => (x.canSee ? x.bills : '-') },
              { key: 'net', label: 'Net sales', right: true, render: (x) => (x.canSee ? money(x.netCents, cur) : '-') },
              { key: 'avg', label: 'Average bill', right: true, render: (x) => (x.canSee ? money(x.avgBillCents, cur) : '-') },
              { key: 'top', label: 'Top sellers', render: (x) => (x.topProducts?.length ? x.topProducts.join(', ') : '-') },
              { key: 'stock', label: 'Stock value', right: true, render: (x) => (x.stockValueCents == null ? '-' : money(x.stockValueCents, cur)) },
              { key: 'low', label: 'Low / out', right: true, render: (x) => (x.low == null ? '-' : `${x.low} / ${x.out}`) },
            ]} />
            {!others.length && <p className="mt-3 text-sm text-slate-600 dark:text-slate-300">This is your only store. <Link className="font-medium text-[var(--brand)] hover:underline" to="/businesses/new">Add a store</Link> to compare and move stock.</p>}
          </Card>
        </>
      )}
      {modal === 'copy' && <CopyModal stores={others} onClose={() => setModal(null)} onDone={(d) => finish(`Copied to ${d.target}: ${d.created} new, ${d.updated} updated, ${d.unchanged} already the same.${d.skipped ? ` Skipped ${d.skipped} whose code is a different item there (${d.clashes.slice(0, 3).map((c) => `${c.name}: ${c.code} is ${c.there}`).join('; ')}${d.skipped > 3 ? '; …' : ''}). Fix those codes, then copy again.` : ''}`)} />}
      {modal === 'transfer' && <TransferModal stores={others} onClose={() => setModal(null)} onDone={(d) => finish(`Sent ${d.lines.length} item${d.lines.length === 1 ? '' : 's'} to ${d.target} (ref ${d.ref}).`)} />}
    </div>
  );
}
