import { useRef, useState } from 'react';
import { newKey } from '../../../shared/api/client.js';
import { money, toCentsInput } from '../../../shared/utils/format.js';
import { Button, ErrorText, Input, Modal, Select } from '../../../shared/ui/index.jsx';
import { ItemPicker } from '../../../shared/components/ItemPicker.jsx';

const cell = 'w-full rounded-lg border px-2 py-1 text-right tabular-nums dark:bg-white/5';

/**
 * Direct store delivery: the driver brings stock with no purchase order (bread, milk, soft drinks, snacks).
 * Scan each item off the cart (a pack barcode counts the whole pack), check quantities and costs, receive into stock.
 */
export function DeliveryReceiveModal({ suppliers, currency, busy, error, onClose, onSave }) {
  const [supplierId, setSupplierId] = useState(suppliers[0]?.id || '');
  const [invoice, setInvoice] = useState('');
  const [rows, setRows] = useState([]); // { product, qty, cost, lot, expiry }
  const key = useRef(newKey());
  const add = (p, quantity = 1) => setRows((rs) => {
    const i = rs.findIndex((r) => r.product.id === p.id);
    if (i >= 0) return rs.map((r, j) => (j === i ? { ...r, qty: String(Math.round((Number(r.qty || 0) + quantity) * 1000) / 1000) } : r));
    return [...rs, { product: p, qty: String(quantity), cost: ((p.costCents || 0) / 100).toFixed(2), lot: '', expiry: '' }];
  });
  const set = (i, k) => (e) => setRows(rows.map((r, j) => (j === i ? { ...r, [k]: e.target.value } : r)));
  const valid = supplierId && rows.length && rows.every((r) => Number(r.qty) > 0 && /^\d+(\.\d{1,2})?$/.test(String(r.cost).trim()));
  const total = rows.reduce((t, r) => t + Math.round(Number(r.qty || 0) * toCentsInput(r.cost)), 0);
  const save = () => onSave({ key: key.current, supplierId, supplierInvoiceNo: invoice.trim() || undefined, note: 'Direct store delivery', lines: rows.map((r) => ({ productId: r.product.id, quantity: Number(r.qty), unitCostCents: toCentsInput(r.cost), ...(r.lot.trim() ? { lotNumber: r.lot.trim() } : {}), ...(r.expiry ? { expiresAt: r.expiry } : {}) })) });

  return (
    <Modal open wide title="Receive a delivery (no purchase order)" onClose={onClose}
      footer={<><Button variant="secondary" onClick={onClose}>Cancel</Button><Button loading={busy} disabled={!valid} onClick={save}>Receive {rows.length || ''} item{rows.length === 1 ? '' : 's'} into stock</Button></>}>
      {!suppliers.length ? <p className="text-sm text-slate-600 dark:text-slate-300">Add the supplier first (Suppliers), then receive their delivery here.</p> : <>
        <div className="grid gap-3 sm:grid-cols-2">
          <Select label="Supplier / driver's company" value={supplierId} onChange={(e) => setSupplierId(e.target.value)} options={suppliers.map((s) => ({ value: s.id, label: s.name }))} />
          <Input label="Their invoice or delivery note no. (optional)" value={invoice} onChange={(e) => setInvoice(e.target.value)} />
        </div>
        <div className="mt-3"><ItemPicker currency={currency} scanLabel="Scan items off the delivery cart" onPick={add} /></div>
        {rows.length > 0 && (
          <table className="mt-3 w-full text-sm" aria-label="Delivered items">
            <thead className="border-b text-xs uppercase text-slate-500 dark:text-slate-400"><tr><th className="py-2 text-left font-medium">Item</th><th className="w-24 py-2 text-right font-medium">Qty</th><th className="w-28 py-2 text-right font-medium">Unit cost</th><th className="w-28 py-2 font-medium">Lot</th><th className="w-36 py-2 font-medium">Expiry</th><th className="w-8" /></tr></thead>
            <tbody>{rows.map((r, i) => (
              <tr key={r.product.id} className="border-b last:border-0">
                <td className="py-1.5 pr-2">{r.product.name}</td>
                <td className="py-1.5 pl-2"><input aria-label={`Delivered ${r.product.name}`} inputMode="decimal" className={cell} value={r.qty} onChange={set(i, 'qty')} /></td>
                <td className="py-1.5 pl-2"><input aria-label={`Cost ${r.product.name}`} inputMode="decimal" className={cell} value={r.cost} onChange={set(i, 'cost')} /></td>
                <td className="py-1.5 pl-2"><input aria-label={`Lot ${r.product.name}`} className="w-full rounded-lg border px-2 py-1 dark:bg-white/5" value={r.lot} onChange={set(i, 'lot')} /></td>
                <td className="py-1.5 pl-2"><input aria-label={`Expiry ${r.product.name}`} type="date" className="w-full rounded-lg border px-2 py-1 dark:bg-white/5" value={r.expiry} onChange={set(i, 'expiry')} /></td>
                <td className="py-1.5 text-right"><button type="button" aria-label={`Remove ${r.product.name}`} className="px-2 text-red-600 dark:text-red-400" onClick={() => setRows(rows.filter((_, j) => j !== i))}>×</button></td>
              </tr>))}</tbody>
          </table>)}
        {rows.length > 0 && <p className="mt-2 text-right text-sm font-semibold">Delivery value {money(total, currency)}</p>}
      </>}
      <ErrorText error={error} />
    </Modal>
  );
}
