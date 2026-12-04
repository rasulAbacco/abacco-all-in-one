import { useState } from 'react';
import { money, toCentsInput } from '../../../../../shared/utils/format.js';
import { tipFromPercent } from '../utils/tips.js';

/** Tip presets (percent of the bill) or a custom amount. Auto-gratuity already on the bill shows as a note. */
export function TipPicker({ baseCents, currency, presets = [15, 18, 20], value, onChange, serviceChargeCents = 0 }) {
  const [custom, setCustom] = useState('');
  return (
    <div className="rounded-xl border p-3">
      <div className="mb-2 flex items-center justify-between text-sm"><span className="font-medium">Tip</span><span className="tabular-nums">{money(value, currency)}</span></div>
      {serviceChargeCents > 0 && <p className="mb-2 text-xs text-amber-700 dark:text-amber-300">A service charge of {money(serviceChargeCents, currency)} is already on this bill.</p>}
      <div className="flex flex-wrap gap-2">
        <button type="button" className={`rounded-lg border px-3 py-1.5 text-sm ${value === 0 ? 'bg-slate-900 text-white dark:bg-white dark:text-slate-900' : ''}`} onClick={() => { setCustom(''); onChange(0); }}>No tip</button>
        {presets.map((p) => {
          const c = tipFromPercent(baseCents, p);
          return <button type="button" key={p} className={`rounded-lg border px-3 py-1.5 text-sm ${value === c && !custom ? 'bg-slate-900 text-white dark:bg-white dark:text-slate-900' : ''}`} onClick={() => { setCustom(''); onChange(c); }}>{p}% · {money(c, currency)}</button>;
        })}
        <input aria-label="Custom tip" inputMode="decimal" placeholder="Custom" className="w-24 rounded-lg border px-2 py-1.5 text-sm" value={custom} onChange={(e) => { setCustom(e.target.value); onChange(Math.max(0, toCentsInput(e.target.value) || 0)); }} />
      </div>
    </div>
  );
}
