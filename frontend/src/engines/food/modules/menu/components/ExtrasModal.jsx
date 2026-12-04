import { useState } from 'react';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { useQuery } from '@tanstack/react-query';
import { LuPlus } from 'react-icons/lu';
import { Button, ErrorText, Modal, Spinner } from '../../../../../shared/ui/index.jsx';
import { money } from '../../../../../shared/utils/format.js';
import { menuApi } from '../api/menu.api.js';
import { useMenuMutation, useModifierGroups } from '../hooks/useMenu.js';
import { extrasGroupSchema, parseOptions } from '../validation/menuItem.schema.js';

const rule = (g) => (g.minSelect > 0 ? `Required, pick ${g.minSelect === g.maxSelect ? g.minSelect : `${g.minSelect} to ${g.maxSelect}`}` : `Optional, up to ${g.maxSelect}`);

function NewGroupForm({ onCreated, onCancel }) {
  const form = useForm({ resolver: zodResolver(extrasGroupSchema), defaultValues: { name: '', minSelect: 0, maxSelect: 1, options: '' } });
  const create = useMenuMutation(menuApi.createModifierGroup, { onSuccess: (r) => onCreated(r.data || r) });
  const e = form.formState.errors;
  const submit = form.handleSubmit((v) => create.mutate({ name: v.name, minSelect: v.minSelect, maxSelect: v.maxSelect, isActive: true, modifiers: parseOptions(v.options) }));
  const cls = 'w-full rounded-xl border border-slate-300 dark:border-white/15 px-3 py-2 text-sm outline-none focus:ring-2 focus:ring-[var(--brand)]';
  return (
    <div className="grid gap-2 rounded-xl border border-emerald-600/20 bg-emerald-50/40 dark:bg-emerald-500/10 p-3">
      <div className="grid grid-cols-[1fr_80px_80px] gap-2">
        <label className="text-xs font-medium text-slate-600 dark:text-slate-300">Group name<input className={cls} placeholder="Biryani sides" {...form.register('name')} /></label>
        <label className="text-xs font-medium text-slate-600 dark:text-slate-300">Min<input type="number" min="0" className={cls} {...form.register('minSelect')} /></label>
        <label className="text-xs font-medium text-slate-600 dark:text-slate-300">Max<input type="number" min="1" className={cls} {...form.register('maxSelect')} /></label>
      </div>
      <label className="text-xs font-medium text-slate-600 dark:text-slate-300">Options, one per line as “Name, price”<textarea rows={3} className={cls} placeholder={'Raita, 40\nSalan, 40\nNo onion'} {...form.register('options')} /></label>
      {(e.name || e.maxSelect || e.options) && <p className="text-xs text-red-600 dark:text-red-400">{(e.name || e.maxSelect || e.options).message}</p>}
      <ErrorText error={create.error} />
      <div className="flex justify-end gap-2"><Button size="sm" variant="ghost" onClick={onCancel}>Cancel</Button><Button size="sm" loading={create.isPending} onClick={submit}>Create group</Button></div>
    </div>
  );
}

/** Modifiers and add-ons on one item: tick the groups it offers, or create a new group. */
export function ExtrasModal({ item, currency, onClose }) {
  const detail = useQuery({ queryKey: ['catalog', 'products', 'detail', item.id], queryFn: () => menuApi.item(item.id) });
  const groups = useModifierGroups();
  const [picked, setPicked] = useState(null);
  const [adding, setAdding] = useState(false);
  const save = useMenuMutation(menuApi.updateItem, { onSuccess: onClose });
  const current = picked ?? (detail.data ? detail.data.modifierGroups.map((m) => m.group?.id || m.groupId) : null);
  const toggle = (id) => setPicked((current || []).includes(id) ? current.filter((x) => x !== id) : [...(current || []), id]);
  const loading = detail.isLoading || groups.isLoading;
  return (
    <Modal open wide title={`Extras · ${item.name}`} onClose={onClose}
      footer={<><Button variant="secondary" onClick={onClose}>Cancel</Button><Button loading={save.isPending} disabled={loading || !current} onClick={() => save.mutate({ id: item.id, modifierGroupIds: current, version: detail.data.version })}>Save extras</Button></>}>
      <p className="mb-3 text-sm text-slate-500 dark:text-slate-400">Modifier and add-on groups the POS asks for when this item is rung up.</p>
      {loading ? <Spinner /> : (
        <div className="grid gap-2">
          {(groups.data || []).filter((g) => g.isActive || current?.includes(g.id)).map((g) => {
            const on = current?.includes(g.id);
            return (
              <label key={g.id} className={`flex cursor-pointer gap-3 rounded-xl border p-3 transition ${on ? 'border-[var(--brand)] bg-emerald-50/50 dark:bg-emerald-500/10' : 'border-slate-200 dark:border-white/10 hover:bg-slate-50 dark:hover:bg-white/5'}`}>
                <input type="checkbox" className="mt-0.5 h-4 w-4 accent-[var(--brand)]" checked={!!on} onChange={() => toggle(g.id)} />
                <span className="min-w-0 flex-1">
                  <span className="flex items-baseline justify-between gap-2"><span className="font-medium text-slate-900 dark:text-slate-100">{g.name}</span><span className="shrink-0 text-xs text-slate-500 dark:text-slate-400">{rule(g)}</span></span>
                  <span className="mt-1 flex flex-wrap gap-1">{g.modifiers.filter((m) => m.isActive !== false).map((m) => <span key={m.id} className="rounded-md bg-slate-100 dark:bg-white/5 px-1.5 py-0.5 text-[11px] text-slate-600 dark:text-slate-300">{m.name}{Number(m.priceCents) ? ` +${money(m.priceCents, currency)}` : ''}</span>)}</span>
                </span>
              </label>
            );
          })}
          {!groups.data?.length && !adding && <p className="rounded-xl border border-dashed p-4 text-center text-sm text-slate-500 dark:text-slate-400">No modifier or add-on groups yet.</p>}
          {adding
            ? <NewGroupForm onCancel={() => setAdding(false)} onCreated={(g) => { setAdding(false); setPicked([...(current || []), g.id]); }} />
            : <button type="button" onClick={() => setAdding(true)} className="inline-flex items-center gap-1.5 justify-self-start rounded-lg px-2 py-1.5 text-sm font-medium text-emerald-700 dark:text-emerald-300 hover:bg-emerald-50 dark:hover:bg-emerald-500/10"><LuPlus className="h-4 w-4" aria-hidden />New add-on group</button>}
          <ErrorText error={detail.error || groups.error || save.error} />
        </div>
      )}
    </Modal>
  );
}
