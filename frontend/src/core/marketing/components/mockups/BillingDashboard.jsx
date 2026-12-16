import { MkIcon } from '../MkIcon.jsx';
import { AppFrame, FloatCard, Pill } from './AppFrame.jsx';

const LINE = 'M0,78 C30,70 45,74 70,60 S120,44 150,48 S205,28 235,30 S290,14 320,10';
const INVOICES = [
  ['INV-0148', 'Table 12 · Dine-in', 'Paid', 'green', '$86.40'],
  ['INV-0147', 'Lane 3 · Counter', 'Paid', 'green', '$42.15'],
  ['INV-0146', 'House account · R. Mehta', 'Due', 'amber', '$310.00'],
  ['INV-0145', 'Takeaway #208', 'Paid', 'green', '$23.90'],
];

/**
 * Hero illustration: billing dashboard with layered invoice, payment and analytics cards at different depths.
 * Sample data only (labelled for screen readers by the parent).
 */
export function BillingDashboard() {
  return (
    <div className="relative" style={{ transformStyle: 'preserve-3d' }}>
      <AppFrame title="Billing overview">
        <div className="flex">
          <div className="hidden w-[52px] shrink-0 flex-col items-center gap-2.5 bg-[#0A1A3F] py-4 sm:flex">
            <img src="/brand/abacco-mark.webp" alt="" loading="lazy" className="h-7 w-auto" />
            {['dashboard', 'receipt', 'pos', 'inventory', 'customers', 'reports'].map((n, i) => (
              <span key={n} className={`grid h-8 w-8 place-items-center rounded-lg ${i === 1 ? 'bg-white/15 text-white' : 'text-white/45'}`}><MkIcon name={n} className="h-4 w-4" /></span>
            ))}
          </div>
          <div className="min-w-0 flex-1 p-4 sm:p-5">
            <div className="flex items-center justify-between gap-3">
              <div><p className="text-[10px] font-medium tracking-wider text-slate-400 uppercase">Billing · Today</p><p className="text-[15px] font-semibold text-[#0A1A3F] dark:text-white">Revenue overview</p></div>
              <div className="flex items-center gap-2"><span className="hidden h-6 w-28 rounded-md bg-[#F2F4F8] sm:block dark:bg-white/5" /><span className="h-6 w-6 rounded-full bg-gradient-to-br from-[#C5CCD8] to-[#8A94A8]" /></div>
            </div>
            <div className="mt-4 grid grid-cols-4 gap-2">
              {[['Revenue', '$12,480', '+12.4%'], ['Invoices', '318', '+6.2%'], ['Collected', '96.8%', '+1.1%'], ['Due', '$1,240', '−8.0%']].map(([l, v, d]) => (
                <div key={l} className="rounded-lg border border-[#E6EAF0] p-2.5 dark:border-white/[.06]">
                  <p className="text-[9px] text-slate-400">{l}</p>
                  <p className="mt-0.5 text-[13px] font-semibold text-[#0A1A3F] tabular-nums dark:text-white">{v}</p>
                  <p className="text-[9px] font-medium text-emerald-600 dark:text-emerald-400">{d}</p>
                </div>
              ))}
            </div>
            <div className="mt-3 rounded-lg border border-[#E6EAF0] p-3 dark:border-white/[.06]">
              <div className="flex items-center justify-between"><p className="text-[10px] font-medium text-slate-500 dark:text-slate-400">Revenue this week</p><div className="flex gap-1">{['D', 'W', 'M'].map((x, i) => <span key={x} className={`rounded px-1.5 text-[9px] ${i === 1 ? 'bg-[#13307A] text-white dark:bg-white dark:text-[#0A1A3F]' : 'text-slate-400'}`}>{x}</span>)}</div></div>
              <svg viewBox="0 0 320 90" className="mt-2 h-24 w-full" aria-hidden>
                <defs><linearGradient id="mk-area" x1="0" x2="0" y1="0" y2="1"><stop offset="0" stopColor="#2F5BEA" stopOpacity=".28" /><stop offset="1" stopColor="#2F5BEA" stopOpacity="0" /></linearGradient></defs>
                {[20, 45, 70].map((y) => <line key={y} x1="0" x2="320" y1={y} y2={y} className="stroke-[#EEF1F6] dark:stroke-white/5" />)}
                <path d={`${LINE} L320,90 L0,90 Z`} fill="url(#mk-area)" />
                <path d={LINE} fill="none" stroke="#2F5BEA" strokeWidth="2.2" strokeLinecap="round" className="mk-draw" style={{ '--len': 420 }} />
                <path d="M0,84 C40,80 70,82 100,76 S160,70 190,68 S250,60 320,52" fill="none" className="stroke-[#C5CCD8] dark:stroke-white/20" strokeWidth="1.6" strokeDasharray="3 4" />
                <circle cx="320" cy="10" r="3.5" fill="#2F5BEA" className="mk-blink" />
              </svg>
            </div>
            <div className="mt-3 space-y-1">
              {INVOICES.map(([id, who, s, t, v]) => (
                <div key={id} className="grid grid-cols-[64px_1fr_auto_56px] items-center gap-2 rounded-md px-2 py-1.5 text-[10px] odd:bg-[#F6F7FA] dark:odd:bg-white/[.03]">
                  <span className="font-mono text-slate-400">{id}</span><span className="truncate text-slate-600 dark:text-slate-300">{who}</span><Pill tone={t}>{s}</Pill><span className="text-right font-semibold text-[#0A1A3F] tabular-nums dark:text-white">{v}</span>
                </div>
              ))}
            </div>
          </div>
        </div>
      </AppFrame>

      {/* Invoice (front layer) */}
      <FloatCard className="mk-float mk-z3 absolute -bottom-10 -left-6 hidden w-52 sm:block lg:-left-16">
        <div className="flex items-center justify-between"><p className="text-[11px] font-semibold text-[#0A1A3F] dark:text-white">Invoice INV-0149 · Table 7</p><Pill tone="green">PAID</Pill></div>
        <div className="mk-silver-line my-2" />
        {[['Margherita × 2', '$28.00'], ['Caesar salad', '$11.50'], ['Lemonade × 3', '$13.50']].map(([a, b]) => <p key={a} className="flex justify-between text-[10px] text-slate-500 dark:text-slate-400"><span>{a}</span><span className="tabular-nums">{b}</span></p>)}
        <p className="mt-1 flex justify-between text-[10px] text-slate-500 dark:text-slate-400"><span>Tax 8%</span><span className="tabular-nums">$4.24</span></p>
        <div className="mk-silver-line my-2" />
        <p className="flex justify-between text-xs font-semibold text-[#0A1A3F] dark:text-white"><span>Total</span><span className="tabular-nums">$57.24</span></p>
      </FloatCard>

      {/* Payment (middle layer) */}
      <FloatCard className="mk-float mk-float-b mk-z2 absolute -top-7 -right-3 hidden w-60 sm:block lg:-right-12">
        <div className="flex items-center gap-2.5">
          <span className="grid h-8 w-8 place-items-center rounded-full bg-emerald-100 text-emerald-700 dark:bg-emerald-400/15 dark:text-emerald-300"><MkIcon name="check" className="h-4 w-4" /></span>
          <div><p className="text-[10px] text-slate-400">Payment approved</p><p className="text-xs font-semibold text-[#0A1A3F] tabular-nums dark:text-white">$86.40 · Card •••• 4242</p></div>
        </div>
      </FloatCard>

      {/* Analytics (back layer) */}
      <FloatCard className="mk-float mk-float-c mk-z1 absolute top-[42%] -right-6 hidden w-44 lg:block lg:-right-20">
        <p className="text-[10px] font-medium text-slate-500 dark:text-slate-400">Sales by channel</p>
        <div className="mt-2 flex items-center gap-3">
          <svg viewBox="0 0 36 36" className="h-14 w-14 -rotate-90" aria-hidden>
            <circle cx="18" cy="18" r="14" fill="none" strokeWidth="5" className="stroke-[#EEF1F6] dark:stroke-white/10" />
            <circle cx="18" cy="18" r="14" fill="none" strokeWidth="5" stroke="#13307A" strokeDasharray="48 88" className="dark:stroke-white" />
            <circle cx="18" cy="18" r="14" fill="none" strokeWidth="5" stroke="#2F5BEA" strokeDasharray="24 88" strokeDashoffset="-48" />
            <circle cx="18" cy="18" r="14" fill="none" strokeWidth="5" stroke="#A9B4C6" strokeDasharray="16 88" strokeDashoffset="-72" />
          </svg>
          <div className="space-y-1 text-[9px] text-slate-500 dark:text-slate-400">
            <p><span className="mr-1 inline-block h-1.5 w-1.5 rounded-full bg-[#13307A] dark:bg-white" />Dine-in 55%</p>
            <p><span className="mr-1 inline-block h-1.5 w-1.5 rounded-full bg-[#2F5BEA]" />Takeaway 27%</p>
            <p><span className="mr-1 inline-block h-1.5 w-1.5 rounded-full bg-[#A9B4C6]" />Delivery 18%</p>
          </div>
        </div>
      </FloatCard>

      {/* Sync status */}
      <FloatCard className="mk-z2 absolute -bottom-6 right-10 hidden !py-2 md:block">
        <p className="flex items-center gap-2 text-[10px] font-medium text-[#0A1A3F] dark:text-white"><span className="mk-pulse h-2 w-2 rounded-full bg-emerald-500" />Online · all devices synced</p>
      </FloatCard>
    </div>
  );
}
