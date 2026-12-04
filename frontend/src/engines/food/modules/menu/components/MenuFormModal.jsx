import { Controller, useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { Button, ErrorText, Modal } from '../../../../../shared/ui/index.jsx';
import { CheckboxField, Field } from '../../../../../shared/components/Field.jsx';
import { menuFormSchema } from '../validation/menu.schema.js';
import { DAYS, toHHMM, toMinutes } from '../utils/time.js';

const toggle = (arr, v) => (arr.includes(v) ? arr.filter((x) => x !== v) : [...arr, v]);

/** Daypart menu: name, hours (may cross midnight), days and the categories it shows. */
export function MenuFormModal({ menu, categories, busy, error, onClose, onSave }) {
  const form = useForm({ resolver: zodResolver(menuFormSchema), defaultValues: menu
    ? { name: menu.name, start: toHHMM(menu.startMinute), end: toHHMM(menu.endMinute), days: menu.days, categoryIds: menu.categoryIds, isActive: menu.isActive }
    : { name: '', start: '07:00', end: '11:00', days: [0, 1, 2, 3, 4, 5, 6], categoryIds: [], isActive: true } });
  const errs = form.formState.errors;
  const submit = form.handleSubmit((v) => onSave({ name: v.name, startMinute: toMinutes(v.start), endMinute: toMinutes(v.end), days: v.days, categoryIds: v.categoryIds, isActive: v.isActive }));
  return (
    <Modal open wide title={menu ? `Edit ${menu.name}` : 'New menu'} onClose={onClose} footer={<Button loading={busy} onClick={submit}>Save menu</Button>}>
      <div className="grid gap-3">
        <Field form={form} name="name" label="Name" placeholder="Breakfast" />
        <div className="grid grid-cols-2 gap-3"><Field form={form} name="start" label="From" type="time" /><Field form={form} name="end" label="Until" type="time" hint="Can end after midnight." /></div>
        <Controller control={form.control} name="days" render={({ field }) => (
          <div><span className="mb-1 block text-sm font-medium">Days</span><div className="flex flex-wrap gap-1">{DAYS.map((d, i) => <button type="button" key={d} aria-pressed={field.value.includes(i)} className={`rounded px-2 py-1 text-sm ${field.value.includes(i) ? 'bg-slate-900 text-white dark:bg-white dark:text-slate-900' : 'bg-slate-100 dark:bg-white/5'}`} onClick={() => field.onChange(toggle(field.value, i))}>{d}</button>)}</div>{errs.days && <p className="text-xs text-red-600 dark:text-red-400">{errs.days.message}</p>}</div>
        )} />
        <Controller control={form.control} name="categoryIds" render={({ field }) => (
          <div><span className="mb-1 block text-sm font-medium">Categories on this menu</span>
            <div className="grid max-h-48 grid-cols-2 gap-1 overflow-y-auto rounded-xl border p-2">{categories.map((c) => <label key={c.id} className="flex items-center gap-2 text-sm"><input type="checkbox" checked={field.value.includes(c.id)} onChange={() => field.onChange(toggle(field.value, c.id))} />{c.name}</label>)}</div>
            {errs.categoryIds && <p className="text-xs text-red-600 dark:text-red-400">{errs.categoryIds.message}</p>}
            <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">Categories that are on no menu are always orderable.</p></div>
        )} />
        <CheckboxField form={form} name="isActive" label="Active" />
        <ErrorText error={error} />
      </div>
    </Modal>
  );
}
