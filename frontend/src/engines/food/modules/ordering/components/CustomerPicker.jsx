import { useEffect, useState } from 'react';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { useMutation, useQuery } from '@tanstack/react-query';
import { Button, ErrorText, Modal } from '../../../../../shared/ui/index.jsx';
import { Icon } from '../../../../../shared/ui/icons.jsx';
import { Field } from '../../../../../shared/components/Field.jsx';
import { orderingApi } from '../api/ordering.api.js';
import { quickCustomerSchema } from '../validation/ordering.schema.js';

const looksLikePhone = (q) => /^[+\d\s()-]{3,}$/.test(q.trim());

function NewCustomerModal({ initial, onClose, onCreated }) {
  const form = useForm({ resolver: zodResolver(quickCustomerSchema), defaultValues: initial });
  const create = useMutation({ mutationFn: (v) => orderingApi.createCustomer({ name: v.name.trim(), phone: v.phone?.trim() || null }), onSuccess: onCreated });
  return (
    <Modal open title="New customer" onClose={onClose} footer={<Button loading={create.isPending} onClick={form.handleSubmit((v) => create.mutate(v))}>Save and use</Button>}>
      <div className="space-y-3">
        <Field form={form} name="name" label="Name" autoComplete="off" />
        <Field form={form} name="phone" label="Mobile number" inputMode="tel" autoComplete="off" />
        <ErrorText error={create.error} />
      </div>
    </Modal>
  );
}

/**
 * Customer on the ticket: search by mobile number or name, pick one, or quick-add a new one.
 * The caller decides what picking means (set it on the open bill, or keep it for the bill about to be created).
 */
export function CustomerPicker({ customer, onPick, onClear, busy, canCreate }) {
  const [q, setQ] = useState('');
  const [term, setTerm] = useState('');
  const [adding, setAdding] = useState(false);
  useEffect(() => { const t = setTimeout(() => setTerm(q.trim()), 250); return () => clearTimeout(t); }, [q]);
  const results = useQuery({ queryKey: ['customers', 'pos', term], queryFn: () => orderingApi.customers(term), enabled: term.length >= 2, staleTime: 30_000 });
  const pick = (c) => { setQ(''); setTerm(''); onPick({ id: c.id, name: c.name, phone: c.phone || null }); };

  if (customer) {
    return (
      <div className="flex h-8 items-center gap-2 rounded-lg border border-slate-200 bg-slate-50 px-2 text-[13px] dark:border-white/10 dark:bg-white/5">
        <Icon name="user" className="h-4 w-4 text-[var(--brand)]" />
        <span className="min-w-0 flex-1 truncate"><b className="font-semibold">{customer.name || 'Guest'}</b>{customer.phone && <span className="ml-1.5 text-xs text-slate-500 dark:text-slate-400">{customer.phone}</span>}</span>
        <button type="button" disabled={busy} className="grid h-6 w-6 place-items-center rounded text-slate-400 hover:bg-slate-200 hover:text-slate-700 dark:hover:text-slate-200 disabled:opacity-40 dark:hover:bg-white/10" aria-label="Remove customer" onClick={onClear}><Icon name="x" className="h-3.5 w-3.5" /></button>
      </div>
    );
  }
  const rows = term.length >= 2 ? results.data || [] : [];
  return (
    <div className="relative flex gap-1.5">
      <label className="relative min-w-0 flex-1">
        <Icon name="search" className="pointer-events-none absolute left-2 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-slate-400" />
        <input aria-label="Find customer" className="h-8 w-full rounded-lg border border-slate-200 bg-slate-50 pl-7 pr-2 text-[13px] outline-none focus:border-[var(--brand)] focus:bg-white dark:focus:bg-[#151918] dark:border-white/10 dark:bg-white/5" placeholder="Mobile number or name" value={q} onChange={(e) => setQ(e.target.value)} disabled={busy} />
      </label>
      {canCreate && <button type="button" className="inline-flex h-8 shrink-0 items-center gap-1 rounded-lg px-2 text-xs font-semibold text-[var(--brand)] hover:bg-[var(--brand)]/10" onClick={() => setAdding(true)}><Icon name="plus" className="h-3.5 w-3.5" />New</button>}
      {term.length >= 2 && (
        <ul className="absolute left-0 right-0 top-9 z-20 max-h-56 overflow-y-auto rounded-lg border border-slate-200 bg-white py-1 text-[13px] shadow-lg dark:border-white/10 dark:bg-[#1c2120]" role="listbox" aria-label="Customers">
          {rows.map((c) => (
            <li key={c.id}><button type="button" role="option" aria-selected="false" className="flex w-full items-center justify-between gap-2 px-3 py-1.5 text-left hover:bg-slate-50 dark:hover:bg-white/5" onClick={() => pick(c)}><span className="truncate font-medium">{c.name}</span><span className="shrink-0 text-xs text-slate-500 dark:text-slate-400">{c.phone || ''}</span></button></li>
          ))}
          {results.isFetching && !rows.length && <li className="px-3 py-1.5 text-xs text-slate-400">Searching…</li>}
          {!results.isFetching && !rows.length && <li className="px-3 py-1.5 text-xs text-slate-500 dark:text-slate-400">No customer found.{canCreate && <button type="button" className="ml-1 font-semibold text-[var(--brand)] hover:underline" onClick={() => setAdding(true)}>Add “{term}”</button>}</li>}
        </ul>
      )}
      {adding && <NewCustomerModal initial={looksLikePhone(q) ? { name: '', phone: q.trim() } : { name: q.trim(), phone: '' }} onClose={() => setAdding(false)} onCreated={(c) => { setAdding(false); pick(c); }} />}
    </div>
  );
}
