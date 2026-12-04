import { Controller, useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { LuCheck } from 'react-icons/lu';
import { Button, ErrorText, Modal } from '../../../shared/ui/index.jsx';
import { CATEGORY_SWATCHES, normalizeHex, solid } from '../../../shared/utils/color.js';
import { ImageField } from '../../../shared/components/ImageField.jsx';
import { categorySchema, toCategoryBody, toCategoryForm } from '../validation/category.schema.js';

const inputCls = 'w-full rounded-xl border border-slate-300 dark:border-white/15 px-3 py-2 text-sm outline-none focus:ring-2 focus:ring-[var(--brand)]';

/** Create or edit a category or sub category: name, parent, colour, display order, active. */
export function CategoryFormModal({ category, parentId, parents, nextOrder, busy, error, onClose, onSave }) {
  const form = useForm({ resolver: zodResolver(categorySchema), defaultValues: { ...toCategoryForm(category, nextOrder), ...(parentId ? { parentId } : {}) } });
  const e = form.formState.errors;
  const name = form.watch('name');
  const submit = form.handleSubmit((v) => onSave(toCategoryBody(v)));
  return (
    <Modal open title={category ? `Edit ${category.name}` : parentId ? 'New sub category' : 'New category'} onClose={onClose}
      footer={<><Button variant="secondary" onClick={onClose}>Cancel</Button><Button loading={busy} onClick={submit}>{category ? 'Save changes' : 'Add category'}</Button></>}>
      <form onSubmit={submit} className="grid gap-4">
        <label className="block text-sm"><span className="mb-1 block font-medium text-slate-700 dark:text-slate-200">Name</span><input className={inputCls} placeholder="Soups" {...form.register('name')} />{e.name && <span className="mt-1 block text-xs text-red-600 dark:text-red-400">{e.name.message}</span>}</label>
        <div className="grid grid-cols-[1fr_110px] gap-3">
          <label className="block text-sm"><span className="mb-1 block font-medium text-slate-700 dark:text-slate-200">Parent (for a sub category)</span>
            <select className={`${inputCls} bg-white dark:bg-[#151918]`} {...form.register('parentId')}>
              <option value="">None, top-level category</option>
              {parents.filter((p) => p.id !== category?.id).map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}
            </select>
          </label>
          <label className="block text-sm"><span className="mb-1 block font-medium text-slate-700 dark:text-slate-200">Order</span><input type="number" min="0" className={inputCls} {...form.register('sortOrder')} /></label>
        </div>
        <Controller control={form.control} name="imageUrl" render={({ field }) => <ImageField label="Picture (shown on the till)" value={field.value} onChange={field.onChange} entity="category-image" entityId={category?.id} name={name || 'category'} />} />
        <Controller control={form.control} name="color" render={({ field }) => {
          const current = normalizeHex(field.value);
          return (
            <div>
              <span className="mb-1 block text-sm font-medium text-slate-700 dark:text-slate-200">Colour</span>
              <div className="flex flex-wrap gap-1.5">
                {CATEGORY_SWATCHES.map((c) => (
                  <button key={c} type="button" aria-label={`Colour ${c}`} aria-pressed={current === c} onClick={() => field.onChange(c)}
                    className="grid h-7 w-7 place-items-center rounded-lg text-white ring-offset-2 transition hover:scale-105" style={{ background: c, boxShadow: current === c ? `0 0 0 2px white, 0 0 0 4px ${c}` : undefined }}>
                    {current === c && <LuCheck className="h-4 w-4" aria-hidden />}
                  </button>
                ))}
              </div>
              <div className="mt-2 flex items-center gap-2">
                <input type="color" aria-label="Custom colour" value={current || '#3FA34D'} onChange={(ev) => field.onChange(ev.target.value.toUpperCase())} className="h-9 w-11 cursor-pointer rounded-lg border border-slate-300 dark:border-white/15 bg-white dark:bg-[#151918] p-0.5" />
                <input className={`${inputCls} w-32 font-mono`} placeholder="#16A34A" value={field.value} onChange={(ev) => field.onChange(ev.target.value)} />
                <span className="ml-auto inline-flex items-center gap-2 rounded-lg px-3 py-1.5 text-sm font-semibold text-white" style={{ background: solid(field.value) }}>{name || 'Preview'}</span>
              </div>
              {e.color && <span className="mt-1 block text-xs text-red-600 dark:text-red-400">{e.color.message}</span>}
            </div>
          );
        }} />
        <label className="flex items-center gap-2 text-sm"><input type="checkbox" className="h-4 w-4" {...form.register('isActive')} />Active (shown on the menu and POS)</label>
        <ErrorText error={error} />
        <button type="submit" hidden />
      </form>
    </Modal>
  );
}
