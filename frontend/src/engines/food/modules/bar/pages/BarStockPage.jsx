import { useMemo, useState } from 'react';
import { useFieldArray, useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { useAuth } from '../../../../../shared/auth/AuthContext.jsx';
import { Badge, Button, Card, ErrorText, Input, Modal, PageHeader, Spinner, Stat, Table } from '../../../../../shared/ui/index.jsx';
import { Field, SelectField } from '../../../../../shared/components/Field.jsx';
import { DateRangeBar, daysAgoIso, todayIso } from '../../../../../shared/components/DateRangeBar.jsx';
import { useCategoriesQuery } from '../../../../../shared/hooks/useProductsQuery.js';
import { dateTime, money, toCentsInput } from '../../../../../shared/utils/format.js';
import { barApi } from '../api/bar.api.js';
import { useBarCounts, useBarMutation, useBarStock, useBarStockReport, useKegs } from '../hooks/useBar.js';
import { countedMl, formatMl } from '../utils/bar.rules.js';
import { containerSchema, toContainerBody } from '../validation/bar.schema.js';

const TABS = [['stock', 'Bottles & kegs'], ['count', 'Bar count'], ['kegs', 'Kegs'], ['report', 'Report']];
const signedMl = (m) => `${m > 0 ? '+' : ''}${formatMl(m)}`;

/**
 * Bar stock by measure (Pub & bar). Bottles and kegs are stocked in litres and shown as full containers + the open
 * one; every pour sold comes off through its recipe. Receive deliveries in bottles / kegs, tap and change kegs
 * (what was not poured is written off as keg loss), count the shelf (full + tenths of the open bottle) to find
 * the variance, and set up pours (single, double, pint …) with their price and pour cost.
 */
export function BarStockPage() {
  const { ent, can } = useAuth();
  const [tab, setTab] = useState('stock');
  const [dialog, setDialog] = useState(null); // new | receive | pours:<container>
  const stock = useBarStock();
  const rows = stock.data?.containers || [];
  const m = (c) => money(c || 0, ent.currency);
  return (
    <div>
      <PageHeader title="Bar stock" subtitle="Bottles and kegs by the millilitre: what is on the shelf and on tap, what was poured, and what went missing."
        actions={(
          <div className="flex gap-2">
            {can('inventory.stock.adjust') && <Button variant="secondary" disabled={!rows.length} onClick={() => setDialog('receive')}>Receive delivery</Button>}
            {can('catalog.product.manage') && <Button onClick={() => setDialog('new')}>New bottle or keg</Button>}
          </div>
        )} />
      <div className="mb-3 flex gap-1 rounded-xl bg-slate-100 p-1 dark:bg-white/5" role="tablist" aria-label="Bar stock">
        {TABS.map(([k, label]) => <button key={k} type="button" role="tab" aria-selected={tab === k} onClick={() => setTab(k)} className={`flex-1 rounded-lg px-3 py-1.5 text-sm font-medium ${tab === k ? 'bg-white shadow-sm dark:bg-[#151918]' : 'text-slate-600 dark:text-slate-300'}`}>{label}</button>)}
      </div>
      {stock.isLoading && <Spinner />}
      <ErrorText error={stock.error} />
      {tab === 'stock' && stock.data && (
        <div className="grid gap-4">
          <div className="grid gap-3 sm:grid-cols-3">
            <Stat label="Stock value (at cost)" value={m(stock.data.totals.valueCents)} />
            <Stat label="Kegs on tap" value={stock.data.totals.kegsOnTap} />
            <Stat label="Below par" value={stock.data.totals.low} />
          </div>
          {!rows.length && <Card><p className="text-sm text-slate-600 dark:text-slate-300">No bottles or kegs yet. Add one with <strong>New bottle or keg</strong>: its size and cost, and the drinks poured from it.</p></Card>}
          {rows.map((r) => <ContainerCard key={r.productId} row={r} currency={ent.currency} canPours={can('catalog.product.manage')} canKeg={can('food.keg.manage')} onPours={() => setDialog({ pours: r })} />)}
        </div>
      )}
      {tab === 'count' && stock.data && <CountSheet rows={rows} currency={ent.currency} canPost={can('inventory.count.manage')} />}
      {tab === 'kegs' && <KegHistory />}
      {tab === 'report' && <StockReport currency={ent.currency} />}
      {dialog === 'new' && <ContainerModal onClose={() => setDialog(null)} currency={ent.currency} />}
      {dialog === 'receive' && <ReceiveModal rows={rows} onClose={() => setDialog(null)} />}
      {dialog?.pours && <PoursModal row={dialog.pours} onClose={() => setDialog(null)} currency={ent.currency} />}
    </div>
  );
}

function ContainerCard({ row: r, currency, canPours, canKeg, onPours }) {
  const m = (c) => money(c || 0, currency);
  const tap = useBarMutation(() => barApi.tapKeg({ productId: r.productId }));
  const empty = useBarMutation(() => barApi.emptyKeg({ id: r.onTap.id }));
  const left = r.onTap ? Math.max(0, Math.min(100, (r.onTap.leftMl / r.onTap.sizeMl) * 100)) : 0;
  return (
    <Card>
      <div className="flex flex-wrap items-start gap-4" aria-label={`Stock ${r.name}`}>
        <div className="min-w-[200px] flex-1">
          <div className="flex items-center gap-2"><h3 className="text-base font-semibold">{r.name}</h3>{r.low && <Badge tone="red">Below par</Badge>}</div>
          <div className="text-xs text-slate-500 dark:text-slate-400">{r.container} · {formatMl(r.sizeMl)} · {m(r.costPerContainerCents)} each</div>
          <div className="mt-2 text-2xl font-semibold tabular-nums" aria-label="On hand">{r.stockLabel}</div>
          <div className="text-xs text-slate-500 dark:text-slate-400">{formatMl(r.stockMl)} · worth {m(r.valueCents)}{r.parMl ? ` · par ${formatMl(r.parMl)}` : ''} · poured today {formatMl(r.pouredTodayMl)}</div>
        </div>
        {r.container === 'keg' && (
          <div className="w-60">
            <div className="text-xs font-semibold uppercase tracking-wide text-slate-500">On tap</div>
            {r.onTap ? (
              <>
                <div className="mt-1 h-3 overflow-hidden rounded bg-slate-200 dark:bg-white/10" title={`${formatMl(r.onTap.leftMl)} left`}><div className="h-full bg-amber-500" style={{ width: `${left}%` }} /></div>
                <div className="mt-1 text-xs text-slate-600 dark:text-slate-300">{formatMl(r.onTap.pouredMl)} poured · about {formatMl(r.onTap.leftMl)} left · since {dateTime(r.onTap.tappedAt)}</div>
              </>
            ) : <div className="mt-1 text-xs text-slate-500">No keg tapped.</div>}
            {canKeg && (
              <div className="mt-2 flex gap-1.5">
                <Button size="sm" loading={tap.isPending} onClick={() => tap.mutate()}>{r.onTap ? 'Change keg' : 'Tap a keg'}</Button>
                {r.onTap && <Button size="sm" variant="secondary" loading={empty.isPending} onClick={() => empty.mutate()}>Ran out</Button>}
              </div>
            )}
            {tap.data?.closed && <p className="mt-1 text-xs text-slate-600 dark:text-slate-300">Last keg: {formatMl(tap.data.closed.pouredMl)} poured ({tap.data.closed.yieldPercent}%), {formatMl(tap.data.closed.lossMl)} keg loss.</p>}
            <ErrorText error={tap.error || empty.error} />
          </div>
        )}
      </div>
      <div className="mt-3">
        <Table rowKey="name" rows={r.pours.map((p) => ({ ...p, id: `${p.productId}-${p.variantId}` }))} columns={[
          { key: 'name', label: 'Poured as' }, { key: 'pourMl', label: 'Pour', align: 'right', render: (p) => formatMl(p.pourMl) },
          { key: 'poursPerContainer', label: `Per ${r.container}`, align: 'right' }, { key: 'priceCents', label: 'Price', align: 'right', render: (p) => m(p.priceCents) },
          { key: 'costCents', label: 'Cost', align: 'right', render: (p) => m(p.costCents) },
          { key: 'pourCostPercent', label: 'Pour cost', align: 'right', render: (p) => (p.pourCostPercent === null ? '—' : <span className={p.pourCostPercent > 30 ? 'font-semibold text-red-600' : ''}>{p.pourCostPercent}%</span>) },
        ]} empty="Not sold as a drink yet." />
        {canPours && <Button className="mt-2" size="sm" variant="secondary" onClick={onPours}>Add a drink poured from this</Button>}
      </div>
    </Card>
  );
}

/** Shelf count: full containers + the open one (tenths, or ml for kegs) → variance against what sales left. */
function CountSheet({ rows, currency, canPost }) {
  const [lines, setLines] = useState({});
  const [note, setNote] = useState('');
  const counts = useBarCounts();
  const post = useBarMutation((body) => barApi.postCount(body), { onSuccess: () => setLines({}) });
  const set = (id, patch) => setLines((l) => ({ ...l, [id]: { ...(l[id] || {}), ...patch } }));
  const entered = rows.filter((r) => lines[r.productId] && (lines[r.productId].full !== '' && lines[r.productId].full !== undefined));
  const preview = useMemo(() => Object.fromEntries(entered.map((r) => {
    const l = lines[r.productId];
    const c = countedMl({ full: Number(l.full || 0), ...(r.container === 'keg' ? { partialMl: Number(l.partial || 0) * 1000 } : { partialTenths: Number(l.partial || 0) }) }, r.sizeMl);
    return [r.productId, { counted: c, variance: c - r.stockMl }];
  })), [entered, lines]);
  const submit = () => post.mutate({ note: note || undefined, lines: entered.map((r) => {
    const l = lines[r.productId];
    return { productId: r.productId, full: Number(l.full || 0), ...(r.container === 'keg' ? { partialMl: Math.round(Number(l.partial || 0) * 1000) } : { partialTenths: Number(l.partial || 0) }) };
  }) });
  return (
    <div className="grid gap-4">
      <Card title="Count the shelf" actions={canPost && <Button disabled={!entered.length} loading={post.isPending} onClick={submit}>Post count ({entered.length})</Button>}>
        <p className="mb-3 text-sm text-slate-600 dark:text-slate-300">For each bottle: full ones, then the open one in tenths (0–10). For kegs: full kegs, then litres left in the open one. Items you leave blank are not changed.</p>
        <Table rowKey="productId" rows={rows} columns={[
          { key: 'name', label: 'Item' }, { key: 'stockLabel', label: 'Should be' },
          { key: 'full', label: 'Full', render: (r) => <input aria-label={`Full ${r.name}`} inputMode="numeric" className="h-8 w-16 rounded-lg border px-2 text-sm dark:border-white/10 dark:bg-white/5" value={lines[r.productId]?.full ?? ''} onChange={(e) => set(r.productId, { full: e.target.value.replace(/\D/g, '') })} /> },
          { key: 'partial', label: 'Open one', render: (r) => <input aria-label={`Open ${r.name}`} inputMode="decimal" placeholder={r.container === 'keg' ? 'litres' : 'tenths'} className="h-8 w-20 rounded-lg border px-2 text-sm dark:border-white/10 dark:bg-white/5" value={lines[r.productId]?.partial ?? ''} onChange={(e) => set(r.productId, { partial: e.target.value })} /> },
          { key: 'variance', label: 'Variance', align: 'right', render: (r) => (preview[r.productId] ? <span className={preview[r.productId].variance < 0 ? 'font-semibold text-red-600' : 'text-emerald-700'}>{signedMl(preview[r.productId].variance)}</span> : '') },
        ]} empty="No bottles or kegs." />
        <div className="mt-3 max-w-sm"><Input label="Note" value={note} maxLength={200} onChange={(e) => setNote(e.target.value)} placeholder="e.g. Sunday close" /></div>
        <ErrorText error={post.error} />
        {post.data && <p className="mt-2 text-sm text-emerald-700 dark:text-emerald-300" role="status">Count {post.data.number} posted · variance {signedMl(post.data.varianceMl)} ({money(post.data.varianceCents, currency)} at cost)</p>}
      </Card>
      <Card title="Past counts">
        <Table rows={counts.data || []} columns={[
          { key: 'number', label: 'Count' }, { key: 'createdAt', label: 'When', render: (c) => dateTime(c.createdAt) }, { key: 'note', label: 'Note' },
          { key: 'lines', label: 'Items', align: 'right', render: (c) => c.lines.length },
          { key: 'varianceMl', label: 'Variance', align: 'right', render: (c) => signedMl(c.varianceMl) }, { key: 'varianceCents', label: 'At cost', align: 'right', render: (c) => money(c.varianceCents, currency) },
        ]} empty="No counts yet." />
      </Card>
    </div>
  );
}

function KegHistory() {
  const kegs = useKegs();
  return (
    <Card title="Kegs">
      {kegs.isLoading ? <Spinner /> : <Table rows={kegs.data || []} columns={[
        { key: 'productName', label: 'Keg' }, { key: 'status', label: 'Status', render: (k) => (k.status === 'TAPPED' ? <Badge tone="amber">On tap</Badge> : <Badge>Empty</Badge>) },
        { key: 'tappedAt', label: 'Tapped', render: (k) => dateTime(k.tappedAt) }, { key: 'emptiedAt', label: 'Emptied', render: (k) => dateTime(k.emptiedAt) },
        { key: 'pouredMl', label: 'Poured', align: 'right', render: (k) => formatMl(k.pouredMl || 0) },
        { key: 'lossMl', label: 'Keg loss', align: 'right', render: (k) => (k.lossMl === null ? (k.leftMl !== undefined ? `${formatMl(k.leftMl)} left` : '') : formatMl(k.lossMl)) },
        { key: 'yieldPercent', label: 'Yield', align: 'right', render: (k) => (k.yieldPercent === null ? '' : `${k.yieldPercent}%`) },
      ]} empty="No kegs tapped yet." />}
      <ErrorText error={kegs.error} />
    </Card>
  );
}

function StockReport({ currency }) {
  const [range, setRange] = useState({ from: daysAgoIso(6), to: todayIso() });
  const q = useBarStockReport(range);
  const m = (c) => money(c || 0, currency);
  return (
    <Card>
      <div className="mb-3"><DateRangeBar value={range} onChange={setRange} /></div>
      {q.isLoading && <Spinner />}
      {q.data && (
        <div className="grid gap-4">
          <div className="grid gap-3 sm:grid-cols-3">
            <Stat label="Poured (at cost)" value={m(q.data.totals.pouredCostCents)} />
            <Stat label="Waste & keg loss" value={m(q.data.totals.wasteCostCents)} />
            <Stat label="Count variance" value={m(q.data.totals.varianceCents)} sub="below zero = missing" />
          </div>
          <Table rowKey="productId" rows={q.data.rows} columns={[
            { key: 'name', label: 'Item' }, { key: 'pouredMl', label: 'Poured', align: 'right', render: (r) => formatMl(r.pouredMl) },
            { key: 'receivedMl', label: 'Received', align: 'right', render: (r) => formatMl(r.receivedMl) }, { key: 'wasteMl', label: 'Waste / loss', align: 'right', render: (r) => formatMl(r.wasteMl) },
            { key: 'varianceMl', label: 'Variance', align: 'right', render: (r) => signedMl(r.varianceMl) }, { key: 'varianceCents', label: 'At cost', align: 'right', render: (r) => m(r.varianceCents) },
          ]} empty="No bar stock movement in this period." />
          <Table rows={q.data.kegs} columns={[{ key: 'productName', label: 'Keg emptied' }, { key: 'emptiedAt', label: 'When', render: (k) => dateTime(k.emptiedAt) }, { key: 'pouredMl', label: 'Poured', align: 'right', render: (k) => formatMl(k.pouredMl) }, { key: 'lossMl', label: 'Loss', align: 'right', render: (k) => formatMl(k.lossMl) }, { key: 'yieldPercent', label: 'Yield', align: 'right', render: (k) => `${k.yieldPercent}%` }]} empty="No kegs emptied in this period." />
        </div>
      )}
      <ErrorText error={q.error} />
    </Card>
  );
}

function ReceiveModal({ rows, onClose }) {
  const [qty, setQty] = useState({});
  const [cost, setCost] = useState({});
  const save = useBarMutation((body) => barApi.receive(body), { onSuccess: onClose });
  const lines = rows.filter((r) => Number(qty[r.productId]) > 0).map((r) => ({ productId: r.productId, containers: Number(qty[r.productId]), ...(cost[r.productId] ? { costPerContainerCents: toCentsInput(cost[r.productId]) } : {}) }));
  return (
    <Modal open wide title="Receive a delivery" onClose={onClose} footer={<><Button variant="secondary" onClick={onClose}>Cancel</Button><Button disabled={!lines.length} loading={save.isPending} onClick={() => save.mutate({ lines })}>Add to stock</Button></>}>
      <Table rowKey="productId" rows={rows} columns={[
        { key: 'name', label: 'Item' }, { key: 'size', label: 'Size', render: (r) => `${r.container} ${formatMl(r.sizeMl)}` },
        { key: 'qty', label: 'Full containers', render: (r) => <input aria-label={`Received ${r.name}`} inputMode="numeric" className="h-8 w-20 rounded-lg border px-2 text-sm dark:border-white/10 dark:bg-white/5" value={qty[r.productId] ?? ''} onChange={(e) => setQty({ ...qty, [r.productId]: e.target.value.replace(/[^\d.]/g, '') })} /> },
        { key: 'cost', label: 'Cost each (optional)', render: (r) => <input aria-label={`Cost ${r.name}`} inputMode="decimal" placeholder={(r.costPerContainerCents / 100).toFixed(2)} className="h-8 w-24 rounded-lg border px-2 text-sm dark:border-white/10 dark:bg-white/5" value={cost[r.productId] ?? ''} onChange={(e) => setCost({ ...cost, [r.productId]: e.target.value })} /> },
      ]} />
      <ErrorText error={save.error} />
    </Modal>
  );
}

const POUR_PRESETS = { bottle: [{ name: 'Single', ml: 25, price: 0 }, { name: 'Double', ml: 50, price: 0 }], keg: [{ name: 'Half pint', ml: 284, price: 0 }, { name: 'Pint', ml: 568, price: 0 }], can: [{ name: 'Can', ml: 330, price: 0 }], box: [{ name: 'Glass', ml: 175, price: 0 }] };

function PourRows({ form, currency }) {
  const pours = useFieldArray({ control: form.control, name: 'pours' });
  return (
    <fieldset className="grid gap-2">
      <legend className="mb-1 text-sm text-slate-600 dark:text-slate-300">Pours (each becomes a size with its own price and recipe)</legend>
      {pours.fields.map((f, i) => (
        <div key={f.id} className="grid grid-cols-[1fr_90px_110px_auto] items-end gap-2">
          <Field form={form} name={`pours.${i}.name`} label="Name" />
          <Field form={form} name={`pours.${i}.ml`} label="ml" type="number" min="5" />
          <Field form={form} name={`pours.${i}.price`} label={`Price (${currency})`} type="number" step="0.01" min="0" />
          <Button variant="ghost" aria-label={`Remove pour ${i + 1}`} onClick={() => pours.remove(i)}>✕</Button>
        </div>
      ))}
      <Button variant="secondary" size="sm" className="justify-self-start" onClick={() => pours.append({ name: '', ml: 25, price: 0 })}>Add a pour</Button>
      {form.formState.errors.pours?.message && <p className="text-xs text-red-600">{form.formState.errors.pours.message}</p>}
    </fieldset>
  );
}

function ContainerModal({ onClose, currency }) {
  const categories = useCategoriesQuery();
  const form = useForm({ resolver: zodResolver(containerSchema), defaultValues: { name: '', container: 'bottle', sizeMl: 700, cost: 0, openingContainers: 0, parContainers: 1, drinkName: '', categoryId: '', ageRestricted: 21, pours: POUR_PRESETS.bottle } });
  const save = useBarMutation((v) => barApi.createContainer(toContainerBody(v)), { onSuccess: onClose });
  const kind = form.watch('container');
  const onKind = (e) => { const k = e.target.value; form.setValue('container', k); form.setValue('sizeMl', { bottle: 700, keg: 50000, can: 330, box: 3000 }[k]); form.setValue('pours', POUR_PRESETS[k]); };
  return (
    <Modal open wide title="New bottle or keg" onClose={onClose} footer={<><Button variant="secondary" onClick={onClose}>Cancel</Button><Button loading={save.isPending} onClick={form.handleSubmit((v) => save.mutate(v))}>Save</Button></>}>
      <form className="grid gap-3" onSubmit={(e) => e.preventDefault()}>
        <div className="grid gap-3 sm:grid-cols-[1fr_140px_140px]">
          <Field form={form} name="name" label="Stock item" placeholder={kind === 'keg' ? 'House Lager keg' : 'House Gin bottle'} />
          <SelectField form={form} name="container" label="Container" options={[{ value: 'bottle', label: 'Bottle' }, { value: 'keg', label: 'Keg' }, { value: 'can', label: 'Can' }, { value: 'box', label: 'Bag-in-box' }]} onChange={onKind} />
          <Field form={form} name="sizeMl" label="Size (ml)" type="number" min="10" />
        </div>
        <div className="grid gap-3 sm:grid-cols-3">
          <Field form={form} name="cost" label={`Cost per ${kind} (${currency})`} type="number" step="0.01" min="0" />
          <Field form={form} name="openingContainers" label={`Full ${kind}s in stock`} type="number" step="0.1" min="0" />
          <Field form={form} name="parContainers" label="Par (alert below)" type="number" step="0.1" min="0" />
        </div>
        <div className="grid gap-3 sm:grid-cols-[1fr_200px_120px]">
          <Field form={form} name="drinkName" label="Drink name on the menu" placeholder="Leave blank for the stock name" />
          <SelectField form={form} name="categoryId" label="Menu category" options={[{ value: '', label: 'None' }, ...(categories.data || []).map((c) => ({ value: c.id, label: c.name }))]} />
          <Field form={form} name="ageRestricted" label="Min. age" type="number" min="0" />
        </div>
        <PourRows form={form} currency={currency} />
        <ErrorText error={save.error} />
      </form>
    </Modal>
  );
}

function PoursModal({ row, onClose, currency }) {
  const categories = useCategoriesQuery();
  const form = useForm({ resolver: zodResolver(containerSchema), defaultValues: { name: row.name, container: row.container, sizeMl: row.sizeMl, cost: 0, drinkName: '', categoryId: '', ageRestricted: 21, pours: POUR_PRESETS[row.container] || POUR_PRESETS.bottle } });
  const save = useBarMutation((v) => barApi.createPours({ containerProductId: row.productId, name: v.drinkName || row.name.replace(/\s+(bottle|keg|can)$/i, ''), categoryId: v.categoryId || null, ageRestricted: v.ageRestricted || null, pours: v.pours.map((p) => ({ name: p.name, ml: p.ml, priceCents: Math.round(p.price * 100) })) }), { onSuccess: onClose });
  return (
    <Modal open wide title={`Drink poured from ${row.name}`} onClose={onClose} footer={<><Button variant="secondary" onClick={onClose}>Cancel</Button><Button loading={save.isPending} onClick={form.handleSubmit((v) => save.mutate(v))}>Create drink</Button></>}>
      <form className="grid gap-3" onSubmit={(e) => e.preventDefault()}>
        <div className="grid gap-3 sm:grid-cols-[1fr_200px_120px]">
          <Field form={form} name="drinkName" label="Drink name" placeholder={row.name.replace(/\s+(bottle|keg|can)$/i, '')} />
          <SelectField form={form} name="categoryId" label="Menu category" options={[{ value: '', label: 'None' }, ...(categories.data || []).map((c) => ({ value: c.id, label: c.name }))]} />
          <Field form={form} name="ageRestricted" label="Min. age" type="number" min="0" />
        </div>
        <PourRows form={form} currency={currency} />
        <ErrorText error={save.error} />
      </form>
    </Modal>
  );
}
