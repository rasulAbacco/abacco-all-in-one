import { useState } from 'react';
import { qty } from '../../../shared/utils/format.js';
import { Button, Modal } from '../../../shared/ui/index.jsx';
import { ScanInput } from '../../../shared/components/ScanInput.jsx';

/**
 * Shelf-gap audit: walk the aisles and scan the shelf label of every empty or nearly empty facing. Items with stock in
 * the back room go on the refill list; items with none go to a reorder (draft purchase orders).
 */
export function GapAuditModal({ rows, onClose, onReorder }) {
  const [gaps, setGaps] = useState([]);
  const byId = new Map(rows.map((r) => [r.productId, r]));
  const add = (hit) => {
    const r = byId.get(hit.product.id);
    if (!r) return false; // not stock-tracked
    setGaps((g) => (g.some((x) => x.productId === r.productId) ? g : [r, ...g]));
    return true;
  };
  const refill = gaps.filter((g) => g.quantity > 0);
  const out = gaps.filter((g) => g.quantity <= 0);
  return (
    <Modal open wide title="Shelf-gap audit" onClose={onClose}
      footer={<><Button variant="secondary" onClick={onClose}>Close</Button><Button disabled={!gaps.length} onClick={() => onReorder(gaps.map((g) => g.productId))}>Reorder {gaps.length || ''} item{gaps.length === 1 ? '' : 's'}</Button></>}>
      <ScanInput label="Scan the shelf label of each gap" onFound={add} />
      {!gaps.length ? <p className="mt-3 text-sm text-slate-500 dark:text-slate-400">Walk the aisles and scan every empty or low facing. Items still in the back room go on the refill list.</p> : (
        <div className="mt-3 grid gap-3 sm:grid-cols-2">
          <section aria-label="Refill from the back room"><h3 className="mb-1 text-sm font-semibold">Refill from the back room ({refill.length})</h3>
            <ul className="space-y-1 text-sm">{refill.map((g) => <li key={g.productId} className="flex justify-between rounded-lg border px-2 py-1"><span>{g.name}</span><span className="tabular-nums text-slate-500 dark:text-slate-400">{qty(g.quantity)} {g.unit} in stock</span></li>)}</ul></section>
          <section aria-label="Out of stock"><h3 className="mb-1 text-sm font-semibold text-red-700 dark:text-red-300">Out of stock: reorder ({out.length})</h3>
            <ul className="space-y-1 text-sm">{out.map((g) => <li key={g.productId} className="flex justify-between rounded-lg border border-red-200 px-2 py-1 dark:border-red-500/30"><span>{g.name}</span><span className="tabular-nums text-red-700 dark:text-red-300">{qty(g.quantity)}</span></li>)}</ul></section>
        </div>)}
    </Modal>
  );
}
