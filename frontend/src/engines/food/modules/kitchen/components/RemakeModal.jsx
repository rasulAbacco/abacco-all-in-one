import { useState } from 'react';
import { Button, ErrorText, Modal } from '../../../../../shared/ui/index.jsx';

const REASONS = ['Spilled', 'Wrong drink', 'Wrong milk / options', 'Too cold', 'Quality'];

/** Remake one or more items of a ticket: a new RUSH ticket goes to the top of the screen; the bill does not change. */
export function RemakeModal({ ticket, busy, error, onClose, onSubmit }) {
  const live = ticket.items.filter((i) => i.status !== 'CANCELLED');
  const [ids, setIds] = useState(live.length === 1 ? [live[0].id] : []);
  const [reason, setReason] = useState('');
  const toggle = (id) => setIds((x) => (x.includes(id) ? x.filter((y) => y !== id) : [...x, id]));
  return (
    <Modal open title={`Remake · ${ticket.number}`} onClose={onClose} footer={<Button loading={busy} disabled={!ids.length} onClick={() => onSubmit({ itemIds: ids, reason: reason.trim() || undefined })}>Remake {ids.length || ''}</Button>}>
      <fieldset className="mb-3"><legend className="mb-1 text-sm font-medium">Items</legend>
        <div className="grid gap-1">{live.map((i) => (
          <label key={i.id} className="flex items-center gap-2 rounded-lg border border-slate-200 px-2 py-1.5 text-sm dark:border-white/10">
            <input type="checkbox" checked={ids.includes(i.id)} onChange={() => toggle(i.id)} />
            <span><b>{Number(i.quantity)}×</b> {i.name}{i.modifiers?.length ? <span className="text-xs text-slate-500"> + {i.modifiers.join(', ')}</span> : null}</span>
          </label>
        ))}</div>
      </fieldset>
      <fieldset><legend className="mb-1 text-sm font-medium">Reason</legend>
        <div className="mb-2 flex flex-wrap gap-1.5">{REASONS.map((r) => <button key={r} type="button" aria-pressed={reason === r} className={`rounded-full border px-2.5 py-1 text-xs ${reason === r ? 'border-[var(--brand,#0f172a)] bg-slate-900 text-white dark:bg-white dark:text-slate-900' : 'border-slate-300 dark:border-white/15'}`} onClick={() => setReason(r)}>{r}</button>)}</div>
        <input aria-label="Reason" maxLength={120} className="h-9 w-full rounded-lg border border-slate-200 px-2 text-sm dark:border-white/10 dark:bg-white/5" placeholder="Or type a reason" value={reason} onChange={(e) => setReason(e.target.value)} />
      </fieldset>
      <ErrorText error={error} />
    </Modal>
  );
}
