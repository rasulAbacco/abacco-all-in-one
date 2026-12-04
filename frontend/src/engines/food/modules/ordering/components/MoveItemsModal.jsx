import { useState } from 'react';
import { useMutation, useQuery } from '@tanstack/react-query';
import { Button, ErrorText, Modal, Select, Spinner } from '../../../../../shared/ui/index.jsx';
import { money } from '../../../../../shared/utils/format.js';
import { orderingApi } from '../api/ordering.api.js';
import { useOrder } from '../hooks/useRestaurantOrder.js';
import { moveItemsSchema } from '../validation/ordering.schema.js';

/**
 * Move KOT / items: pick whole kitchen tickets (KOT chips) or single items, then the table they go to.
 * A running table's bill takes them; a free table gets a new bill. Kitchen tickets follow on the server.
 */
export function MoveItemsModal({ orderId, table, tables, currency, onClose, onMoved }) {
  const order = useOrder(orderId);
  const kots = useQuery({ queryKey: ['food', 'kots', orderId], queryFn: () => orderingApi.findKots({ orderId }), enabled: !!orderId });
  const [picked, setPicked] = useState([]);
  const [toTableId, setToTableId] = useState('');
  const [invalid, setInvalid] = useState(null);
  const lines = (order.data?.lines || []).filter((l) => l.status === 'ACTIVE');
  const liveIds = new Set(lines.map((l) => l.id));
  const tickets = (kots.data || []).map((k) => ({ ...k, lineIds: k.items.filter((i) => i.status !== 'CANCELLED' && liveIds.has(i.orderLineId)).map((i) => i.orderLineId) })).filter((k) => k.lineIds.length);
  const toggle = (id) => setPicked((p) => (p.includes(id) ? p.filter((x) => x !== id) : [...p, id]));
  const toggleKot = (k) => setPicked((p) => (k.lineIds.every((id) => p.includes(id)) ? p.filter((id) => !k.lineIds.includes(id)) : [...new Set([...p, ...k.lineIds])]));
  const targets = tables.filter((t) => t.id !== table?.id && (t.order ? true : t.status === 'FREE'));
  const all = picked.length > 0 && picked.length === lines.length;
  const move = useMutation({ mutationFn: (v) => orderingApi.moveItems({ id: orderId, ...v }), onSuccess: (r) => onMoved(r) });
  const submit = () => {
    const v = moveItemsSchema.safeParse({ toTableId, lineIds: picked });
    if (!v.success) { setInvalid(new Error(v.error.issues[0].message)); return; }
    setInvalid(null); move.mutate(v.data);
  };
  return (
    <Modal open wide title={`Move KOT / items${table ? ` from table ${table.name}` : ''}`} onClose={onClose}
      footer={<><Button variant="secondary" onClick={onClose}>Cancel</Button><Button disabled={all} loading={move.isPending} onClick={submit}>Move {picked.length || ''} item{picked.length === 1 ? '' : 's'}</Button></>}>
      {order.isLoading ? <Spinner /> : (
        <div className="space-y-4">
          {tickets.length > 0 && (
            <div>
              <div className="mb-1.5 text-xs font-semibold uppercase tracking-wide text-slate-500 dark:text-slate-400">Whole KOT</div>
              <div className="flex flex-wrap gap-2">
                {tickets.map((k) => {
                  const on = k.lineIds.every((id) => picked.includes(id));
                  return <button type="button" key={k.id} aria-pressed={on} onClick={() => toggleKot(k)} className={`rounded-lg border px-2.5 py-1.5 text-left text-xs ${on ? 'border-[var(--brand)] bg-[var(--brand)]/10' : 'border-slate-200 dark:border-white/10 hover:bg-slate-50 dark:hover:bg-white/5'}`}><span className="font-mono font-bold">{k.number}</span><span className="ml-1.5 text-slate-500 dark:text-slate-400">{k.stationName || 'Kitchen'} · {k.lineIds.length} item{k.lineIds.length === 1 ? '' : 's'}</span></button>;
                })}
              </div>
            </div>
          )}
          <div>
            <div className="mb-1.5 text-xs font-semibold uppercase tracking-wide text-slate-500 dark:text-slate-400">Items</div>
            <ul className="max-h-64 divide-y overflow-y-auto rounded-lg border text-sm">
              {lines.map((l) => (
                <li key={l.id}><label className="flex cursor-pointer items-center gap-3 px-3 py-2 hover:bg-slate-50 dark:hover:bg-white/5">
                  <input type="checkbox" checked={picked.includes(l.id)} onChange={() => toggle(l.id)} />
                  <span className="flex-1">{Number(l.quantity)} × {l.name}{!l.sentAt && <span className="ml-1.5 rounded bg-orange-100 dark:bg-orange-500/15 px-1 text-[10px] text-orange-700 dark:text-orange-300">held</span>}{l.seat ? <span className="ml-1.5 text-xs text-slate-500 dark:text-slate-400">seat {l.seat}</span> : null}</span>
                  <span className="tabular-nums text-slate-600 dark:text-slate-300">{money(l.totalCents, currency)}</span>
                </label></li>
              ))}
            </ul>
          </div>
          <Select label="Move to table" value={toTableId} onChange={(e) => setToTableId(e.target.value)}
            options={[{ value: '', label: 'Choose a table…' }, ...targets.map((t) => ({ value: t.id, label: `${t.name}${t.areaName ? ` · ${t.areaName}` : ''} — ${t.order ? `running ${money(t.order.totalCents, currency)}` : 'free (new bill)'}` }))]} />
          {all && <p className="rounded-lg bg-amber-50 dark:bg-amber-500/10 px-3 py-2 text-sm text-amber-800 dark:text-amber-300">That is every item on this bill. Use the table actions (eye button) to move the whole table instead.</p>}
          <ErrorText error={invalid || move.error || kots.error} />
        </div>
      )}
    </Modal>
  );
}
