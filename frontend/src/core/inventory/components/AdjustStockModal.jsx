import { Controller, useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { Button, ErrorText, Modal } from '../../../shared/ui/index.jsx';
import { qty } from '../../../shared/utils/format.js';
import { ADJUST_MODES, adjustSchema, toAdjustBody } from '../validation/adjust.schema.js';
import { ScanInput } from '../../../shared/components/ScanInput.jsx';

const inputCls = 'w-full rounded-xl border border-slate-300 dark:border-white/15 px-3 py-2 text-sm outline-none focus:ring-2 focus:ring-[var(--brand)]';
const Err = ({ e }) => (e ? <span className="mt-1 block text-xs text-red-600 dark:text-red-400">{e.message}</span> : null);

/** Add, count, remove or waste stock for one item (or pick the item first). */
export function AdjustStockModal({ item, items, mode = 'in', scannedQty, busy, error, onClose, onSave }) {
  const form = useForm({ resolver: zodResolver(adjustSchema), defaultValues: { productId: item?.productId || '', mode, quantity: scannedQty && scannedQty !== 1 ? String(scannedQty) : '', unitCost: '', reason: ADJUST_MODES.find((m) => m.value === mode).reason } });
  const e = form.formState.errors;
  const current = form.watch('mode');
  const pid = form.watch('productId');
  const row = item || items.find((r) => r.productId === pid);
  const submit = form.handleSubmit((v) => onSave(toAdjustBody(v)));
  return (
    <Modal open title={item ? `Stock · ${item.name}` : 'Add stock'} onClose={onClose}
      footer={<><Button variant="secondary" onClick={onClose}>Cancel</Button><Button loading={busy} onClick={submit}>Save</Button></>}>
      <form onSubmit={submit} className="grid gap-4">
        {!item && (
          <ScanInput label="Scan or type a barcode" onFound={(hit) => {
            if (!items.some((r) => r.productId === hit.product.id)) return false;
            form.setValue('productId', hit.product.id, { shouldValidate: true });
            const q = Number(form.getValues('quantity')) || 0;
            form.setValue('quantity', String(q + hit.quantity));
            return true;
          }} />
        )}
        {!item && (
          <label className="block text-sm"><span className="mb-1 block font-medium text-slate-700 dark:text-slate-200">Item</span>
            <select className={`${inputCls} bg-white dark:bg-[#151918]`} {...form.register('productId')}>
              <option value="">Pick an item…</option>
              {items.map((r) => <option key={r.productId} value={r.productId}>{r.name}{r.sku ? ` (${r.sku})` : ''}</option>)}
            </select><Err e={e.productId} />
          </label>
        )}
        {row && <p className="rounded-xl bg-slate-50 dark:bg-white/[0.03] px-3 py-2 text-sm text-slate-600 dark:text-slate-300">On hand now: <span className="font-semibold tabular-nums text-slate-900 dark:text-slate-100">{qty(row.quantity)} {row.unit}</span></p>}
        <Controller control={form.control} name="mode" render={({ field }) => (
          <div>
            <div className="grid grid-cols-4 gap-1 rounded-xl bg-slate-100 dark:bg-white/5 p-1">
              {ADJUST_MODES.map((m) => (
                <button key={m.value} type="button" aria-pressed={field.value === m.value} onClick={() => { field.onChange(m.value); form.setValue('reason', m.reason); }}
                  className={`rounded-lg px-2 py-1.5 text-[13px] font-medium transition ${field.value === m.value ? 'bg-white dark:bg-[#151918] text-slate-900 dark:text-slate-100 shadow-sm' : 'text-slate-500 dark:text-slate-400 hover:text-slate-800 dark:hover:text-slate-100'}`}>{m.label}</button>
              ))}
            </div>
            <p className="mt-1.5 text-xs text-slate-500 dark:text-slate-400">{ADJUST_MODES.find((m) => m.value === field.value).hint}</p>
          </div>
        )} />
        <div className="grid grid-cols-2 gap-3">
          <label className="block text-sm"><span className="mb-1 block font-medium text-slate-700 dark:text-slate-200">{current === 'set' ? 'Counted quantity' : 'Quantity'}{row?.unit ? ` (${row.unit})` : ''}</span><input type="number" step="any" min="0" className={inputCls} {...form.register('quantity')} /><Err e={e.quantity} /></label>
          {current === 'in' && <label className="block text-sm"><span className="mb-1 block font-medium text-slate-700 dark:text-slate-200">Cost per unit</span><input inputMode="decimal" placeholder="Optional" className={inputCls} {...form.register('unitCost')} /><Err e={e.unitCost} /></label>}
        </div>
        <label className="block text-sm"><span className="mb-1 block font-medium text-slate-700 dark:text-slate-200">Reason</span><input className={inputCls} {...form.register('reason')} /><Err e={e.reason} /></label>
        <ErrorText error={error} />
        <button type="submit" hidden />
      </form>
    </Modal>
  );
}
