import { useState } from 'react';
import { Button, Modal } from '../../../../../shared/ui/index.jsx';
import { money, toCentsInput } from '../../../../../shared/utils/format.js';
import { tipChoices } from '../utils/tip.js';

/** Tip prompt before payment (turn the screen to the customer): percentages of the bill, custom or no tip. */
export function TipPrompt({ open, billCents, currency, percents, onClose, onChoose }) {
  const [custom, setCustom] = useState('');
  if (!open) return null;
  const choices = tipChoices(billCents, percents);
  return (
    <Modal open title={`Add a tip? · ${money(billCents, currency)}`} onClose={onClose} footer={<Button variant="secondary" onClick={() => onChoose(0)}>No tip</Button>}>
      <div className="grid grid-cols-3 gap-2">
        {choices.map((c) => (
          <button key={c.percent} type="button" className="rounded-2xl border border-slate-200 px-3 py-4 text-center hover:border-[var(--brand)] hover:bg-[var(--brand)]/10 dark:border-white/10" onClick={() => onChoose(c.cents)}>
            <span className="block text-2xl font-bold">{c.percent}%</span><span className="text-sm tabular-nums text-slate-500 dark:text-slate-400">{money(c.cents, currency)}</span>
          </button>
        ))}
      </div>
      <form className="mt-3 flex gap-2" onSubmit={(e) => { e.preventDefault(); const c = toCentsInput(custom); if (c > 0) onChoose(c); }}>
        <input aria-label="Custom tip" inputMode="decimal" placeholder="Custom amount" className="h-10 flex-1 rounded-xl border border-slate-200 px-3 text-right tabular-nums dark:border-white/10 dark:bg-white/5" value={custom} onChange={(e) => setCustom(e.target.value)} />
        <Button type="submit" variant="secondary" disabled={!(toCentsInput(custom) > 0)}>Add tip</Button>
      </form>
    </Modal>
  );
}
