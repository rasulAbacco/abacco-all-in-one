import { useRef, useState } from 'react';
import { api } from '../api/client.js';
import { Button, ErrorText, Input, Modal, Select } from '../ui/index.jsx';

/**
 * Manager override (PIN). Wrap a call with `run(fn)`: if the server answers 409 OVERRIDE_REQUIRED, a manager
 * picks their name and enters their PIN; the server issues a one-time X-Override-Token and the call is retried.
 */
export function useManagerOverride() {
  const [pending, setPending] = useState(null); // { error, resolve, reject }
  const run = async (fn) => {
    try { return await fn({}); } catch (err) {
      if (err.code !== 'OVERRIDE_REQUIRED') throw err;
      const token = await new Promise((resolve, reject) => setPending({ error: err, resolve, reject }));
      return fn({ 'X-Override-Token': token });
    }
  };
  const modal = pending && <OverrideModal pending={pending} onDone={() => setPending(null)} />;
  return { run, modal };
}

function OverrideModal({ pending, onDone }) {
  const [users, setUsers] = useState(null);
  const [form, setForm] = useState({ approverUserId: '', pin: '', reason: '' });
  const [error, setError] = useState(null);
  const loaded = useRef(false);
  if (!loaded.current) { loaded.current = true; api.get('/auth/pin/users').then((r) => { setUsers(r.data); setForm((f) => ({ ...f, approverUserId: r.data[0]?.id || '' })); }).catch(setError); }
  const perm = pending.error.details?.permission;
  const approve = async () => {
    setError(null);
    try {
      const req = await api.post('/overrides', { permission: perm, reason: form.reason || 'Approved at till', context: pending.error.details || {} });
      const ok = await api.post(`/overrides/${req.data.id}/approve`, { approverUserId: form.approverUserId, pin: form.pin });
      pending.resolve(ok.data.overrideToken); onDone();
    } catch (e) { setError(e); }
  };
  const cancel = () => { pending.reject(Object.assign(new Error('Manager approval was cancelled.'), { code: 'OVERRIDE_CANCELLED' })); onDone(); };
  return (
    <Modal open title="Manager approval needed" onClose={cancel} footer={<><Button variant="secondary" onClick={cancel}>Cancel</Button><Button onClick={approve} disabled={!form.pin || !form.approverUserId}>Approve</Button></>}>
      <p className="mb-3 text-sm text-slate-600 dark:text-slate-300">{pending.error.message} <span className="text-slate-400">({perm})</span></p>
      {users && !users.length && <p className="mb-2 text-sm text-amber-700 dark:text-amber-300">No manager has a PIN set yet. Set one under your profile.</p>}
      <div className="space-y-3">
        <Select label="Manager" value={form.approverUserId} onChange={(e) => setForm({ ...form, approverUserId: e.target.value })} options={(users || []).map((u) => ({ value: u.id, label: `${u.name} · ${u.role}` }))} />
        <Input label="PIN" type="password" inputMode="numeric" autoComplete="off" value={form.pin} onChange={(e) => setForm({ ...form, pin: e.target.value })} />
        <Input label="Reason" value={form.reason} onChange={(e) => setForm({ ...form, reason: e.target.value })} />
        <ErrorText error={error} />
      </div>
    </Modal>
  );
}
