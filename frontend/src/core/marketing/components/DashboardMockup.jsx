import { useRef } from 'react';
import { MkIcon } from './MkIcon.jsx';

const BARS = [38, 52, 44, 68, 57, 74, 63, 88, 71, 94, 82, 100];
const ROWS = [
  { t: 'Table 12 · Dine-in', s: 'Preparing', c: 'text-amber-600 bg-amber-50 dark:bg-amber-400/10 dark:text-amber-300', v: '$86.40' },
  { t: 'Lane 3 · Counter', s: 'Paid', c: 'text-emerald-700 bg-emerald-50 dark:bg-emerald-400/10 dark:text-emerald-300', v: '$42.15' },
  { t: 'Takeaway #208', s: 'Ready', c: 'text-[#2F5BEA] bg-[#2F5BEA]/10 dark:text-[#9DB6FF]', v: '$23.90' },
];

/**
 * Illustrative 3D back-office window with floating interface cards. Pure CSS/SVG (no images to download).
 * Figures are sample data for illustration, labelled as such for screen readers.
 */
export function DashboardMockup() {
  const ref = useRef(null);
  const onMove = (e) => {
    const el = ref.current;
    if (!el || window.matchMedia?.('(prefers-reduced-motion: reduce)').matches) return;
    const r = el.getBoundingClientRect();
    el.style.setProperty('--rx', `${((e.clientY - r.top) / r.height - 0.5) * -6}deg`);
    el.style.setProperty('--ry', `${((e.clientX - r.left) / r.width - 0.5) * 8}deg`);
  };
  const reset = () => { ref.current?.style.setProperty('--rx', '0deg'); ref.current?.style.setProperty('--ry', '0deg'); };
  return (
    <div className="mk-stage relative mx-auto w-full max-w-[640px]" role="img" aria-label="Illustration of the Abacco dashboard with sample sales, orders and kitchen tickets" onMouseMove={onMove} onMouseLeave={reset}>
      <div className="pointer-events-none absolute -inset-10 -z-10 rounded-full bg-[radial-gradient(closest-side,rgba(47,91,234,.35),transparent)] blur-2xl dark:bg-[radial-gradient(closest-side,rgba(47,91,234,.45),transparent)]" />
      <div ref={ref} className="mk-tilt">
        {/* main window */}
        <div className="overflow-hidden rounded-[22px] border border-white/60 bg-white shadow-[0_50px_100px_-40px_rgba(11,27,63,.55),0_0_0_1px_rgba(11,27,63,.04)] dark:border-white/10 dark:bg-[#0B142B] dark:shadow-[0_60px_120px_-40px_rgba(0,0,0,.9)]">
          <div className="flex items-center gap-1.5 border-b border-slate-100 bg-slate-50/80 px-4 py-2.5 dark:border-white/5 dark:bg-white/[.03]">
            <span className="h-2.5 w-2.5 rounded-full bg-[#FF5F57]" /><span className="h-2.5 w-2.5 rounded-full bg-[#FEBC2E]" /><span className="h-2.5 w-2.5 rounded-full bg-[#28C840]" />
            <span className="ml-3 h-5 flex-1 rounded-md bg-white text-[10px] leading-5 text-slate-400 shadow-inner dark:bg-white/5 dark:text-slate-500">&nbsp;&nbsp;app.abacco · Dashboard</span>
          </div>
          <div className="flex">
            <div className="hidden w-14 shrink-0 flex-col items-center gap-3 bg-[#0B1B3F] py-4 sm:flex">
              <span className="grid h-8 w-8 place-items-center rounded-xl bg-white/10 text-xs font-bold text-white">A</span>
              {['dashboard', 'pos', 'kitchen', 'inventory', 'customers', 'reports'].map((n, i) => (
                <span key={n} className={`grid h-8 w-8 place-items-center rounded-lg ${i === 0 ? 'bg-[#2F5BEA] text-white' : 'text-white/50'}`}><MkIcon name={n} className="h-4 w-4" /></span>
              ))}
            </div>
            <div className="min-w-0 flex-1 p-4 sm:p-5">
              <div className="flex items-center justify-between">
                <div><p className="text-[10px] font-medium tracking-wider text-slate-400 uppercase">Today</p><p className="text-sm font-semibold text-[#0B1B3F] dark:text-white">Overview</p></div>
                <span className="rounded-full bg-emerald-50 px-2 py-0.5 text-[10px] font-semibold text-emerald-700 dark:bg-emerald-400/10 dark:text-emerald-300">● Online · synced</span>
              </div>
              <div className="mt-4 grid grid-cols-3 gap-2.5">
                {[['Sales', '$4,862', '+12.4%'], ['Orders', '186', '+8.1%'], ['Avg. ticket', '$26.14', '+3.9%']].map(([l, v, d]) => (
                  <div key={l} className="rounded-xl border border-slate-100 p-2.5 dark:border-white/5 dark:bg-white/[.02]">
                    <p className="text-[10px] text-slate-400">{l}</p>
                    <p className="mt-0.5 text-sm font-semibold text-[#0B1B3F] tabular-nums dark:text-white">{v}</p>
                    <p className="text-[10px] font-medium text-emerald-600 dark:text-emerald-400">{d}</p>
                  </div>
                ))}
              </div>
              <div className="mt-3 rounded-xl border border-slate-100 p-3 dark:border-white/5 dark:bg-white/[.02]">
                <div className="flex items-center justify-between"><p className="text-[10px] font-medium text-slate-500 dark:text-slate-400">Sales by hour</p><p className="text-[10px] text-slate-400">9am – 8pm</p></div>
                <div className="mt-2 flex h-20 items-end gap-1.5">
                  {BARS.map((h, i) => <span key={i} className="mk-bar flex-1 rounded-t-[4px] bg-gradient-to-t from-[#13307A] to-[#4C7BFF] dark:from-[#2F5BEA] dark:to-[#8FB0FF]" style={{ height: `${h}%`, animationDelay: `${i * 60}ms` }} />)}
                </div>
              </div>
              <div className="mt-3 space-y-1.5">
                {ROWS.map((r) => (
                  <div key={r.t} className="flex items-center justify-between rounded-lg px-2 py-1.5 text-[11px] odd:bg-slate-50 dark:odd:bg-white/[.03]">
                    <span className="text-slate-600 dark:text-slate-300">{r.t}</span>
                    <span className="flex items-center gap-2"><span className={`rounded-full px-1.5 py-0.5 text-[9px] font-semibold ${r.c}`}>{r.s}</span><span className="font-semibold text-[#0B1B3F] tabular-nums dark:text-white">{r.v}</span></span>
                  </div>
                ))}
              </div>
            </div>
          </div>
        </div>

        {/* floating interface elements */}
        <div className="mk-float mk-depth-1 absolute -top-6 -left-4 hidden w-44 rounded-2xl border border-white/70 bg-white/90 p-3 shadow-[0_24px_48px_-20px_rgba(11,27,63,.45)] backdrop-blur sm:block lg:-left-12 dark:border-white/10 dark:bg-[#101C3A]/90">
          <div className="flex items-center gap-2"><span className="grid h-7 w-7 place-items-center rounded-lg bg-amber-100 text-amber-700 dark:bg-amber-400/15 dark:text-amber-300"><MkIcon name="kitchen" className="h-4 w-4" /></span><div><p className="text-[10px] text-slate-400">Kitchen · KOT 41</p><p className="text-xs font-semibold text-[#0B1B3F] dark:text-white">2 × Margherita</p></div></div>
          <div className="mt-2 h-1.5 overflow-hidden rounded-full bg-slate-100 dark:bg-white/10"><span className="mk-progress block h-full w-2/3 rounded-full bg-amber-500" /></div>
        </div>
        <div className="mk-float mk-float-delay mk-depth-2 absolute -right-3 top-16 hidden w-48 rounded-2xl border border-white/70 bg-white/90 p-3 shadow-[0_24px_48px_-20px_rgba(11,27,63,.45)] backdrop-blur sm:block lg:-right-14 dark:border-white/10 dark:bg-[#101C3A]/90">
          <div className="flex items-center gap-2"><span className="grid h-7 w-7 place-items-center rounded-full bg-emerald-100 text-emerald-700 dark:bg-emerald-400/15 dark:text-emerald-300"><MkIcon name="check" className="h-4 w-4" /></span><div><p className="text-[10px] text-slate-400">Payment approved</p><p className="text-xs font-semibold text-[#0B1B3F] tabular-nums dark:text-white">$86.40 · Card</p></div></div>
        </div>
        <div className="mk-float mk-float-slow mk-depth-1 absolute -bottom-7 left-10 hidden w-52 rounded-2xl border border-white/70 bg-white/90 p-3 shadow-[0_24px_48px_-20px_rgba(11,27,63,.45)] backdrop-blur sm:block dark:border-white/10 dark:bg-[#101C3A]/90">
          <div className="flex items-center gap-2"><span className="grid h-7 w-7 place-items-center rounded-lg bg-[#2F5BEA]/10 text-[#2F5BEA] dark:text-[#9DB6FF]"><MkIcon name="offline" className="h-4 w-4" /></span><div><p className="text-[10px] text-slate-400">Offline mode</p><p className="text-xs font-semibold text-[#0B1B3F] dark:text-white">3 sales queued · will sync</p></div></div>
        </div>
      </div>
    </div>
  );
}
