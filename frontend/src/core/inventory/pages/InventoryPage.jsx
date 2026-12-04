import { useMemo, useState } from 'react';
import { LuArrowDownToLine, LuPackagePlus, LuSearch } from 'react-icons/lu';
import { useAuth } from '../../../shared/auth/AuthContext.jsx';
import { Button, ErrorText, PageHeader, Spinner, Stat } from '../../../shared/ui/index.jsx';
import { date, money, qty } from '../../../shared/utils/format.js';
import { useAdjustStock, useBatches, useStockLevels } from '../hooks/useInventory.js';
import { AdjustStockModal } from '../components/AdjustStockModal.jsx';
import { useBarcodeScanner } from '../../../shared/hooks/useBarcodeScanner.js';
import { lookupCode } from '../../../shared/components/ScanInput.jsx';
import { GapAuditModal } from '../components/GapAuditModal.jsx';
import { PictureModal } from '../components/PictureModal.jsx';
import { Thumb } from '../../../shared/components/ImageField.jsx';
import { ReorderModal } from '../../purchasing/index.js';
import { useSuppliers } from '../../vendors/index.js';

const STATUS = { OK: ['In stock', 'bg-emerald-50 dark:bg-emerald-500/10 text-emerald-700 dark:text-emerald-300'], LOW: ['Low', 'bg-amber-50 dark:bg-amber-500/10 text-amber-800 dark:text-amber-300'], OUT: ['Out', 'bg-red-50 dark:bg-red-500/10 text-red-700 dark:text-red-300'] };

/** Stock on hand for every stock-tracked item, with add / count / remove / waste. */
export function InventoryPage() {
  const { ent, can } = useAuth();
  const levels = useStockLevels();
  const [q, setQ] = useState('');
  const [status, setStatus] = useState('');
  const [modal, setModal] = useState(null);
  const adjust = useAdjustStock({ onSuccess: () => setModal(null) });
  const canAdjust = can('inventory.stock.adjust');
  const canReorder = can('purchasing.po.manage') && ent?.modules?.includes('purchasing');
  const [audit, setAudit] = useState(null); // 'scan' | { reorder: productIds } 
  const [notice, setNotice] = useState(null);
  const [picture, setPicture] = useState(null);
  const canPicture = can('catalog.product.manage');
  const suppliers = useSuppliers();
  const rows = useMemo(() => levels.data?.rows || [], [levels.data]);
  const s = levels.data?.summary;
  const needle = q.trim().toLowerCase();
  // Scan anywhere on the page (keyboard-wedge scanner): opens that item's stock dialog to add, count or remove.
  const [scanMsg, setScanMsg] = useState(null);
  useBarcodeScanner(async (code) => {
    const hit = await lookupCode(code).catch(() => null);
    const row = hit && rows.find((r) => r.productId === hit.product.id);
    if (!row) { setScanMsg(hit ? `${hit.product.name} does not track stock.` : `No product for code ${code}`); return; }
    setScanMsg(null);
    if (canAdjust) setModal({ item: row, qty: hit.quantity }); else setQ(row.sku || row.name);
  }, { enabled: !modal && !audit });
  const batches = useBatches(status === 'EXP');
  const visible = rows.filter((r) => (!status || r.status === status) && (!needle || [r.name, r.sku, r.barcode, r.categoryName].some((v) => v && String(v).toLowerCase().includes(needle))));

  if (levels.isLoading) return <div className="grid h-64 place-items-center"><Spinner /></div>;
  return (
    <div>
      <PageHeader title="Inventory" subtitle="Stock on hand for items with Track stock switched on."
        actions={<>
          <Button variant="secondary" onClick={() => setAudit('scan')}>Shelf-gap audit</Button>
          {canAdjust && <Button onClick={() => setModal({})}><LuPackagePlus className="h-4 w-4" aria-hidden />Add stock</Button>}
        </>} />
      {notice && <p role="status" className="mb-3 rounded-xl bg-emerald-50 px-3 py-2 text-sm text-emerald-900 dark:bg-emerald-500/10 dark:text-emerald-200">{notice}</p>}
      <ErrorText error={levels.error} />
      {scanMsg && <p role="alert" className="mb-3 rounded-xl bg-amber-50 px-3 py-2 text-sm text-amber-900 dark:bg-amber-500/10 dark:text-amber-200">{scanMsg}</p>}
      {s && (
        <div className="mb-4 grid grid-cols-2 gap-3 lg:grid-cols-4">
          <Stat label="Stock items" value={s.products} />
          <Stat label="Low stock" value={s.low} />
          <Stat label="Out of stock" value={s.out} />
          <Stat label="Stock value" value={money(s.valueCents, ent?.currency)} />
        </div>
      )}
      <div className="mb-3 flex flex-wrap items-center gap-2 rounded-2xl border border-slate-200 dark:border-white/10 bg-white dark:bg-[#151918] p-2.5 shadow-sm">
        <label className="relative min-w-[220px] flex-1">
          <span className="sr-only">Search stock</span>
          <LuSearch aria-hidden className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
          <input type="search" value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search, or scan a barcode to open the item" className="h-10 w-full rounded-xl border border-slate-200 dark:border-white/10 bg-slate-50 dark:bg-white/[0.03] pl-9 pr-3 text-[13px] outline-none focus:border-[var(--brand)] focus:bg-white dark:focus:bg-[#151918] focus:ring-2 focus:ring-[var(--brand)]/20" />
        </label>
        <div className="flex gap-1 rounded-xl bg-slate-100 dark:bg-white/5 p-1">
          {[['', 'All'], ['LOW', 'Low'], ['OUT', 'Out'], ['EXP', 'Expiring']].map(([v, l]) => (
            <button key={l} type="button" aria-pressed={status === v} onClick={() => setStatus(v)} className={`rounded-lg px-3 py-1.5 text-[13px] font-medium ${status === v ? 'bg-white dark:bg-[#151918] text-slate-900 dark:text-slate-100 shadow-sm' : 'text-slate-500 dark:text-slate-400 hover:text-slate-800 dark:hover:text-slate-100'}`}>{l}</button>
          ))}
        </div>
      </div>
      {status === 'EXP' ? <ExpiringBatches q={batches} rows={rows} needle={needle} /> : !visible.length ? (
        <div className="rounded-2xl border border-dashed border-slate-300 dark:border-white/15 bg-white dark:bg-[#151918] p-10 text-center text-sm text-slate-500 dark:text-slate-400">
          {rows.length ? 'No items match.' : 'No stock-tracked items yet. Create an item with Track stock switched on (for example an ingredient), then add stock here.'}
        </div>
      ) : (
        <div className="overflow-x-auto rounded-2xl border border-slate-200 dark:border-white/10 bg-white dark:bg-[#151918] shadow-sm">
          <table className="w-full text-left text-sm">
            <thead className="border-b text-xs uppercase text-slate-500 dark:text-slate-400"><tr>
              <th className="px-4 py-2.5 font-medium">Item</th><th className="px-3 py-2.5 font-medium">Category</th>
              <th className="px-3 py-2.5 text-right font-medium">On hand</th><th className="px-3 py-2.5 text-right font-medium">Alert at</th>
              <th className="px-3 py-2.5 text-right font-medium">Value</th><th className="px-3 py-2.5 font-medium">Status</th><th className="px-4 py-2.5" />
            </tr></thead>
            <tbody>
              {visible.map((r) => (
                <tr key={r.productId} className="border-b last:border-0 hover:bg-slate-50/70 dark:hover:bg-white/[0.03]">
                  <td className="px-4 py-2.5"><div className="flex items-center gap-3">
                    {canPicture ? <button type="button" aria-label={`Picture ${r.name}`} title={r.imageUrl ? 'Change picture' : 'Add a picture'} className="rounded-lg focus:outline-none focus:ring-2 focus:ring-[var(--brand)]" onClick={() => setPicture(r)}><Thumb url={r.imageUrl} name={r.name} /></button> : <Thumb url={r.imageUrl} name={r.name} />}
                    <div><div className="font-medium text-slate-900 dark:text-slate-100">{r.name}</div><div className="text-xs text-slate-500 dark:text-slate-400">{r.sku || (r.kind === 'INGREDIENT' ? 'Ingredient' : '')}</div></div></div></td>
                  <td className="px-3 py-2.5 text-slate-600 dark:text-slate-300">{r.categoryName || '—'}</td>
                  <td className="px-3 py-2.5 text-right font-semibold tabular-nums">{qty(r.quantity)} <span className="font-normal text-slate-500 dark:text-slate-400">{r.unit}</span></td>
                  <td className="px-3 py-2.5 text-right tabular-nums text-slate-500 dark:text-slate-400">{qty(r.lowStockThreshold)}</td>
                  <td className="px-3 py-2.5 text-right tabular-nums">{money(r.valueCents, ent?.currency)}</td>
                  <td className="px-3 py-2.5"><span className={`rounded-full px-2 py-0.5 text-xs font-medium ${STATUS[r.status][1]}`}>{STATUS[r.status][0]}</span></td>
                  <td className="px-4 py-2.5 text-right">
                    {canAdjust && <button type="button" onClick={() => setModal({ item: r })} className="inline-flex items-center gap-1.5 rounded-lg px-2.5 py-1.5 text-[13px] font-medium text-emerald-700 dark:text-emerald-300 hover:bg-emerald-50 dark:hover:bg-emerald-500/10"><LuArrowDownToLine className="h-4 w-4" aria-hidden />Adjust</button>}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
      {picture && <PictureModal item={picture} onClose={() => setPicture(null)} />}
      {audit === 'scan' && <GapAuditModal rows={rows} onClose={() => setAudit(null)} onReorder={(ids) => (canReorder ? setAudit({ reorder: ids }) : setNotice('Ask a manager to reorder these items.'))} />}
      {audit?.reorder && <ReorderModal title="Reorder shelf gaps" productIds={audit.reorder} suppliers={(suppliers.data || []).filter((x) => x.isActive !== false)} currency={ent?.currency} onClose={() => setAudit(null)} onDone={(list) => { setAudit(null); setNotice(`${list.length} draft purchase order${list.length === 1 ? '' : 's'} created (${list.map((p) => p.number).join(', ')}). Approve and send ${list.length === 1 ? 'it' : 'them'} in Purchase orders.`); }} />}
      {modal && <AdjustStockModal item={modal.item} scannedQty={modal.qty} items={rows} busy={adjust.isPending} error={adjust.error} onClose={() => setModal(null)} onSave={(b) => adjust.mutate(b)} />}
    </div>
  );
}

const DAY = 86400000;
/** Batches (lots) with stock left that have an expiry date, soonest first: sell or mark down the red ones today. */
function ExpiringBatches({ q, rows, needle }) {
  if (q.isLoading) return <div className="grid h-32 place-items-center"><Spinner /></div>;
  if (q.error) return <ErrorText error={q.error} />;
  const names = new Map(rows.map((r) => [r.productId, r]));
  const today = new Date(new Date().toDateString()).getTime();
  const list = (q.data || []).filter((b) => b.expiresAt).map((b) => ({ ...b, item: names.get(b.productId), days: Math.round((new Date(String(b.expiresAt).slice(0, 10) + 'T00:00:00').getTime() - today) / DAY) }))
    .filter((b) => !needle || [b.item?.name, b.lotNumber].some((v) => v && String(v).toLowerCase().includes(needle)));
  if (!list.length) return <div className="rounded-2xl border border-dashed border-slate-300 dark:border-white/15 bg-white dark:bg-[#151918] p-10 text-center text-sm text-slate-500 dark:text-slate-400">No batches with an expiry date. Enter a lot and expiry date when you receive a purchase order to track them here.</div>;
  const tone = (d) => (d < 0 ? ['Expired', 'bg-red-50 dark:bg-red-500/10 text-red-700 dark:text-red-300'] : d <= 3 ? [d === 0 ? 'Today' : `${d} day${d === 1 ? '' : 's'}`, 'bg-red-50 dark:bg-red-500/10 text-red-700 dark:text-red-300'] : d <= 14 ? [`${d} days`, 'bg-amber-50 dark:bg-amber-500/10 text-amber-800 dark:text-amber-300'] : [`${d} days`, 'bg-emerald-50 dark:bg-emerald-500/10 text-emerald-700 dark:text-emerald-300']);
  return (
    <div className="overflow-x-auto rounded-2xl border border-slate-200 dark:border-white/10 bg-white dark:bg-[#151918] shadow-sm">
      <table className="w-full text-left text-sm" aria-label="Expiring batches">
        <thead className="border-b text-xs uppercase text-slate-500 dark:text-slate-400"><tr>
          <th className="px-4 py-2.5 font-medium">Item</th><th className="px-3 py-2.5 font-medium">Lot</th><th className="px-3 py-2.5 font-medium">Expires</th>
          <th className="px-3 py-2.5 text-right font-medium">Left</th><th className="px-3 py-2.5 font-medium">Sell within</th>
        </tr></thead>
        <tbody>{list.map((b) => { const [label, cls] = tone(b.days); return (
          <tr key={b.id} className="border-b last:border-0">
            <td className="px-4 py-2.5 font-medium text-slate-900 dark:text-slate-100">{b.item?.name || 'Item'}</td>
            <td className="px-3 py-2.5 font-mono text-xs text-slate-600 dark:text-slate-300">{b.lotNumber}</td>
            <td className="px-3 py-2.5">{date(String(b.expiresAt).slice(0, 10) + 'T00:00:00')}</td>
            <td className="px-3 py-2.5 text-right tabular-nums">{qty(b.remainingQty)} <span className="text-slate-500 dark:text-slate-400">{b.item?.unit}</span></td>
            <td className="px-3 py-2.5"><span className={`rounded-full px-2 py-0.5 text-xs font-medium ${cls}`}>{label}</span></td>
          </tr>); })}</tbody>
      </table>
    </div>
  );
}
