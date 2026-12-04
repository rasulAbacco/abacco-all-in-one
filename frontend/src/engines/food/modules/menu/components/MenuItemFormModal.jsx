import { Controller, useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { Button, ErrorText, Modal } from '../../../../../shared/ui/index.jsx';
import { menuItemSchema, toItemBody, toItemForm } from '../validation/menuItem.schema.js';
import { FOOD_TYPES } from '../utils/menuItems.js';
import { FoodTypeMark, Switch } from './MenuBits.jsx';

const inputCls = 'w-full rounded-xl border px-3 py-2 text-sm outline-none focus:ring-2 focus:ring-[var(--brand)]';

function Text({ form, name, label, hint, className, ...rest }) {
  const err = form.formState.errors[name];
  return (
    <label className={`block text-sm ${className || ''}`}>
      <span className="mb-1 block font-medium text-slate-700 dark:text-slate-200">{label}</span>
      <input className={`${inputCls} ${err ? 'border-red-500' : 'border-slate-300 dark:border-white/15'}`} aria-invalid={!!err} {...form.register(name)} {...rest} />
      {err ? <span className="mt-1 block text-xs text-red-600 dark:text-red-400">{err.message}</span> : hint && <span className="mt-1 block text-xs text-slate-500 dark:text-slate-400">{hint}</span>}
    </label>
  );
}

function Pick({ form, name, label, options, empty }) {
  return (
    <label className="block text-sm">
      <span className="mb-1 block font-medium text-slate-700 dark:text-slate-200">{label}</span>
      <select className={`${inputCls} border-slate-300 dark:border-white/15 bg-white dark:bg-[#151918]`} {...form.register(name)}>
        <option value="">{empty}</option>
        {options.map((o) => <option key={o.value} value={o.value}>{o.label}</option>)}
      </select>
    </label>
  );
}

const Section = ({ title, children }) => <fieldset className="grid gap-3"><legend className="mb-1 text-xs font-semibold uppercase tracking-wide text-slate-400">{title}</legend>{children}</fieldset>;

/** Create or edit a menu item: basics, codes, kitchen (food type, section, prep / serve time), image and switches. */
export function MenuItemFormModal({ item, foodType, kind, categoryOptions, stations, busy, error, onClose, onSave }) {
  const form = useForm({ resolver: zodResolver(menuItemSchema), defaultValues: toItemForm(item, foodType, kind) });
  const image = form.watch('imageUrl');
  const tracked = form.watch('trackStock');
  const submit = form.handleSubmit((v) => onSave(toItemBody(v, item)));
  return (
    <Modal open wide title={item ? `Edit ${item.name}` : kind === 'INGREDIENT' ? 'New ingredient' : 'New menu item'} onClose={onClose}
      footer={<><Button variant="secondary" onClick={onClose}>Cancel</Button><Button loading={busy} onClick={submit}>{item ? 'Save changes' : 'Add item'}</Button></>}>
      <form onSubmit={submit} className="grid gap-5">
        <Section title="Item">
          <div className="grid gap-3 sm:grid-cols-2">
            <Text form={form} name="name" label="Name" placeholder="Veg Biryani" className="sm:col-span-2" />
            <Pick form={form} name="categoryId" label="Category / sub category" empty="No category" options={categoryOptions} />
            <div className="grid grid-cols-2 gap-3">
              <Text form={form} name="price" label="Price" inputMode="decimal" placeholder="0.00" />
              <Text form={form} name="cost" label="Cost" inputMode="decimal" placeholder="Optional" />
            </div>
          </div>
        </Section>
        <Section title="Kitchen">
          <Controller control={form.control} name="foodType" render={({ field }) => (
            <div>
              <span className="mb-1 block text-sm font-medium text-slate-700 dark:text-slate-200">Veg / Non-veg / Egg</span>
              <div className="flex flex-wrap gap-1.5">
                {[{ value: '', label: 'Not set' }, ...FOOD_TYPES].map((t) => (
                  <button type="button" key={t.value || 'none'} aria-pressed={field.value === t.value} onClick={() => field.onChange(t.value)}
                    className={`inline-flex items-center gap-1.5 rounded-lg border px-3 py-1.5 text-sm transition ${field.value === t.value ? 'border-[var(--brand)] bg-emerald-50 dark:bg-emerald-500/10 font-medium text-emerald-800 dark:text-emerald-300' : 'border-slate-200 dark:border-white/10 text-slate-600 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-white/5'}`}>
                    {t.value && <FoodTypeMark type={t.value} />}{t.label}
                  </button>
                ))}
              </div>
            </div>
          )} />
          <div className="grid gap-3 sm:grid-cols-3">
            <Pick form={form} name="stationId" label="Kitchen section" empty="From category routing" options={stations.map((s) => ({ value: s.id, label: s.name }))} />
            <Text form={form} name="prepMinutes" label="Prep time (min)" type="number" min="0" />
            <Text form={form} name="serveMinutes" label="Serve time (min)" type="number" min="0" hint="Pass to table after ready." />
          </div>
        </Section>
        <Section title="Stock">
          <div className="grid gap-3 sm:grid-cols-4">
            {!item && (
              <label className="block text-sm"><span className="mb-1 block font-medium text-slate-700 dark:text-slate-200">Item type</span>
                <select className={`${inputCls} border-slate-300 dark:border-white/15 bg-white dark:bg-[#151918]`} {...form.register('kind')}>
                  <option value="MENU_ITEM">Menu item</option><option value="INGREDIENT">Ingredient (not sold)</option><option value="GOODS">Packaged goods</option>
                </select>
              </label>
            )}
            <label className="block text-sm"><span className="mb-1 block font-medium text-slate-700 dark:text-slate-200">Unit</span>
              <select className={`${inputCls} border-slate-300 dark:border-white/15 bg-white dark:bg-[#151918]`} {...form.register('unit')}>{['each', 'plate', 'kg', 'g', 'l', 'ml', 'bottle', 'pack'].map((u) => <option key={u} value={u}>{u}</option>)}</select>
            </label>
            {tracked && <Text form={form} name="lowStock" label="Low-stock alert at" type="number" min="0" step="any" />}
            {tracked && !item && <Text form={form} name="openingStock" label="Opening stock" type="number" min="0" step="any" />}
          </div>
          <Controller control={form.control} name="trackStock" render={({ field }) => (
            <span className="flex items-center gap-2 text-sm"><Switch checked={!!field.value} onChange={field.onChange} label="Track stock" />Track stock (shows in Inventory; sales and recipes use it up)</span>
          )} />
        </Section>
        <Section title="Codes">
          <div className="grid gap-3 sm:grid-cols-3">
            <Text form={form} name="sku" label="SKU / item code" />
            <Text form={form} name="barcode" label="Barcode" />
            <Text form={form} name="shortCode" label="POS short code" />
          </div>
        </Section>
        <Section title="Display">
          <div className="flex gap-3">
            <div className="grid h-[62px] w-[62px] shrink-0 place-items-center overflow-hidden rounded-xl bg-slate-100 dark:bg-white/5 ring-1 ring-slate-200 dark:ring-white/10">{image && /^https?:\/\//.test(image) ? <img src={image} alt="" className="h-full w-full object-cover" /> : <span className="text-[10px] text-slate-400">No image</span>}</div>
            <Text form={form} name="imageUrl" label="Image URL" placeholder="https://…" className="flex-1" />
          </div>
          <label className="block text-sm"><span className="mb-1 block font-medium text-slate-700 dark:text-slate-200">Description</span><textarea rows={2} className={`${inputCls} border-slate-300 dark:border-white/15`} {...form.register('description')} /></label>
          <div className="flex flex-wrap gap-x-6 gap-y-2">
            {[['isAvailable', 'Available now'], ['isActive', 'Active (on menu and POS)'], ['isQuickKey', 'Quick key on POS']].map(([n, l]) => (
              <Controller key={n} control={form.control} name={n} render={({ field }) => (
                <span className="flex items-center gap-2 text-sm"><Switch checked={!!field.value} onChange={field.onChange} label={l} />{l}</span>
              )} />
            ))}
          </div>
        </Section>
        <ErrorText error={error} />
        <button type="submit" hidden />
      </form>
    </Modal>
  );
}
