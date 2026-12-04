import { useState } from 'react';
import { api } from '../api/client.js';
import { normalizeBarcode } from '../utils/barcode.js';

/** Looks a scanned or typed code up on the server: barcode (UPC⇄EAN), case/pack barcode, SKU, PLU, scale label. */
export async function lookupCode(code) {
  const c = normalizeBarcode(code);
  if (!c) return null;
  try { return (await api.get('/catalog/lookup', { query: { code: c } })).data; } catch (e) { if (e.status === 404) return null; throw e; }
}

/**
 * Barcode field for back-office screens. A keyboard-wedge scanner types into it and presses Enter; so can a person.
 * onFound({ product, quantity, variantId }) gets the pack quantity too (a case barcode can stand for 12 units).
 */
export function ScanInput({ onFound, label = 'Scan or type a barcode', autoFocus = true, className = '' }) {
  const [code, setCode] = useState('');
  const [msg, setMsg] = useState(null);
  const run = async () => {
    const c = code.trim();
    if (!c) return;
    setCode('');
    try {
      const hit = await lookupCode(c);
      if (!hit) { setMsg({ bad: true, text: `No product for code ${c}` }); return; }
      const res = onFound(hit, c);
      setMsg(res === false ? { bad: true, text: `${hit.product.name} is not on this list` } : { text: `${hit.product.name}${hit.quantity !== 1 ? ` × ${hit.quantity}` : ''}` });
    } catch (e) { setMsg({ bad: true, text: e.message }); }
  };
  return (
    <div className={className}>
      <label className="block text-sm"><span className="mb-1 block font-medium text-slate-700 dark:text-slate-200">{label}</span>
        <input aria-label={label} autoFocus={autoFocus} inputMode="numeric" autoComplete="off" value={code} onChange={(e) => setCode(e.target.value)}
          onKeyDown={(e) => { if (e.key === 'Enter') { e.preventDefault(); run(); } }}
          placeholder="Barcode, SKU or PLU" className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 font-mono text-sm outline-none focus:ring-2 focus:ring-[var(--brand)] dark:border-white/15 dark:bg-white/5" />
      </label>
      {msg && <p role="status" className={`mt-1 text-xs ${msg.bad ? 'text-red-600 dark:text-red-400' : 'text-emerald-700 dark:text-emerald-300'}`}>{msg.bad ? '' : '✓ '}{msg.text}</p>}
    </div>
  );
}
