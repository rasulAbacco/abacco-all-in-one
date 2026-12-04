import { useEffect, useState } from 'react';
import { money, qty as fmtQty, toCentsInput } from '../../../shared/utils/format.js';
import { Button, ErrorText, Modal, Spinner } from '../../../shared/ui/index.jsx';
import { purchasingApi } from '../api/purchasing.api.js';

const cell = 'w-full rounded-lg border px-2 py-1 text-right tabular-nums dark:bg-white/5';

/**
 * Auto-reorder: items at or below their alert level (or the items from a shelf-gap audit) with a suggested quantity
 * and the supplier they last came from. Creates one draft purchase order per supplier; approve and send as usual.
 */
export function ReorderModal({ suppliers, currency, productIds, title = 'Reorder low stock', onClose, onDone }) {
  const [rows, setRows] = useState(null);
  const [error, setError] = useState(null);
  const [busy, setBusy] = useState(false);
  useEffect(() => {
    purchasingApi.reorderSuggestions(productIds).then((d) => setRows(d.map((r) => ({ ...r, pick: r.suggestedQty > 0 && !!r.supplierId, qty: String(r.suggestedQty || ''), cost: (r.unitCostCents / 100).toFixed(2), supplierId: r.supplierId || '' })))).catch(setError);
  }, [productIds]);
  const set = (i, k, v) => setRows(rows.map((r, j) => (j === i ? { ...r, [k]: v } : r)));
  const chosen = (rows || []).filter((r) => r.pick);
  const problem = chosen.find((r) => !r.supplierId) ? 'Choose a supplier for each ticked item.' : chosen.find((r) => !(Number(r.qty) > 0)) ? 'Enter a quantity for each ticked item.' : null;
  const create = async () => {
    setBusy(true); setError(null);
    try { onDone(await purchasingApi.createReorder(chosen.map((r) => ({ productId: r.productId, supplierId: r.supplierId, quantity: Number(r.qty), unitCostCents: toCentsInput(r.cost) })))); }
    catch (e) { setError(e); } finally { setBusy(false); }
  };
  const orders = new Set(chosen.map((r) => r.supplierId)).size;
  return (
    <Modal open wide title={title} onClose={onClose}
      footer={<><Button variant="secondary" onClick={onClose}>Cancel</Button><Button loading={busy} disabled={!chosen.length || !!problem} onClick={create}>Create {orders || ''} draft order{orders === 1 ? '' : 's'}</Button></>}>
      {!rows ? (error ? null : <Spinner />) : !rows.length ? <p className="text-sm text-slate-600 dark:text-slate-300">Nothing is at or below its alert level. Set an alert level and reorder quantity on items (Products) to get suggestions here.</p> : (
        <table className="w-full text-sm" aria-label="Reorder suggestions">
          <thead className="border-b text-xs uppercase text-slate-500 dark:text-slate-400"><tr><th className="w-8" /><th className="py-2 text-left font-medium">Item</th><th className="py-2 text-right font-medium">On hand</th><th className="py-2 text-right font-medium">On order</th><th className="w-24 py-2 text-right font-medium">Order</th><th className="w-24 py-2 text-right font-medium">Cost</th><th className="w-48 py-2 pl-2 text-left font-medium">Supplier</th></tr></thead>
          <tbody>{rows.map((r, i) => (
            <tr key={r.productId} className="border-b last:border-0">
              <td><input type="checkbox" aria-label={`Order ${r.name}`} checked={r.pick} onChange={(e) => set(i, 'pick', e.target.checked)} /></td>
              <td className="py-1.5"><div className="font-medium">{r.name}</div><div className="text-xs text-slate-500 dark:text-slate-400">{r.status === 'OUT' ? 'Out of stock' : r.status === 'LOW' ? `Alert at ${fmtQty(r.alertAt)}` : 'In stock'}</div></td>
              <td className="py-1.5 text-right tabular-nums">{fmtQty(r.onHand)}</td>
              <td className="py-1.5 text-right tabular-nums">{fmtQty(r.onOrder)}</td>
              <td className="py-1.5 pl-2"><input aria-label={`Quantity ${r.name}`} inputMode="decimal" className={cell} value={r.qty} onChange={(e) => set(i, 'qty', e.target.value)} /></td>
              <td className="py-1.5 pl-2"><input aria-label={`Unit cost ${r.name}`} inputMode="decimal" className={cell} value={r.cost} onChange={(e) => set(i, 'cost', e.target.value)} /></td>
              <td className="py-1.5 pl-2"><select aria-label={`Supplier for ${r.name}`} className="w-full rounded-lg border px-2 py-1 dark:bg-[#151918]" value={r.supplierId} onChange={(e) => set(i, 'supplierId', e.target.value)}><option value="">Choose…</option>{suppliers.map((s) => <option key={s.id} value={s.id}>{s.name}</option>)}</select></td>
            </tr>))}</tbody>
        </table>)}
      {rows?.length > 0 && <p className="mt-2 text-sm text-slate-600 dark:text-slate-300">{problem || `${chosen.length} item${chosen.length === 1 ? '' : 's'}, ${money(chosen.reduce((t, r) => t + Math.round(Number(r.qty || 0) * toCentsInput(r.cost)), 0), currency)}. Orders are saved as drafts; approve and send them as usual.`}</p>}
      <ErrorText error={error} />
    </Modal>
  );
}
