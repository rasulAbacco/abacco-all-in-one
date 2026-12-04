import { useState } from 'react';
import { Button, ErrorText, Modal } from '../../../shared/ui/index.jsx';

/** Asks for a short reason (cancel) or an optional note (close) before a status change. */
export function ReasonModal({ title, label, hint, confirmLabel, required, danger, busy, error, onClose, onConfirm }) {
  const [text, setText] = useState('');
  const short = required && text.trim().length < 2;
  return (
    <Modal open title={title} onClose={onClose}
      footer={<><Button variant="secondary" onClick={onClose}>Back</Button><Button variant={danger ? 'danger' : 'primary'} loading={busy} disabled={short} onClick={() => onConfirm(text.trim())}>{confirmLabel}</Button></>}>
      <div className="grid gap-3">
        {hint && <p className="text-sm text-slate-600 dark:text-slate-300">{hint}</p>}
        <label className="block text-sm"><span className="mb-1 block font-medium text-slate-700 dark:text-slate-200">{label}</span>
          <textarea rows={2} maxLength={300} value={text} onChange={(e) => setText(e.target.value)} className="w-full rounded-xl border border-slate-300 dark:border-white/15 px-3 py-2 text-sm outline-none focus:ring-2 focus:ring-[var(--brand)]" />
        </label>
        <ErrorText error={error} />
      </div>
    </Modal>
  );
}
