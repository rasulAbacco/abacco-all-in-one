import { Controller, useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { Button, ErrorText, Modal } from '../../../../../shared/ui/index.jsx';
import { Field } from '../../../../../shared/components/Field.jsx';
import { ALLERGENS, DIET_TAGS, nutritionSchema } from '../validation/menu.schema.js';

const Chips = ({ options, value, onChange }) => (
  <div className="flex flex-wrap gap-1">{options.map((o) => { const on = value.includes(o); return <button type="button" key={o} aria-pressed={on} className={`rounded-full px-2 py-1 text-xs ${on ? 'bg-slate-900 text-white dark:bg-white dark:text-slate-900' : 'bg-slate-100 dark:bg-white/5'}`} onClick={() => onChange(on ? value.filter((x) => x !== o) : [...value, o])}>{o}</button>; })}</div>
);

/** Calories, diet tags and allergens shown on the POS and printed on menus. */
export function NutritionModal({ product, busy, error, onClose, onSave }) {
  const a = product.attributes || {};
  const form = useForm({ resolver: zodResolver(nutritionSchema), defaultValues: { calories: a.calories ?? '', dietTags: a.dietTags || [], allergens: a.allergens || [] } });
  return (
    <Modal open title={`Nutrition & allergens · ${product.name}`} onClose={onClose} footer={<Button loading={busy} onClick={form.handleSubmit((v) => onSave({ calories: v.calories === '' ? null : v.calories, dietTags: v.dietTags, allergens: v.allergens }))}>Save</Button>}>
      <div className="grid gap-3">
        <Field form={form} name="calories" label="Calories (kcal)" type="number" min="0" />
        <div><span className="mb-1 block text-sm font-medium">Diet tags</span><Controller control={form.control} name="dietTags" render={({ field }) => <Chips options={DIET_TAGS} value={field.value} onChange={field.onChange} />} /></div>
        <div><span className="mb-1 block text-sm font-medium">Allergens</span><Controller control={form.control} name="allergens" render={({ field }) => <Chips options={ALLERGENS} value={field.value} onChange={field.onChange} />} /></div>
        <ErrorText error={error} />
      </div>
    </Modal>
  );
}
