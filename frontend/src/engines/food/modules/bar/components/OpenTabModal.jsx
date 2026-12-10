import { useState } from 'react';
import { Button, ErrorText, Input, Modal } from '../../../../../shared/ui/index.jsx';
import { toCentsInput } from '../../../../../shared/utils/format.js';

/**
 * Open (or edit) a tab: the name to shout, the last 4 digits of the card held behind the bar (never the full
 * number), and an optional limit (e.g. what the card was pre-authorised for). Past the limit a manager approves.
 */
export function OpenTabModal({ open, initial, busy, error, onClose, onSave, editing = false }) {
  const [name, setName] = useState(initial?.name || '');
  const [card, setCard] = useState(initial?.cardOnFile || '');
  const [limit, setLimit] = useState(initial?.limitCents ? String(initial.limitCents / 100) : '');
  if (!open) return null;
  const cardOk = !card || /^\d{4}$/.test(card);
  const save = () => onSave({ name: name.trim(), cardLast4: card || (editing ? null : undefined), limitCents: limit ? toCentsInput(limit) : (editing ? 0 : undefined) });
  return (
    <Modal open title={editing ? 'Edit tab' : 'Open a tab'} onClose={onClose} footer={<><Button variant="secondary" onClick={onClose}>Cancel</Button><Button loading={busy} disabled={!name.trim() || !cardOk} onClick={save}>{editing ? 'Save' : 'Open tab'}</Button></>}>
      <div className="grid gap-3">
        <Input label="Name on the tab" autoFocus maxLength={60} placeholder="e.g. Sam, blue jacket" value={name} onChange={(e) => setName(e.target.value)} />
        <Input label="Card held (last 4 digits)" inputMode="numeric" maxLength={4} placeholder="Optional" value={card} onChange={(e) => setCard(e.target.value.replace(/\D/g, ''))} error={cardOk ? undefined : 'Four digits'} hint="Only the last four digits are kept." />
        <Input label="Tab limit" inputMode="decimal" placeholder="No limit" value={limit} onChange={(e) => setLimit(e.target.value)} hint="Going past it needs a manager's PIN." />
        <ErrorText error={error} />
      </div>
    </Modal>
  );
}
