import { useState } from 'react';
import { Button, ErrorText, Input, Modal } from '../../../../../shared/ui/index.jsx';
import { money } from '../../../../../shared/utils/format.js';
import { reservationsApi } from '../api/reservations.api.js';
import { useBookingMutation } from '../hooks/useReservations.js';

const NEXT = { NONE: ['REQUESTED', 'PAID'], REQUESTED: ['PAID', 'NONE'], PAID: ['APPLIED', 'REFUNDED', 'FORFEITED'] };
const LABEL = { REQUESTED: 'Mark requested', PAID: 'Mark paid', NONE: 'No deposit', APPLIED: 'Applied to bill', REFUNDED: 'Refunded', FORFEITED: 'Kept (no-show)' };

/** Deposit tracking for a booking (deposits are taken by card or payment link outside the bill). */
export function DepositDialog({ reservation, currency, onClose }) {
  const [amount, setAmount] = useState(String(Number(reservation.depositCents) / 100 || ''));
  const [reference, setReference] = useState(reservation.depositRef || '');
  const save = useBookingMutation(reservationsApi.setDeposit, { onSuccess: onClose });
  const next = NEXT[reservation.depositStatus] || [];
  return (
    <Modal open title={`Deposit · ${reservation.guestName}`} onClose={onClose}>
      <p className="mb-3 text-sm text-slate-600 dark:text-slate-300">Status: <b>{reservation.depositStatus.toLowerCase()}</b>{Number(reservation.depositCents) ? ` · ${money(reservation.depositCents, currency)}` : ''}</p>
      {['NONE', 'REQUESTED'].includes(reservation.depositStatus) && <div className="mb-3 grid grid-cols-2 gap-2"><Input label="Amount" inputMode="decimal" value={amount} onChange={(e) => setAmount(e.target.value)} /><Input label="Reference" value={reference} onChange={(e) => setReference(e.target.value)} placeholder="Card / link ref" /></div>}
      <div className="flex flex-wrap gap-2">
        {next.map((s) => <Button key={s} variant={s === 'PAID' ? 'primary' : 'secondary'} disabled={s === 'FORFEITED' && !['NO_SHOW', 'CANCELLED'].includes(reservation.status)} loading={save.isPending}
          onClick={() => save.mutate({ id: reservation.id, status: s, ...(['PAID', 'REQUESTED'].includes(s) ? { amountCents: Math.round(Number(amount || 0) * 100) } : {}), ...(reference ? { reference } : {}) })}>{LABEL[s]}</Button>)}
        {!next.length && <p className="text-sm text-slate-500 dark:text-slate-400">This deposit is closed.</p>}
      </div>
      <div className="mt-3"><ErrorText error={save.error} /></div>
    </Modal>
  );
}
