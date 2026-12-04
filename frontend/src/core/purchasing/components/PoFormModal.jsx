import { useMemo } from 'react';
import { useFieldArray, useForm, useWatch } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { LuPlus, LuTrash2 } from 'react-icons/lu';
import { Button, ErrorText, Modal } from '../../../shared/ui/index.jsx';
import { money, toCentsInput } from '../../../shared/utils/format.js';
import { emptyLine, poSchema, toPoBody, toPoForm } from '../validation/po.schema.js';
import { lineAmounts, poTotals, taxByRate } from '../utils/poMath.js';
import { taxTerms } from '../../../shared/utils/taxTerms.js';

const inputCls = 'w-full rounded-xl border border-slate-300 dark:border-white/15 px-3 py-2 text-sm outline-none focus:ring-2 focus:ring-[var(--brand)]';
const cellCls = 'w-full rounded-lg border border-slate-300 dark:border-white/15 px-2 py-1.5 text-sm outline-none focus:ring-2 focus:ring-[var(--brand)]';
const Err = ({ e }) => (e ? <span className="mt-0.5 block text-[11px] text-red-600 dark:text-red-400">{e.message}</span> : null);

/** Create or edit a draft purchase order: supplier, expected date, reference, item lines with unit cost and tax (GST in India). */
export function PoFormModal({ po, supplierId, suppliers, products, currency, busy, error, onClose, onSave }) {
  const terms = taxTerms(currency);
  const form = useForm({ resolver: zodResolver(poSchema), defaultValues: toPoForm(po, supplierId) });
  const { fields, append, remove } = useFieldArray({ control: form.control, name: 'lines' });
  const lines = useWatch({ control: form.control, name: 'lines' });
  const e = form.formState.errors;
  const byId = useMemo(() => new Map(products.map((p) => [p.id, p])), [products]);
  const stock = products.filter((p) => p.trackStock);
  const other = products.filter((p) => !p.trackStock);
  // useWatch can lag one render behind the field array right after Add item / remove, so read lines by field index.
  const amounts = fields.map((_, i) => lines?.[i] || {}).map((l) => ({ ...lineAmounts({ quantity: l.quantity, unitCostCents: toCentsInput(l.unitCost || 0), taxRate: l.taxRate }), taxRate: Number(l.taxRate) || 0 }));
  const totals = poTotals(amounts);
  const submit = form.handleSubmit((v) => onSave(toPoBody(v)));
  const pick = (i, id) => {
    const p = byId.get(id);
    form.setValue(`lines.${i}.productId`, id, { shouldValidate: true });
    if (p && !form.getValues(`lines.${i}.unitCost`)) form.setValue(`lines.${i}.unitCost`, (Number(p.costCents || 0) / 100).toFixed(2));
  };
  const activeSuppliers = suppliers.filter((s) => s.isActive || s.id === po?.supplierId);

  return (
    <Modal open wide title={po ? `Edit ${po.number}` : 'New purchase order'} onClose={onClose}
      footer={<><Button variant="secondary" onClick={onClose}>Cancel</Button><Button loading={busy} onClick={submit}>{po ? 'Save changes' : 'Save draft'}</Button></>}>
      <form onSubmit={submit} className="grid gap-4">
        <div className="grid gap-3 sm:grid-cols-3">
          <label className="block text-sm sm:col-span-1"><span className="mb-1 block font-medium text-slate-700 dark:text-slate-200">Supplier</span>
            <select className={`${inputCls} bg-white dark:bg-[#151918]`} {...form.register('supplierId')}>
              <option value="">Pick a supplier…</option>
              {activeSuppliers.map((s) => <option key={s.id} value={s.id}>{s.name}</option>)}
            </select><Err e={e.supplierId} />
          </label>
          <label className="block text-sm"><span className="mb-1 block font-medium text-slate-700 dark:text-slate-200">Expected delivery</span><input type="date" className={inputCls} {...form.register('expectedAt')} /><Err e={e.expectedAt} /></label>
          <label className="block text-sm"><span className="mb-1 block font-medium text-slate-700 dark:text-slate-200">Reference</span><input className={inputCls} placeholder="Optional, e.g. quote no." {...form.register('reference')} /></label>
        </div>

        <div className="overflow-x-auto rounded-xl border border-emerald-900/15">
          <table className="w-full min-w-[640px] text-sm">
            <thead className="bg-[#0f2a21] text-[11px] uppercase tracking-wide text-emerald-100"><tr>
              <th className="px-2 py-2 text-left font-medium">Item</th><th className="w-24 px-2 py-2 text-right font-medium">Qty</th>
              <th className="w-28 px-2 py-2 text-right font-medium">Unit cost</th><th className="w-24 px-2 py-2 text-right font-medium">{terms.tax} %</th>
              <th className="w-28 px-2 py-2 text-right font-medium">Amount</th><th className="w-10" />
            </tr></thead>
            <tbody>
              {fields.map((f, i) => {
                const p = byId.get(lines?.[i]?.productId);
                const le = e.lines?.[i] || {};
                return (
                  <tr key={f.id} className="border-t border-slate-100 dark:border-white/10 align-top">
                    <td className="px-2 py-1.5">
                      <select aria-label={`Item ${i + 1}`} className={`${cellCls} bg-white dark:bg-[#151918]`} value={lines?.[i]?.productId || ''} onChange={(ev) => pick(i, ev.target.value)}>
                        <option value="">Pick an item…</option>
                        {stock.length > 0 && <optgroup label="Stock items and ingredients">{stock.map((x) => <option key={x.id} value={x.id}>{x.name}{x.unit && x.unit !== 'each' ? ` (${x.unit})` : ''}</option>)}</optgroup>}
                        {other.length > 0 && <optgroup label="Other items (stock not tracked)">{other.map((x) => <option key={x.id} value={x.id}>{x.name}</option>)}</optgroup>}
                      </select><Err e={le.productId} />
                      {p && !p.trackStock && <span className="mt-0.5 block text-[11px] text-amber-700 dark:text-amber-300">Track stock is off for this item, so receiving won't change stock.</span>}
                    </td>
                    <td className="px-2 py-1.5"><div className="relative"><input aria-label={`Quantity ${i + 1}`} type="number" step="any" min="0" className={`${cellCls} text-right`} {...form.register(`lines.${i}.quantity`)} /></div>{p?.unit && <span className="block text-right text-[11px] text-slate-400">{p.unit}</span>}<Err e={le.quantity} /></td>
                    <td className="px-2 py-1.5"><input aria-label={`Unit cost ${i + 1}`} inputMode="decimal" className={`${cellCls} text-right`} {...form.register(`lines.${i}.unitCost`)} /><Err e={le.unitCost} /></td>
                    <td className="px-2 py-1.5">
                      <input aria-label={`${terms.tax} rate ${i + 1}`} list="po-gst-rates" inputMode="decimal" className={`${cellCls} text-right`} {...form.register(`lines.${i}.taxRate`)} /><Err e={le.taxRate} />
                    </td>
                    <td className="px-2 py-2 text-right tabular-nums text-slate-800 dark:text-slate-100">{money(amounts[i].totalCents + amounts[i].taxCents, currency)}{amounts[i].taxCents > 0 && <span className="block text-[11px] text-slate-500 dark:text-slate-400">{terms.tax} {money(amounts[i].taxCents, currency)}</span>}</td>
                    <td className="px-1 py-1.5 text-right">
                      <button type="button" disabled={fields.length === 1} onClick={() => remove(i)} aria-label={`Remove line ${i + 1}`} className="grid h-8 w-8 place-items-center rounded-lg text-slate-400 hover:bg-red-50 dark:hover:bg-red-500/10 hover:text-red-600 dark:hover:text-red-400 disabled:opacity-30"><LuTrash2 className="h-4 w-4" aria-hidden /></button>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
          <datalist id="po-gst-rates">{terms.rates.map((r) => <option key={r} value={r} />)}</datalist>
          <div className="flex flex-wrap items-start justify-between gap-3 border-t border-slate-100 dark:border-white/10 bg-emerald-50/40 dark:bg-emerald-500/10 p-2.5">
            <button type="button" onClick={() => append(emptyLine())} className="inline-flex items-center gap-1 rounded-lg border border-dashed border-emerald-700/40 px-2.5 py-1.5 text-[13px] font-medium text-emerald-800 dark:text-emerald-300 hover:bg-white dark:hover:bg-[#151918]"><LuPlus className="h-3.5 w-3.5" aria-hidden />Add item</button>
            <dl className="min-w-[220px] text-[13px]">
              <div className="flex justify-between gap-6"><dt className="text-slate-500 dark:text-slate-400">Subtotal</dt><dd className="tabular-nums">{money(totals.subtotalCents, currency)}</dd></div>
              {taxByRate(amounts).map((t) => <div key={t.rate} className="flex justify-between gap-6"><dt className="text-slate-500 dark:text-slate-400">{terms.tax} {t.rate}%</dt><dd className="tabular-nums">{money(t.cents, currency)}</dd></div>)}
              <div className="mt-1 flex justify-between gap-6 border-t border-emerald-900/20 pt-1 text-[15px] font-semibold"><dt>Total</dt><dd className="tabular-nums">{money(totals.totalCents, currency)}</dd></div>
            </dl>
          </div>
        </div>
        {e.lines?.message && <Err e={e.lines} />}
        {e.lines?.root?.message && <Err e={e.lines.root} />}
        <label className="block text-sm"><span className="mb-1 block font-medium text-slate-700 dark:text-slate-200">Notes for the supplier</span><textarea rows={2} className={inputCls} placeholder="Optional, printed on the PO" {...form.register('notes')} /></label>
        <ErrorText error={error} />
        <button type="submit" hidden />
      </form>
    </Modal>
  );
}
