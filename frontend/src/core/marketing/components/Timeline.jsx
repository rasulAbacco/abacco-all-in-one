import { useState } from 'react';
import { MkIcon } from './MkIcon.jsx';
import { StatusBadge } from './StatusBadge.jsx';

/** Build stages of Abacco All-in-One (from the project build order and checklist). Click or use arrow keys to explore. */
const STAGES = [
  { icon: 'layers', title: 'Foundation', status: 'live', text: 'One shared core, four industry engines and a modular backend: the architecture every platform runs on.' },
  { icon: 'shield', title: 'Security & tenancy', status: 'live', text: 'Accounts, businesses, roles and permissions, two-step sign-in and an audit trail, with every record scoped to its business.' },
  { icon: 'money', title: 'Core business', status: 'live', text: 'Catalogue, inventory, customers, orders, billing, payments, cash register, tax and reports.' },
  { icon: 'restaurant', title: 'Restaurant live', status: 'live', text: 'Tables, kitchen display, split bills, self-order kiosk and QR, tested end to end in the browser.' },
  { icon: 'supermarket', title: 'Supermarket live', status: 'live', text: 'Scan-and-pay lanes, scales, promotions, batches and multi-branch stock, tested end to end.' },
  { icon: 'coffee', title: 'Coffee shop live', status: 'live', text: 'Counter till with call names, drink builder, barista screen, pickup board and a stamp card, tested end to end.' },
  { icon: 'pub', title: 'Pub & bar live', status: 'live', text: 'Bar till with tabs and limits, happy hours that price themselves, and bottles and kegs counted by the pour.' },
  { icon: 'juice', title: 'Juice center live', status: 'live', text: 'Juice counter with recipes by weight per size, fruit stock with use-by dates, waste by reason and combo deals.' },
  { icon: 'fastfood', title: 'Fast food live', status: 'live', text: 'Quick-service counter and kiosk with meal deals, a split kitchen display and a pickup screen that calls numbers out loud.' },
  { icon: 'hardware', title: 'Hardware store live', status: 'live', text: 'Trade counter till: cut-to-length and loose items, contractor accounts with credit limits, and quotes that become invoices.' },
  { icon: 'store', title: 'More retail', status: 'in-development', text: 'Sports and fruits & veggies on the same retail engine.' },
  { icon: 'hotel', title: 'Hospitality & wholesale', status: 'coming-soon', text: 'Hotel front desk and folios; licence-checked liquor wholesale with routes.' },
  { icon: 'clinic', title: 'Healthcare', status: 'coming-soon', text: 'Clinics and hospitals with patient data in a separate, encrypted health database.' },
];

export function Timeline() {
  const [active, setActive] = useState(8);
  const onKey = (e) => {
    if (e.key === 'ArrowRight' || e.key === 'ArrowDown') { e.preventDefault(); setActive((a) => Math.min(STAGES.length - 1, a + 1)); }
    if (e.key === 'ArrowLeft' || e.key === 'ArrowUp') { e.preventDefault(); setActive((a) => Math.max(0, a - 1)); }
  };
  const s = STAGES[active];
  const progress = (STAGES.filter((x) => x.status === 'live').length - 0.5) / STAGES.length;
  return (
    <div className="grid gap-10 lg:grid-cols-[1.1fr_1fr] lg:items-center">
      <div>
        <div className="relative [--d:24px] sm:[--d:40px]">
          <div className="absolute top-[calc(var(--d)/2-1px)] right-[calc(var(--d)/2)] left-[calc(var(--d)/2)] h-[2px] bg-[#DDE2EA] dark:bg-white/10" />
          <div className="absolute top-[calc(var(--d)/2-1px)] left-[calc(var(--d)/2)] h-[2px] bg-gradient-to-r from-[#13307A] to-[#6E8BD8] transition-all dark:from-white dark:to-[#8EA8FF]" style={{ width: `calc((100% - var(--d)) * ${progress})` }} />
          <div role="tablist" aria-label="Abacco build stages" onKeyDown={onKey} className="relative flex justify-between">
            {STAGES.map((x, i) => (
              <button key={x.title} type="button" role="tab" aria-selected={i === active} tabIndex={i === active ? 0 : -1} onClick={() => setActive(i)} title={x.title}
                className={`grid h-6 w-6 place-items-center rounded-full border-2 transition sm:h-10 sm:w-10 ${i === active ? 'scale-110 border-[#13307A] bg-[#13307A] text-white shadow-[0_10px_24px_-8px_rgba(19,48,122,.8)] dark:border-white dark:bg-white dark:text-[#0A1A3F]' : x.status === 'live' ? 'border-[#13307A]/60 bg-white text-[#13307A] hover:border-[#13307A] dark:border-white/50 dark:bg-[#0E1628] dark:text-white' : 'border-[#C5CCD8] bg-white text-slate-400 hover:border-slate-400 dark:border-white/15 dark:bg-[#0E1628]'}`}>
                <MkIcon name={x.icon} className="h-3 w-3 sm:h-4 sm:w-4" />
              </button>
            ))}
          </div>
        </div>
        <div className="mt-4 flex justify-between text-[11px] text-slate-400"><span>Started 2026</span><span>Next</span></div>
      </div>
      <div role="tabpanel" aria-live="polite" key={active} className="mk-page rounded-2xl border border-[#DDE2EA] bg-white p-7 dark:border-white/10 dark:bg-[#0E1628]">
        <div className="flex items-center justify-between gap-3"><p className="text-xs font-semibold tracking-[0.14em] text-slate-400 uppercase">Stage {active + 1} of {STAGES.length}</p><StatusBadge status={s.status} /></div>
        <h3 className="mt-3 text-xl font-semibold tracking-tight text-[#0A1A3F] dark:text-white">{s.title}</h3>
        <p className="mt-2 text-[15px] leading-relaxed text-slate-600 dark:text-[#A3ADC2]">{s.text}</p>
      </div>
    </div>
  );
}
