import { useState } from 'react';
import { Button, Input, Modal, Select } from '../../../../../shared/ui/index.jsx';
import { orderingApi } from '../api/ordering.api.js';

/**
 * ID check for age-restricted items. Wrap a call with `run(fn)`: if the API answers ID_CHECK_REQUIRED, the
 * staff member checks the guest's ID; a passed check is recorded (linked to the bill) and the call is retried.
 * A failed check is recorded too and the call is not retried.
 */
export function useIdCheck() {
  const [pending, setPending] = useState(null); // { minAge, orderId, resolve, reject }
  // orderId: the saved bill to link the check to. Leave it out for a pay-first sale (the bill does not exist
  // yet; the API links a check by the same staff member from the last few minutes).
  const run = async (fn, { orderId } = {}) => {
    try { return await fn(); } catch (err) {
      if (err.code !== 'ID_CHECK_REQUIRED') throw err;
      await new Promise((resolve, reject) => setPending({ minAge: err.details?.minAge || 21, orderId, resolve, reject }));
      return fn();
    }
  };
  const modal = pending && <IdCheckModal pending={pending} onDone={() => setPending(null)} />;
  return { run, modal };
}

function IdCheckModal({ pending, onDone }) {
  const [method, setMethod] = useState('visual');
  const [birthYear, setBirthYear] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState(null);
  const now = new Date().getFullYear();
  const year = /^\d{4}$/.test(birthYear) && Number(birthYear) >= 1900 && Number(birthYear) <= now ? Number(birthYear) : null;
  const age = year ? now - year : null;
  const tooYoung = age !== null && age < pending.minAge;
  const record = async (passed) => {
    setBusy(true); setError(null);
    try {
      await orderingApi.idCheck({ orderId: pending.orderId || undefined, method, birthYear: year || undefined, passed });
      onDone();
      if (passed) pending.resolve(); else pending.reject(Object.assign(new Error('ID check failed: restricted items were not added.'), { code: 'ID_CHECK_FAILED' }));
    } catch (e) { setError(e); } finally { setBusy(false); }
  };
  const cancel = () => { onDone(); pending.reject(Object.assign(new Error('ID check cancelled.'), { code: 'ID_CHECK_CANCELLED' })); };
  return (
    <Modal open title={`Check ID · ${pending.minAge}+`} onClose={cancel} footer={<><Button variant="danger" loading={busy} onClick={() => record(false)}>Refuse</Button><Button loading={busy} disabled={!year || tooYoung} onClick={() => record(true)}>ID OK</Button></>}>
      <div className="grid gap-3">
        <p className="text-sm text-slate-600 dark:text-slate-300">This order has items for guests aged {pending.minAge} or older. Check a photo ID.</p>
        <Select label="How" value={method} onChange={(e) => setMethod(e.target.value)} options={[{ value: 'visual', label: 'Looked at ID' }, { value: 'scan', label: 'Scanned ID' }, { value: 'manual', label: 'Entered manually' }]} />
        <Input label="Birth year" inputMode="numeric" maxLength={4} value={birthYear} onChange={(e) => setBirthYear(e.target.value.replace(/\D/g, ''))} hint={age !== null ? `Age ${age}` : 'Four digits, e.g. 1990'} error={tooYoung ? `Under ${pending.minAge}: refuse the sale.` : undefined} />
        {error && <p className="text-sm text-red-600 dark:text-red-400">{error.message}</p>}
      </div>
    </Modal>
  );
}
