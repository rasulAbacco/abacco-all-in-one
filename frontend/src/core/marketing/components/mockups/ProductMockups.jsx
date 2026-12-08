import { useEffect, useState } from 'react';
import { MkIcon } from '../MkIcon.jsx';
import { useVisible } from '../Reveal.jsx';
import { AppFrame, FloatCard, Pill } from './AppFrame.jsx';

const reduced = () => typeof window !== 'undefined' && window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;

/** Steps 0..n-1 on an interval once visible (stays on the last step with reduced motion). */
function useCycle(n, ms, visible) {
  const [i, setI] = useState(0);
  useEffect(() => {
    if (!visible || reduced()) return undefined;
    const t = setInterval(() => setI((x) => (x + 1) % n), ms);
    return () => clearInterval(t);
  }, [n, ms, visible]);
  return reduced() ? n - 1 : i;
}

/* ---------------------------------- Restaurant POS ---------------------------------- */
const TABLES = [
  ['T1', 'free'], ['T2', 'busy'], ['T3', 'busy'], ['T4', 'free'], ['T5', 'bill'], ['T6', 'busy'], ['T7', 'free'], ['T8', 'busy'], ['T9', 'free'], ['T10', 'bill'], ['T11', 'free'], ['T12', 'sel'],
];
const T_TONE = {
  free: 'border-[#DDE2EA] bg-white text-slate-500 dark:border-white/10 dark:bg-white/[.02] dark:text-slate-400',
  busy: 'border-amber-300 bg-amber-50 text-amber-800 dark:border-amber-400/30 dark:bg-amber-400/10 dark:text-amber-200',
  bill: 'border-sky-300 bg-sky-50 text-sky-800 dark:border-sky-400/30 dark:bg-sky-400/10 dark:text-sky-200',
  sel: 'border-[#13307A] bg-[#13307A] text-white dark:border-white dark:bg-white dark:text-[#0A1A3F]',
};
export function RestaurantMockup() {
  return (
    <div className="relative" style={{ transformStyle: 'preserve-3d' }}>
      <AppFrame title="Restaurant POS · Floor 1">
        <div className="grid grid-cols-[1.25fr_1fr]">
          <div className="border-r border-[#E6EAF0] p-4 dark:border-white/[.06]">
            <div className="flex items-center justify-between"><p className="text-[11px] font-semibold text-[#0A1A3F] dark:text-white">Tables</p><div className="flex gap-1.5 text-[9px] text-slate-400"><span>● Free</span><span className="text-amber-600">● Seated</span><span className="text-sky-600">● Bill</span></div></div>
            <div className="mt-3 grid grid-cols-4 gap-2">
              {TABLES.map(([n, s], i) => <div key={n} className={`grid aspect-square place-items-center border text-[10px] font-semibold ${i % 3 === 0 ? 'rounded-full' : 'rounded-lg'} ${T_TONE[s]}`}>{n}</div>)}
            </div>
          </div>
          <div className="flex flex-col p-4">
            <p className="text-[11px] font-semibold text-[#0A1A3F] dark:text-white">Table 12 · 4 guests</p>
            <div className="mt-2 flex-1 space-y-1.5 text-[10px]">
              {[['2 × Margherita', '$28.00'], ['1 × Truffle fries', '$9.50'], ['  + extra parmesan', '$1.50'], ['3 × Lemonade', '$13.50'], ['1 × Tiramisu', '$8.00']].map(([a, b]) => <p key={a} className={`flex justify-between ${a.startsWith('  ') ? 'pl-3 text-slate-400' : 'text-slate-600 dark:text-slate-300'}`}><span>{a.trim()}</span><span className="tabular-nums">{b}</span></p>)}
            </div>
            <div className="mk-silver-line my-2" />
            <p className="flex justify-between text-xs font-semibold text-[#0A1A3F] dark:text-white"><span>Total</span><span className="tabular-nums">$60.50</span></p>
            <div className="mt-2 grid grid-cols-2 gap-1.5"><span className="rounded-md border border-[#DDE2EA] py-1.5 text-center text-[10px] font-semibold text-slate-600 dark:border-white/10 dark:text-slate-300">Split bill</span><span className="rounded-md bg-[#13307A] py-1.5 text-center text-[10px] font-semibold text-white dark:bg-white dark:text-[#0A1A3F]">Send to kitchen</span></div>
          </div>
        </div>
      </AppFrame>
      <FloatCard className="mk-float mk-z2 absolute -top-8 -right-4 w-40 lg:-right-10">
        <p className="flex items-center justify-between text-[10px] text-slate-400"><span>KOT 41 · Grill</span><Pill tone="amber">Preparing</Pill></p>
        <p className="mt-1 text-xs font-semibold text-[#0A1A3F] dark:text-white">2 × Margherita</p>
        <p className="text-[10px] text-slate-500 dark:text-slate-400">Table 12 · 06:12</p>
      </FloatCard>
      <FloatCard className="mk-float mk-float-b mk-z1 absolute -bottom-6 -left-4 w-44 lg:-left-10">
        <p className="flex items-center gap-2 text-[10px] text-slate-500 dark:text-slate-400"><MkIcon name="phoneDevice" className="h-3.5 w-3.5 text-[#2F5BEA]" />Table QR order</p>
        <p className="mt-0.5 text-xs font-semibold text-[#0A1A3F] dark:text-white">Table 5 · 3 items sent</p>
      </FloatCard>
    </div>
  );
}

/* ---------------------------------- Supermarket POS ---------------------------------- */
const SCANS = [
  ['Whole milk 1 gal', '0 71100 00123', '$4.29'],
  ['Bananas 2.18 lb @ $0.69', 'PLU 4011 · scale', '$1.50'],
  ['Sourdough loaf', '0 81234 55012', '$5.49'],
  ['Free-range eggs 12', '0 72036 44100', '$4.99'],
  ['Orange juice 52 oz', '0 48500 00255', '$3.99'],
];
export function SupermarketMockup() {
  const [ref, visible] = useVisible();
  const n = useCycle(SCANS.length + 2, 1300, visible);
  const shown = Math.min(n + 1, SCANS.length);
  const total = SCANS.slice(0, shown).reduce((s, r) => s + Number(r[2].slice(1)), 0);
  return (
    <div ref={ref} className="relative" style={{ transformStyle: 'preserve-3d' }}>
      <AppFrame title="Supermarket POS · Lane 3">
        <div className="grid grid-cols-[1.4fr_1fr]">
          <div className="border-r border-[#E6EAF0] p-4 dark:border-white/[.06]">
            <div className="flex items-center gap-2 rounded-md border border-[#DDE2EA] px-2 py-1.5 text-[10px] text-slate-400 dark:border-white/10"><MkIcon name="barcode" className="h-3.5 w-3.5" />Scan or search (F2)</div>
            <div className="mt-2 h-[150px] space-y-1 overflow-hidden">
              {SCANS.slice(0, shown).map(([a, b, c]) => (
                <div key={a} className="mk-row-in flex items-center justify-between rounded-md px-2 py-1.5 text-[10px] odd:bg-[#F6F7FA] dark:odd:bg-white/[.03]">
                  <span><span className="block text-slate-700 dark:text-slate-200">{a}</span><span className="font-mono text-[9px] text-slate-400">{b}</span></span><span className="font-semibold text-[#0A1A3F] tabular-nums dark:text-white">{c}</span>
                </div>
              ))}
            </div>
          </div>
          <div className="flex flex-col p-4">
            <p className="text-[10px] text-slate-400">Items</p><p className="text-sm font-semibold text-[#0A1A3F] dark:text-white">{shown}</p>
            <p className="mt-3 text-[10px] text-slate-400">Total</p><p className="text-2xl font-semibold tracking-tight text-[#0A1A3F] tabular-nums dark:text-white">${total.toFixed(2)}</p>
            <div className="mt-auto grid grid-cols-3 gap-1 text-[9px] font-semibold">
              {['Hold F4', 'Cash', 'Card'].map((x, i) => <span key={x} className={`rounded-md py-1.5 text-center ${i === 2 ? 'bg-[#13307A] text-white dark:bg-white dark:text-[#0A1A3F]' : 'border border-[#DDE2EA] text-slate-600 dark:border-white/10 dark:text-slate-300'}`}>{x}</span>)}
            </div>
          </div>
        </div>
      </AppFrame>
      <FloatCard className="mk-float mk-z2 absolute -top-8 -left-4 w-36 lg:-left-10">
        <p className="text-[10px] text-slate-400">Scale</p>
        <p className="text-lg font-semibold text-[#0A1A3F] tabular-nums dark:text-white">2.18 <span className="text-xs text-slate-400">lb</span></p>
        <p className="text-[10px] text-emerald-600 dark:text-emerald-400">Stable · Bananas</p>
      </FloatCard>
      <FloatCard className="mk-float mk-float-b mk-z1 absolute -right-4 -bottom-6 w-44 lg:-right-10">
        <p className="flex items-center justify-between text-[10px] text-slate-400"><span>Promotion applied</span><Pill tone="blue">BOGO</Pill></p>
        <p className="mt-0.5 text-xs font-semibold text-[#0A1A3F] dark:text-white">Orange juice · −$3.99</p>
      </FloatCard>
    </div>
  );
}

/* ---------------------------------- Kitchen display ---------------------------------- */
const TICKETS = [{ id: 41, t: 'T12', items: ['2 × Margherita', '1 × Truffle fries'] }, { id: 42, t: 'Takeaway', items: ['1 × Burger', '1 × Shake'] }, { id: 43, t: 'T5', items: ['3 × Lemonade'] }];
export function KitchenMockup() {
  const [ref, visible] = useVisible();
  const step = useCycle(4, 1700, visible);
  // Each ticket moves New → Preparing → Ready, staggered.
  const col = (k) => Math.max(0, Math.min(2, step - k + 1));
  const cols = ['New', 'Preparing', 'Ready'];
  return (
    <div ref={ref}>
      <AppFrame title="Kitchen display · Grill">
        <div className="grid grid-cols-3 gap-2 bg-[#F6F7FA] p-3 dark:bg-white/[.02]">
          {cols.map((c, ci) => (
            <div key={c}>
              <p className="mb-2 flex items-center justify-between text-[10px] font-semibold text-slate-500 dark:text-slate-400">{c}<span className="rounded bg-white px-1 dark:bg-white/5">{TICKETS.filter((_, k) => col(k) === ci).length}</span></p>
              <div className="min-h-[150px] space-y-2">
                {TICKETS.map((t, k) => col(k) === ci && (
                  <div key={t.id} className={`mk-row-in rounded-lg border bg-white p-2 dark:bg-[#111C34] ${ci === 2 ? 'border-emerald-300 dark:border-emerald-400/30' : ci === 1 ? 'border-amber-300 dark:border-amber-400/30' : 'border-[#DDE2EA] dark:border-white/10'}`}>
                    <p className="flex justify-between text-[10px] font-semibold text-[#0A1A3F] dark:text-white"><span>#{t.id} · {t.t}</span><span className="font-normal text-slate-400">0{3 + k}:1{k}</span></p>
                    {t.items.map((x) => <p key={x} className="text-[10px] text-slate-500 dark:text-slate-400">{x}</p>)}
                  </div>
                ))}
              </div>
            </div>
          ))}
        </div>
      </AppFrame>
    </div>
  );
}

/* ---------------------------------- Inventory ---------------------------------- */
const STOCK = [['Mozzarella', 'kg', 18, 40], ['Flour 00', 'kg', 62, 50], ['Tomatoes', 'kg', 6, 30], ['Olive oil', 'L', 24, 20], ['Basil', 'bunch', 4, 15]];
export function InventoryMockup() {
  return (
    <AppFrame title="Inventory · Stock levels">
      <div className="p-4">
        <div className="flex items-center justify-between"><p className="text-[11px] font-semibold text-[#0A1A3F] dark:text-white">Stock levels</p><span className="rounded-md bg-[#13307A] px-2 py-1 text-[9px] font-semibold text-white dark:bg-white dark:text-[#0A1A3F]">Create purchase order</span></div>
        <div className="mt-3 space-y-2">
          {STOCK.map(([n, u, q, par]) => {
            const pct = Math.min(100, Math.round((q / par) * 100));
            const low = q < par * 0.4;
            return (
              <div key={n} className="grid grid-cols-[90px_1fr_64px] items-center gap-3 text-[10px]">
                <span className="text-slate-600 dark:text-slate-300">{n}</span>
                <span className="h-1.5 overflow-hidden rounded-full bg-[#EEF1F6] dark:bg-white/10"><span className={`block h-full rounded-full ${low ? 'bg-rose-500' : 'bg-[#2F5BEA]'}`} style={{ width: `${pct}%` }} /></span>
                <span className="text-right tabular-nums text-slate-500 dark:text-slate-400">{q} {u} {low && <Pill tone="red" className="ml-1">Low</Pill>}</span>
              </div>
            );
          })}
        </div>
        <div className="mt-4 grid grid-cols-3 gap-2 text-center">
          {[['Stock value', '$8,940'], ['Low items', '3'], ['Open POs', '2']].map(([a, b]) => <div key={a} className="rounded-lg border border-[#E6EAF0] py-2 dark:border-white/[.06]"><p className="text-[9px] text-slate-400">{a}</p><p className="text-xs font-semibold text-[#0A1A3F] dark:text-white">{b}</p></div>)}
        </div>
      </div>
    </AppFrame>
  );
}

/* ---------------------------------- Reports ---------------------------------- */
export function ReportsMockup() {
  const bars = [42, 58, 49, 66, 72, 61, 84];
  return (
    <AppFrame title="Reports · Sales">
      <div className="p-4">
        <div className="grid grid-cols-3 gap-2">
          {[['Net sales', '$48,210'], ['Gross margin', '64.2%'], ['Top item', 'Margherita']].map(([a, b]) => <div key={a} className="rounded-lg border border-[#E6EAF0] p-2 dark:border-white/[.06]"><p className="text-[9px] text-slate-400">{a}</p><p className="text-xs font-semibold text-[#0A1A3F] dark:text-white">{b}</p></div>)}
        </div>
        <div className="mt-3 flex h-28 items-end gap-2 rounded-lg border border-[#E6EAF0] p-3 dark:border-white/[.06]">
          {bars.map((h, i) => <div key={i} className="flex flex-1 flex-col items-center gap-1"><span className="mk-bar w-full rounded-t bg-gradient-to-t from-[#13307A] to-[#6E8BD8] dark:from-[#2F5BEA] dark:to-[#C9D3E6]" style={{ height: `${h}%`, animationDelay: `${i * 80}ms` }} /><span className="text-[8px] text-slate-400">{'MTWTFSS'[i]}</span></div>)}
        </div>
        <div className="mt-3 space-y-1 text-[10px]">
          {[['Dine-in', '55%'], ['Takeaway', '27%'], ['Delivery', '18%']].map(([a, b]) => <p key={a} className="flex justify-between text-slate-600 dark:text-slate-300"><span>{a}</span><span className="font-semibold tabular-nums">{b}</span></p>)}
        </div>
      </div>
    </AppFrame>
  );
}

/* ---------------------------------- Offline sync demo ---------------------------------- */
export function OfflineMockup() {
  const [ref, visible] = useVisible();
  const s = useCycle(5, 1500, visible); // 0 online, 1-3 offline with sales queuing, 4 back online and synced
  const label = s === 0 ? 'Online' : s === 4 ? 'Back online · 3 sales synced' : `Offline · ${s} sale${s === 1 ? '' : 's'} queued`;
  const tone = s === 0 || s === 4 ? 'bg-emerald-500' : 'bg-amber-500';
  return (
    <div ref={ref}>
      <AppFrame title="POS · Connection">
        <div className="p-4">
          <p className="flex items-center gap-2 text-[11px] font-semibold text-[#0A1A3F] dark:text-white"><span className={`h-2 w-2 rounded-full ${tone}`} />{label}</p>
          <div className="mt-3 space-y-1.5">
            {[1, 2, 3].map((k) => (
              <div key={k} className={`flex items-center justify-between rounded-md border px-2 py-1.5 text-[10px] transition-all duration-500 ${s >= k ? 'opacity-100' : 'opacity-25'} ${s === 4 ? 'border-emerald-200 dark:border-emerald-400/20' : 'border-[#DDE2EA] dark:border-white/10'}`}>
                <span className="text-slate-600 dark:text-slate-300">Sale #{1040 + k}</span>
                <Pill tone={s === 4 ? 'green' : 'amber'}>{s === 4 ? 'Synced' : s >= k ? 'Queued' : 'Waiting'}</Pill>
              </div>
            ))}
          </div>
        </div>
      </AppFrame>
    </div>
  );
}
