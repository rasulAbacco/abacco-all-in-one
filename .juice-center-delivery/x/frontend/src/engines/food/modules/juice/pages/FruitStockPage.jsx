import { useState } from 'react';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { useAuth } from '../../../../../shared/auth/AuthContext.jsx';
import { Badge, Button, Card, ErrorText, Input, Modal, PageHeader, Spinner, Stat, Table } from '../../../../../shared/ui/index.jsx';
import { Field, SelectField } from '../../../../../shared/components/Field.jsx';
import { money, toCentsInput } from '../../../../../shared/utils/format.js';
import { useProductsQuery } from '../../../../../shared/hooks/useProductsQuery.js';
import { juiceApi } from '../api/juice.api.js';
import { useJuiceMutation, useProduce } from '../hooks/useJuice.js';
import { FreshnessBadge } from '../components/FreshnessBadge.jsx';
import { WasteModal } from '../components/WasteModal.jsx';
import { formatQty } from '../utils/juice.rules.js';
import { produceSchema, toProduceBody } from '../validation/juice.schema.js';

const TABS = [['fruit', 'Fruit & veg'], ['first', 'Use first'], ['bottles', 'Cold-pressed bottles']];
const cellInput = 'h-8 rounded-lg border px-2 text-sm dark:border-white/10 dark:bg-white/5';

/**
 * Fruit stock (Juice center). Fresh produce is stocked by weight; every delivery is a batch with a use-by date
 * and juices take fruit off through their recipe per size, first-expiring batch first. Receive deliveries, log
 * waste with a reason, see what to use first, and write off everything past its use-by in one go at close.
 */
export function FruitStockPage() {
  const { ent, can } = useAuth();
  const [tab, setTab] = useState('fruit');
  const [dialog, setDialog] = useState(null); // new | receive | { waste } | { shelf }
  const q = useProduce();
  const d = q.data;
  const m = (c) => money(c || 0, ent.currency);
  const items = (d?.produce || []).map((p) => ({ id: p.id, name: p.name, unit: p.unit, batches: p.batches }));
  const bottleItems = [...new Map((d?.bottles || []).map((b) => [b.productId, { id: b.productId, name: b.productName, unit: 'each', batches: (d.bottles || []).filter((x) => x.productId === b.productId) }])).values()];
  return (
    <div>
      <PageHeader title="Fruit stock" subtitle="Fresh produce by weight, with use-by dates. Juices take fruit off through their recipe for the size sold."
        actions={(
          <div className="flex flex-wrap gap-2">
            {can('food.waste.log') && <Button variant="secondary" disabled={!items.length} onClick={() => setDialog({ waste: {} })}>Log waste</Button>}
            {(can('food.produce.manage') || can('inventory.stock.adjust')) && <Button variant="secondary" disabled={!items.length} onClick={() => setDialog('receive')}>Receive delivery</Button>}
            {can('catalog.product.manage') && <Button onClick={() => setDialog('new')}>New produce item</Button>}
          </div>
        )} />
      {q.isLoading && <Spinner />}
      <ErrorText error={q.error} />
      {d && (
        <>
          <div className="mb-4 grid gap-3 sm:grid-cols-4">
            <Stat label="Produce value (at cost)" value={m(d.summary.valueCents)} />
            <Stat label="Below par" value={d.summary.low} />
            <Stat label="Use today or soon" value={m(d.summary.atRiskValueCents)} sub={`${d.useFirst.length} deliveries`} />
            <Stat label="Past use-by" value={d.summary.expired} sub={d.summary.expired ? `${m(d.summary.expiredValueCents)} to write off` : 'none'} />
          </div>
          <div className="mb-3 flex gap-1 rounded-xl bg-slate-100 p-1 dark:bg-white/5" role="tablist" aria-label="Fruit stock">
            {TABS.map(([k, label]) => <button key={k} type="button" role="tab" aria-selected={tab === k} onClick={() => setTab(k)} className={`flex-1 rounded-lg px-3 py-1.5 text-sm font-medium ${tab === k ? 'bg-white shadow-sm dark:bg-[#151918]' : 'text-slate-600 dark:text-slate-300'}`}>{label}{k === 'first' && d.useFirst.length ? ` (${d.useFirst.length})` : ''}</button>)}
          </div>
          {tab === 'fruit' && (
            <Card>
              <Table rows={d.produce} columns={[
                { key: 'name', label: 'Item', render: (r) => <div><div className="font-medium">{r.name}</div><div className="text-xs text-slate-500 dark:text-slate-400">{r.usedIn.length ? `In ${r.usedIn.map((u) => u.name).join(', ')}` : 'Not in a recipe yet'}</div></div> },
                { key: 'onHand', label: 'On hand', align: 'right', render: (r) => <span aria-label={`On hand ${r.name}`} className={r.status !== 'OK' ? 'font-semibold text-red-600' : ''}>{formatQty(r.onHand, r.unit)}</span> },
                { key: 'parQty', label: 'Par', align: 'right', render: (r) => (r.parQty ? formatQty(r.parQty, r.unit) : '—') },
                { key: 'costPerUnitCents', label: 'Cost', align: 'right', render: (r) => `${m(r.costPerUnitCents)}/${r.unit === 'kg' ? 'kg' : 'each'}` },
                { key: 'valueCents', label: 'Value', align: 'right', render: (r) => m(r.valueCents) },
                { key: 'usedToday', label: 'Used today', align: 'right', render: (r) => formatQty(r.usedToday, r.unit) },
                { key: 'wastedToday', label: 'Wasted today', align: 'right', render: (r) => (r.wastedToday ? <span className="text-red-600">{formatQty(r.wastedToday, r.unit)}</span> : '—') },
                { key: 'nextUseBy', label: 'Next use-by', render: (r) => { const b = r.batches.find((x) => x.useBy); return b ? <FreshnessBadge status={b.status} daysLeft={b.daysLeft} /> : '—'; } },
                { key: 'shelfLifeDays', label: 'Keeps', align: 'right', render: (r) => (can('catalog.product.manage') ? <button type="button" className="text-[var(--brand)] underline-offset-2 hover:underline" onClick={() => setDialog({ shelf: r })}>{r.shelfLifeDays} days</button> : `${r.shelfLifeDays} days`) },
              ]} empty="No produce yet. Add fruit and vegetables with New produce item: unit, cost and how many days they keep." />
            </Card>
          )}
          {tab === 'first' && <UseFirst data={d} currency={ent.currency} canWaste={can('food.waste.log')} canWriteOff={can('food.produce.manage') || can('inventory.stock.adjust')} onWaste={(b) => setDialog({ waste: { productId: b.productId, batchId: b.id, quantity: b.remainingQty, kind: b.status === 'EXPIRED' ? 'EXPIRED' : 'SPOILED' } })} />}
          {tab === 'bottles' && (
            <Card title="Cold-pressed runs" actions={(
              <>
                {can('food.waste.log') && bottleItems.length > 0 && <Button size="sm" variant="secondary" onClick={() => setDialog({ waste: {}, bottles: true })}>Log bottle waste</Button>}
                {can('food.production.manage') && <Button size="sm" onClick={() => setDialog('run')}>Make a run</Button>}
              </>
            )}>
              <p className="mb-3 text-sm text-slate-600 dark:text-slate-300">Bottles made in a production run used their fruit when they were made; selling a bottle only takes the bottle off stock.</p>
              <Table rows={d.bottles} columns={[
                { key: 'productName', label: 'Bottle' }, { key: 'lotNumber', label: 'Run' },
                { key: 'remainingQty', label: 'Left', align: 'right' },
                { key: 'useBy', label: 'Use by', render: (b) => <span className="flex items-center gap-2">{b.useBy || '—'} <FreshnessBadge status={b.status} daysLeft={b.daysLeft} /></span> },
                { key: 'valueCents', label: 'Value', align: 'right', render: (b) => m(b.valueCents) },
              ]} empty="No cold-pressed bottles in stock. Make a run under Production." />
            </Card>
          )}
        </>
      )}
      {dialog === 'new' && <ProduceModal currency={ent.currency} onClose={() => setDialog(null)} />}
      {dialog === 'receive' && <ReceiveModal rows={d?.produce || []} currency={ent.currency} onClose={() => setDialog(null)} />}
      {dialog?.waste && <WasteModal items={dialog.bottles ? bottleItems : [...items, ...bottleItems]} preset={dialog.waste} currency={ent.currency} onClose={() => setDialog(null)} />}
      {dialog?.shelf && <ShelfModal row={dialog.shelf} onClose={() => setDialog(null)} />}
      {dialog === 'run' && <RunModal currency={ent.currency} onClose={() => setDialog(null)} />}
    </div>
  );
}

function UseFirst({ data, currency, canWaste, canWriteOff, onWaste }) {
  const writeOff = useJuiceMutation(() => juiceApi.writeOffExpired({}));
  const expired = data.useFirst.filter((b) => b.status === 'EXPIRED').length + data.bottles.filter((b) => b.status === 'EXPIRED').length;
  const rows = [...data.useFirst, ...data.bottles.filter((b) => ['EXPIRED', 'TODAY', 'SOON'].includes(b.status))];
  const unit = new Map(data.produce.map((p) => [p.id, p.unit]));
  return (
    <Card title="Use first" actions={canWriteOff && <Button disabled={!expired} loading={writeOff.isPending} onClick={() => writeOff.mutate()}>Write off past use-by ({expired})</Button>}>
      <p className="mb-3 text-sm text-slate-600 dark:text-slate-300">Deliveries past their use-by date, due today, or due in the next two days. Push these juices first, then write off what is past use-by at close: it is logged as waste "Past use-by" at cost.</p>
      <Table rows={rows} columns={[
        { key: 'productName', label: 'Item' },
        { key: 'remainingQty', label: 'Left', align: 'right', render: (b) => formatQty(b.remainingQty, unit.get(b.productId) || 'each') },
        { key: 'useBy', label: 'Use by', render: (b) => <span className="flex items-center gap-2">{b.useBy} <FreshnessBadge status={b.status} daysLeft={b.daysLeft} /></span> },
        { key: 'valueCents', label: 'Value', align: 'right', render: (b) => money(b.valueCents, currency) },
        { key: 'act', label: '', align: 'right', render: (b) => (canWaste ? <Button size="sm" variant="secondary" onClick={() => onWaste(b)}>Log waste</Button> : null) },
      ]} empty="Nothing close to its use-by date." />
      <ErrorText error={writeOff.error} />
      {writeOff.data && <p className="mt-2 text-sm text-emerald-700 dark:text-emerald-300" role="status">{writeOff.data.writtenOff.length ? `Wrote off ${writeOff.data.writtenOff.length} deliveries · ${money(writeOff.data.totalCostCents, currency)} at cost` : 'Nothing past its use-by date.'}</p>}
    </Card>
  );
}

function ProduceModal({ currency, onClose }) {
  const form = useForm({ resolver: zodResolver(produceSchema), defaultValues: { name: '', unit: 'kg', cost: '', shelfLifeDays: 5, parQty: '', openingQty: '' } });
  const save = useJuiceMutation((v) => juiceApi.createProduce(toProduceBody(v)), { onSuccess: onClose });
  const unit = form.watch('unit');
  return (
    <Modal open title="New produce item" onClose={onClose} footer={<><Button variant="secondary" onClick={onClose}>Cancel</Button><Button loading={save.isPending} onClick={form.handleSubmit((v) => save.mutate(v))}>Save</Button></>}>
      <form className="grid gap-3" onSubmit={(e) => e.preventDefault()}>
        <div className="grid gap-3 sm:grid-cols-[1fr_140px]">
          <Field form={form} name="name" label="Name" placeholder="Oranges" />
          <SelectField form={form} name="unit" label="Stocked in" options={[{ value: 'kg', label: 'Kilograms' }, { value: 'each', label: 'Each (pieces)' }]} />
        </div>
        <div className="grid gap-3 sm:grid-cols-2">
          <Field form={form} name="cost" label={`Cost per ${unit === 'kg' ? 'kg' : 'piece'} (${currency})`} type="number" step="0.01" min="0" />
          <Field form={form} name="shelfLifeDays" label="Keeps for (days)" type="number" min="1" max="60" />
          <Field form={form} name="parQty" label={`Par level (${unit})`} type="number" step="0.001" min="0" />
          <Field form={form} name="openingQty" label={`In stock now (${unit})`} type="number" step="0.001" min="0" />
        </div>
        <p className="text-xs text-slate-500 dark:text-slate-400">Each delivery gets a use-by date of the day it arrives plus this many days (you can type another date when receiving).</p>
        <ErrorText error={save.error} />
      </form>
    </Modal>
  );
}

function ReceiveModal({ rows, currency, onClose }) {
  const [lines, setLines] = useState({});
  const [supplierName, setSupplier] = useState('');
  const save = useJuiceMutation((body) => juiceApi.receive(body), { onSuccess: onClose });
  const set = (id, patch) => setLines((l) => ({ ...l, [id]: { ...(l[id] || {}), ...patch } }));
  const body = rows.filter((r) => Number(lines[r.id]?.qty) > 0).map((r) => ({ productId: r.id, quantity: Number(lines[r.id].qty), ...(lines[r.id].cost ? { unitCostCents: toCentsInput(lines[r.id].cost) } : {}), ...(lines[r.id].useBy ? { useBy: lines[r.id].useBy } : {}) }));
  return (
    <Modal open wide title="Receive a produce delivery" onClose={onClose} footer={<><Button variant="secondary" onClick={onClose}>Cancel</Button><Button disabled={!body.length} loading={save.isPending} onClick={() => save.mutate({ lines: body, ...(supplierName.trim() ? { supplierName: supplierName.trim() } : {}) })}>Add to stock ({body.length})</Button></>}>
      <div className="mb-3 max-w-sm"><Input label="Supplier (optional)" value={supplierName} maxLength={80} onChange={(e) => setSupplier(e.target.value)} placeholder="Green Farms" /></div>
      <Table rows={rows} columns={[
        { key: 'name', label: 'Item' },
        { key: 'qty', label: 'Quantity', render: (r) => <input aria-label={`Received ${r.name}`} inputMode="decimal" placeholder={r.unit} className={`${cellInput} w-24`} value={lines[r.id]?.qty ?? ''} onChange={(e) => set(r.id, { qty: e.target.value.replace(/[^\d.]/g, '') })} /> },
        { key: 'cost', label: `Cost per unit (${currency})`, render: (r) => <input aria-label={`Cost ${r.name}`} inputMode="decimal" placeholder={(r.costPerUnitCents / 100).toFixed(2)} className={`${cellInput} w-24`} value={lines[r.id]?.cost ?? ''} onChange={(e) => set(r.id, { cost: e.target.value })} /> },
        { key: 'useBy', label: 'Use by (optional)', render: (r) => <input aria-label={`Use by ${r.name}`} type="date" className={`${cellInput} w-40`} value={lines[r.id]?.useBy ?? ''} onChange={(e) => set(r.id, { useBy: e.target.value })} /> },
        { key: 'shelfLifeDays', label: 'Default', render: (r) => <Badge>{r.shelfLifeDays} days</Badge> },
      ]} />
      <ErrorText error={save.error} />
    </Modal>
  );
}

function ShelfModal({ row, onClose }) {
  const [days, setDays] = useState(String(row.shelfLifeDays));
  const [par, setPar] = useState(row.parQty ? String(row.parQty) : '');
  const save = useJuiceMutation(() => juiceApi.setProduce({ id: row.id, shelfLifeDays: Number(days), ...(par !== '' ? { parQty: Number(par) } : {}) }), { onSuccess: onClose });
  const valid = Number(days) >= 1 && Number(days) <= 60;
  return (
    <Modal open title={`${row.name}: shelf life and par`} onClose={onClose} footer={<><Button variant="secondary" onClick={onClose}>Cancel</Button><Button disabled={!valid} loading={save.isPending} onClick={() => save.mutate()}>Save</Button></>}>
      <div className="grid gap-3 sm:grid-cols-2">
        <Input label="Keeps for (days)" type="number" min="1" max="60" value={days} onChange={(e) => setDays(e.target.value)} hint="Applies to new deliveries." />
        <Input label={`Par level (${row.unit})`} type="number" min="0" step="0.001" value={par} onChange={(e) => setPar(e.target.value)} />
      </div>
      <ErrorText error={save.error} />
    </Modal>
  );
}

/** Cold-pressed run: bottles (stocked goods with a recipe) made now; the recipe's fruit comes off, bottles go in with a use-by. */
function RunModal({ currency, onClose }) {
  const products = useProductsQuery({ kind: 'GOODS' });
  const [productId, setProductId] = useState('');
  const [qty, setQty] = useState('');
  const [days, setDays] = useState('3');
  const save = useJuiceMutation(() => juiceApi.production({ productId, quantity: Number(qty), expiresAt: new Date(Date.now() + Number(days) * 86400000).toISOString().slice(0, 10) }));
  const valid = productId && Number(qty) > 0 && Number(days) >= 1;
  return (
    <Modal open title="Make a cold-pressed run" onClose={onClose} footer={<><Button variant="secondary" onClick={onClose}>{save.isSuccess ? 'Done' : 'Cancel'}</Button><Button disabled={!valid} loading={save.isPending} onClick={() => save.mutate()}>Make run</Button></>}>
      <div className="grid gap-3">
        <label className="block text-sm"><span className="mb-1 block font-medium text-slate-700 dark:text-slate-200">Bottle</span>
          <select aria-label="Bottle" className="h-10 w-full rounded-lg border border-slate-200 bg-white px-2 dark:border-white/10 dark:bg-white/5" value={productId} onChange={(e) => setProductId(e.target.value)}>
            <option value="">Pick a bottle…</option>
            {(products.data || []).map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}
          </select>
        </label>
        <div className="grid grid-cols-2 gap-3">
          <Input label="Bottles made" type="number" min="1" value={qty} onChange={(e) => setQty(e.target.value)} />
          <Input label="Keeps for (days)" type="number" min="1" max="30" value={days} onChange={(e) => setDays(e.target.value)} />
        </div>
        <p className="text-xs text-slate-500 dark:text-slate-400">The bottle's recipe (e.g. 800 g oranges per bottle) comes off fruit stock now. Set the recipe under Recipes & costing.</p>
        <ErrorText error={save.error} />
        {save.isSuccess && <p className="text-sm text-emerald-700 dark:text-emerald-300" role="status">Run {save.data.number} made · fruit cost {money(save.data.ingredientCostCents, currency)}</p>}
      </div>
    </Modal>
  );
}
