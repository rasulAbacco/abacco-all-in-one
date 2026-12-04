import { useState } from 'react';
import { Button, ErrorText, Input, Modal, Select } from '../../../shared/ui/index.jsx';

const hhmm = (d) => `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`;
const ymd = (d) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
/** Local date + "HH:MM" → ISO; an end time before the start means the shift ends the next morning. */
export function shiftTimes(day, start, end) {
  const s = new Date(`${day}T${start}:00`);
  const e = new Date(`${day}T${end}:00`);
  if (e <= s) e.setDate(e.getDate() + 1);
  return { startsAt: s.toISOString(), endsAt: e.toISOString() };
}

/** Add or change one shift: who, day, start and end time, role on the shift. */
export function ShiftModal({ shift, staff, day, staffId, onClose, onSave, onCancelShift }) {
  const [f, setF] = useState(() => (shift
    ? { staffId: shift.staffId, day: ymd(new Date(shift.startsAt)), start: hhmm(new Date(shift.startsAt)), end: hhmm(new Date(shift.endsAt)), role: shift.role || '', note: shift.note || '' }
    : { staffId: staffId || staff[0]?.id || '', day, start: '09:00', end: '17:00', role: '', note: '' }));
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState(null);
  const set = (k) => (e) => setF({ ...f, [k]: e.target.value });
  const save = async () => {
    setBusy(true); setError(null);
    try { await onSave({ ...(shift ? {} : { staffId: f.staffId }), ...shiftTimes(f.day, f.start, f.end), role: f.role.trim() || undefined, note: f.note.trim() || undefined }); } catch (e) { setError(e); setBusy(false); }
  };
  return (
    <Modal open title={shift ? 'Change shift' : 'New shift'} onClose={onClose}
      footer={<>{shift && <Button variant="secondary" onClick={async () => { setBusy(true); try { await onCancelShift(); } catch (e) { setError(e); setBusy(false); } }}>Cancel shift</Button>}<Button variant="secondary" onClick={onClose}>Close</Button><Button loading={busy} disabled={!f.staffId || !f.day} onClick={save}>{shift ? 'Save shift' : 'Add shift'}</Button></>}>
      <div className="grid gap-3 sm:grid-cols-2">
        <Select label="Who" value={f.staffId} disabled={!!shift} onChange={set('staffId')} options={staff.map((s) => ({ value: s.id, label: s.name }))} />
        <Input label="Day" type="date" value={f.day} onChange={set('day')} />
        <Input label="Starts" type="time" value={f.start} onChange={set('start')} />
        <Input label="Ends" type="time" value={f.end} onChange={set('end')} hint="Earlier than the start = ends next day" />
        <Input label="Role on this shift (optional)" placeholder="e.g. Cashier lane 2" value={f.role} onChange={set('role')} />
        <Input label="Note (optional)" value={f.note} onChange={set('note')} />
      </div>
      <ErrorText error={error} />
    </Modal>
  );
}
export { ymd };
