import { useState } from 'react';
import { Link } from 'react-router-dom';
import { money } from '../../../shared/utils/format.js';
import { MODULES } from '../../../shared/config/modules.js';
import { ENGINE_COPY, ENGINE_ORDER, engineStatus, platformsByEngine, STATUS } from '../data/platforms.js';
import { MkIcon } from './MkIcon.jsx';
import { StatusBadge } from './StatusBadge.jsx';
import { Reveal } from './Reveal.jsx';
import { ENGINE_TINT, mk } from './ui.js';

const HIGHLIGHT_MODULES = ['tables', 'kds', 'inventory', 'purchasing', 'recipes', 'reservations', 'crm', 'loyalty', 'shifts', 'barcode', 'scale', 'returns', 'promotions', 'batches', 'priceLabels', 'picking', 'tabs'];

/** Plan price for the chosen period, and the monthly equivalent for yearly billing (same maths as Plan & billing). */
const priceOf = (plan, yearly) => {
  const cents = yearly ? plan.yearlyPriceCents : plan.monthlyPriceCents;
  return { cents, perMonth: yearly ? Math.round(cents / 12) : cents };
};

function planLines(plan) {
  const all = plan.modules?.includes('*');
  const named = all ? [] : HIGHLIGHT_MODULES.filter((m) => plan.modules?.includes(m)).map((m) => MODULES[m]?.name).filter(Boolean).slice(0, 5);
  return [
    all ? 'Every module for your business type' : `${plan.modules?.length || 0} modules included`,
    ...named,
    `Up to ${plan.maxUsers} users and ${plan.maxDevices} devices`,
    `${plan.maxBranches} branch${plan.maxBranches === 1 ? '' : 'es'}`,
  ];
}

export function IntervalSwitch({ yearly, onChange, freeMonths = 0 }) {
  return (
    <div role="radiogroup" aria-label="Billing period" className="inline-flex rounded-lg border border-[#DDE2EA] bg-white p-1 dark:border-white/10 dark:bg-white/5">
      {[[false, 'Monthly'], [true, 'Yearly']].map(([v, l]) => (
        <button key={l} type="button" role="radio" aria-checked={yearly === v} onClick={() => onChange(v)}
          className={`rounded-md px-5 py-2 text-sm font-semibold transition ${yearly === v ? 'bg-[#13307A] text-white shadow dark:bg-white dark:text-[#0A1A3F]' : 'text-slate-600 hover:text-[#13307A] dark:text-slate-300 dark:hover:text-white'}`}>
          {l}{v && freeMonths > 0 && <span className={`ml-1.5 text-[11px] font-medium ${yearly ? 'text-emerald-300 dark:text-emerald-600' : 'text-emerald-600 dark:text-emerald-400'}`}>{freeMonths} month{freeMonths === 1 ? '' : 's'} free</span>}
        </button>
      ))}
    </div>
  );
}

function PlanCard({ plan, yearly, featured }) {
  const { cents, perMonth } = priceOf(plan, yearly);
  const cur = plan.currency || 'USD';
  return (
    <div className={`mk-lift relative flex h-full flex-col rounded-2xl border p-7 ${featured ? 'mk-card mk-lift border-transparent bg-[#0A1A3F] text-white shadow-[0_40px_80px_-40px_rgba(10,26,63,.9)] dark:bg-gradient-to-b dark:from-[#18306E] dark:to-[#0E1628] dark:ring-1 dark:ring-white/15' : 'mk-card mk-lift border-[#DDE2EA] bg-white dark:border-white/10 dark:bg-[#0E1628]'}`}>
      {featured && <span className="absolute -top-3 left-7 rounded-full bg-gradient-to-r from-[#E9EDF5] to-[#C5CCD8] px-3 py-1 text-[11px] font-bold tracking-wide text-[#0A1A3F] shadow">RECOMMENDED</span>}
      <h3 className={`text-base font-semibold ${featured ? 'text-white' : 'text-[#0A1A3F] dark:text-white'}`}>{plan.name}</h3>
      <p className="mt-5 flex items-baseline gap-1.5">
        <span className={`text-4xl font-semibold tracking-tight tabular-nums ${featured ? 'text-white' : 'text-[#0A1A3F] dark:text-white'}`}>{money(perMonth, cur)}</span>
        <span className={`text-sm ${featured ? 'text-blue-100/70' : 'text-slate-500 dark:text-slate-400'}`}>/ month</span>
      </p>
      <p className={`mt-1 text-xs ${featured ? 'text-blue-100/70' : 'text-slate-500 dark:text-slate-400'}`}>{yearly ? `${money(cents, cur)} billed yearly` : 'Billed monthly'}</p>
      <ul className="mt-6 space-y-2.5">
        {planLines(plan).map((l) => (
          <li key={l} className={`flex gap-2.5 text-sm ${featured ? 'text-blue-50/90' : 'text-slate-600 dark:text-slate-300'}`}><MkIcon name="check" className={`mt-0.5 h-4 w-4 shrink-0 ${featured ? 'text-[#C5CCD8]' : 'text-[#2F5BEA] dark:text-[#8FB0FF]'}`} />{l}</li>
        ))}
      </ul>
      <div className="mt-auto pt-8">
        <Link to="/register" className={featured ? 'mk-btn flex w-full items-center justify-center gap-2 rounded-lg bg-white py-3 text-sm font-semibold text-[#0A1A3F] transition hover:bg-blue-50' : `${mk.btnGhost} w-full`}>Start 14-day free trial</Link>
      </div>
    </div>
  );
}

/** Plans grouped by industry engine. Engines with no live platform show "Coming soon" and are not sold. */
export function PricingPlans({ plans, engines = ENGINE_ORDER }) {
  const [yearly, setYearly] = useState(false);
  const paid = plans.filter((p) => !p.isTrial);
  // Smallest yearly saving across paid plans, in months, so the label is true for every plan.
  const freeMonths = paid.length ? Math.max(0, Math.floor(1e-9 + Math.min(...paid.map((p) => (p.monthlyPriceCents ? 12 - p.yearlyPriceCents / p.monthlyPriceCents : 0))))) : 0;
  return (
    <div>
      <div className="flex justify-center"><IntervalSwitch yearly={yearly} onChange={setYearly} freeMonths={freeMonths} /></div>
      <div className="mt-14 space-y-20">
        {engines.map((engine) => {
          const list = paid.filter((p) => p.engines?.includes(engine)).sort((a, b) => (a.sortOrder ?? 0) - (b.sortOrder ?? 0));
          if (!list.length) return null;
          const status = engineStatus(engine);
          const names = platformsByEngine(engine).filter((p) => p.status !== STATUS.SOON).map((p) => p.name);
          return (
            <section key={engine} aria-labelledby={`plans-${engine}`}>
              <Reveal className="flex flex-wrap items-end justify-between gap-4">
                <div>
                  <div className="flex items-center gap-3"><span className="grid h-10 w-10 place-items-center rounded-xl text-white" style={{ background: `linear-gradient(145deg, ${ENGINE_TINT[engine].from}, ${ENGINE_TINT[engine].to})` }}><MkIcon name={ENGINE_COPY[engine].icon} /></span><h3 id={`plans-${engine}`} className="text-2xl font-semibold tracking-tight text-[#0A1A3F] dark:text-white">{ENGINE_COPY[engine].title}</h3><StatusBadge status={status} /></div>
                  <p className={`${mk.body} mt-3 max-w-2xl`}>{status === STATUS.SOON ? 'These platforms are still being built. Pricing will be confirmed at launch.' : `For ${names.join(', ')}.`}</p>
                </div>
              </Reveal>
              {status === STATUS.SOON ? (
                <Reveal className="mt-8 rounded-2xl border border-dashed border-[#C5CCD8] bg-white/50 p-8 text-center dark:border-white/15 dark:bg-white/[.02]">
                  <p className="text-sm text-slate-600 dark:text-slate-300">{list.map((p) => p.name).join(' · ')}</p>
                  <Link to="/help#contact" className="mt-4 inline-flex items-center gap-1.5 text-sm font-semibold text-[#13307A] dark:text-[#9DB6FF]">Get notified at launch <MkIcon name="arrow" className="h-4 w-4" /></Link>
                </Reveal>
              ) : (
                <div className="mt-8 grid gap-6 md:grid-cols-2 lg:grid-cols-3">
                  {list.map((p, i) => <Reveal key={p.key} delay={i * 80} className="h-full pt-3"><PlanCard plan={p} yearly={yearly} featured={list.length === 3 && i === 1} /></Reveal>)}
                </div>
              )}
            </section>
          );
        })}
      </div>
    </div>
  );
}
