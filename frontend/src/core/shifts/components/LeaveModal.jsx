import { useState } from 'react';
import { Button, ErrorText, Input, Modal, Select } from '../../../shared/ui/index.jsx';

const TYPES = [['vacation', 'Vacation'], ['sick', 'Sick'], ['personal', 'Personal'], ['unpaid', 'Unpaid'], ['other', 'Other']];
export const LEAVE_TYPE = Object.fromEntries(TYPES);

/** Ask for time off; a manager can also enter it for someone else. */
export function LeaveModal({ staff, canForOthers, onClose, onSave }) {
  const today = new Date().toISOString().slice(0, 10);
  const [f, setF] = useState({ staffId: '', type: 'vacation', startsOn: today, endsOn: today, reason: '' });
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState(null);
  const set = (k) => (e) => setF({ ...f, [k]: e.target.value });
  const save = async () => {
    setBusy(true); setError(null);
    try { await onSave({ ...(f.staffId ? { staffId: f.staffId } : {}), type: f.type, startsOn: f.startsOn, endsOn: f.endsOn, reason: f.reason.trim() || undefined }); } catch (e) { setError(e); setBusy(false); }
  };
  return (
    <Modal open title="Request time off" onClose={onClose} footer={<><Button variant="secondary" onClick={onClose}>Cancel</Button><Button loading={busy} onClick={save}>Send request</Button></>}>
      <div className="grid gap-3 sm:grid-cols-2">
        {canForOthers && <Select label="For" value={f.staffId} onChange={set('staffId')} options={[{ value: '', label: 'Me' }, ...staff.map((s) => ({ value: s.id, label: s.name }))]} />}
        <Select label="Type" value={f.type} onChange={set('type')} options={TYPES.map(([value, label]) => ({ value, label }))} />
        <Input label="First day" type="date" value={f.startsOn} onChange={set('startsOn')} />
        <Input label="Last day" type="date" value={f.endsOn} onChange={set('endsOn')} />
        <div className="sm:col-span-2"><Input label="Reason (optional)" value={f.reason} onChange={set('reason')} /></div>
      </div>
      <ErrorText error={error} />
    </Modal>
  );
}
