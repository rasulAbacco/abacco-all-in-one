import { useState } from 'react';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { Button, ErrorText, Modal } from '../../../shared/ui/index.jsx';
import { newKey } from '../../../shared/api/client.js';
import { qty } from '../../../shared/utils/format.js';
import { receiveSchema, toReceiveBody, toReceiveForm } from '../validation/receive.schema.js';
import { ScanInput } from '../../../shared/components/ScanInput.jsx';

const cellCls = 'w-full rounded-lg border border-slate-300 dark:border-white/15 px-2 py-1.5 text-sm outline-none focus:ring-2 focus:ring-[var(--brand)]';
const inputCls = 'w-full rounded-xl border border-slate-300 dark:border-white/15 px-3 py-2 text-sm outline-none focus:ring-2 focus:ring-[var(--brand)]';

/**
 * Receive goods against a PO: everything still due is filled in; change a quantity for a short delivery or clear it
 * for an item that didn't arrive. One idempotency key per dialog, so retrying never adds the stock twice.
 */
export function ReceiveModal({ po, busy, error, onClose, onSave }) {
  const [key] = useState(newKey);
  const [showLots, setShowLots] = useState(false);
  const [scanned, setScanned] = useState(() => new Set()); // lines counted by scanning
  const form = useForm({ resolver: zodResolver(receiveSchema), defaultValues: toReceiveForm(po) });
  const e = form.formState.errors;
  const due = po.lines.filter((l) => l.remainingQty > 0);
  const submit = form.handleSubmit((v) => onSave({ key, ...toReceiveBody(v) }));
  const fill = (all) => due.forEach((l, i) => form.setValue(`lines.${i}.quantity`, all ? l.remainingQty : ''));
  return (
    <Modal open wide title={`Receive ${po.number} · ${po.supplier?.name || ''}`} onClose={onClose}
      footer={<><Button variant="secondary" onClick={onClose}>Cancel</Button><Button loading={busy} onClick={submit}>Receive into stock</Button></>}>
      <form onSubmit={submit} className="grid gap-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <p className="text-sm text-slate-600 dark:text-slate-300">Enter what actually arrived. Anything left stays due on the order.</p>
          <div className="flex gap-1 text-[12px]">
            <button type="button" onClick={() => fill(true)} className="rounded-lg px-2 py-1 font-medium text-emerald-700 dark:text-emerald-300 hover:bg-emerald-50 dark:hover:bg-emerald-500/10">Fill all due</button>
            <button type="button" onClick={() => fill(false)} className="rounded-lg px-2 py-1 font-medium text-slate-500 dark:text-slate-400 hover:bg-slate-100 dark:hover:bg-white/10">Clear</button>
            <button type="button" aria-pressed={showLots} onClick={() => setShowLots((s) => !s)} className="rounded-lg px-2 py-1 font-medium text-slate-500 dark:text-slate-400 hover:bg-slate-100 dark:hover:bg-white/10">{showLots ? 'Hide' : 'Add'} lot / expiry</button>
          </div>
        </div>
        <ScanInput label="Scan items as they come off the truck" onFound={(hit) => {
          const i = due.findIndex((l) => l.productId === hit.product.id);
          if (i < 0) return false;
          const cur = form.getValues(`lines.${i}.quantity`);
          // The first scan of a line replaces the pre-filled "everything due" with the count so far.
          const base = scanned.has(i) ? Number(cur) || 0 : 0;
          setScanned((s) => new Set(s).add(i));
          form.setValue(`lines.${i}.quantity`, String(Math.round((base + hit.quantity) * 1000) / 1000), { shouldValidate: true });
          return true;
        }} />
        <div className="overflow-x-auto rounded-xl border border-emerald-900/15">
          <table className="w-full min-w-[560px] text-sm">
            <thead className="bg-[#0f2a21] text-[11px] uppercase tracking-wide text-emerald-100"><tr>
              <th className="px-2 py-2 text-left font-medium">Item</th><th className="px-2 py-2 text-right font-medium">Ordered</th><th className="px-2 py-2 text-right font-medium">Due</th>
              <th className="w-28 px-2 py-2 text-right font-medium">Received now</th><th className="w-28 px-2 py-2 text-right font-medium">Unit cost</th>
              {showLots && <><th className="w-28 px-2 py-2 text-left font-medium">Lot</th><th className="w-36 px-2 py-2 text-left font-medium">Expiry</th></>}
            </tr></thead>
            <tbody>
              {due.map((l, i) => (
                <tr key={l.id} className="border-t border-slate-100 dark:border-white/10 align-top">
                  <td className="px-2 py-2 font-medium text-slate-800 dark:text-slate-100">{l.productName}<span className="block text-[11px] font-normal text-slate-400">{l.unit}</span></td>
                  <td className="px-2 py-2 text-right tabular-nums text-slate-500 dark:text-slate-400">{qty(l.quantity)}</td>
                  <td className="px-2 py-2 text-right font-semibold tabular-nums">{qty(l.remainingQty)}</td>
                  <td className="px-2 py-1.5"><input aria-label={`Received ${l.productName}`} type="number" step="any" min="0" className={`${cellCls} text-right`} {...form.register(`lines.${i}.quantity`)} />{e.lines?.[i]?.quantity && <span className="block text-[11px] text-red-600 dark:text-red-400">{e.lines[i].quantity.message}</span>}</td>
                  <td className="px-2 py-1.5"><input aria-label={`Unit cost ${l.productName}`} inputMode="decimal" className={`${cellCls} text-right`} {...form.register(`lines.${i}.unitCost`)} />{e.lines?.[i]?.unitCost && <span className="block text-[11px] text-red-600 dark:text-red-400">{e.lines[i].unitCost.message}</span>}</td>
                  {showLots && <>
                    <td className="px-2 py-1.5"><input aria-label={`Lot ${l.productName}`} className={cellCls} {...form.register(`lines.${i}.lotNumber`)} /></td>
                    <td className="px-2 py-1.5"><input aria-label={`Expiry ${l.productName}`} type="date" className={cellCls} {...form.register(`lines.${i}.expiresAt`)} /></td>
                  </>}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        {e.lines?.root?.message && <span className="text-xs text-red-600 dark:text-red-400">{e.lines.root.message}</span>}
        {e.lines?.message && <span className="text-xs text-red-600 dark:text-red-400">{e.lines.message}</span>}
        <div className="grid gap-3 sm:grid-cols-2">
          <label className="block text-sm"><span className="mb-1 block font-medium text-slate-700 dark:text-slate-200">Supplier invoice / delivery note no.</span><input className={inputCls} {...form.register('supplierInvoiceNo')} /></label>
          <label className="block text-sm"><span className="mb-1 block font-medium text-slate-700 dark:text-slate-200">Note</span><input className={inputCls} placeholder="Optional, e.g. 2 bags damaged" {...form.register('note')} /></label>
        </div>
        <p className="rounded-xl bg-emerald-50 dark:bg-emerald-500/10 px-3 py-2 text-[12px] text-emerald-900 dark:text-emerald-300">Stock goes up by the quantities received. The item cost is updated to the unit cost you enter here, and each line is recorded in the stock history.</p>
        <ErrorText error={error} />
        <button type="submit" hidden />
      </form>
    </Modal>
  );
}
