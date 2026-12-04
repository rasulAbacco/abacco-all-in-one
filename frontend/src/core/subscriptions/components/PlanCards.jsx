import { money } from '../../../shared/utils/format.js';
import { planPrice } from '../utils/checkout.js';

/**
 * Plan choice cards. Plans come from the server (seeded from config/plans.js, editable in Platform Admin).
 * `trial` adds a "Free trial" card first (used when adding a business).
 */
export function PlanCards({ plans, interval, value, onChange, trial, currentKey }) {
  const card = (key, title, price, sub, extra) => {
    const selected = value === key;
    const current = currentKey === key;
    return (
      <button key={key} type="button" role="radio" aria-checked={selected} disabled={current} onClick={() => onChange(key)}
        className={`flex h-full flex-col rounded-2xl border p-4 text-left transition ${selected ? 'border-[var(--brand)] ring-2 ring-[var(--brand)]' : 'border-slate-200 dark:border-white/10 hover:border-slate-400'} ${current ? 'cursor-default opacity-60' : ''}`}>
        <span className="flex items-center justify-between gap-2"><span className="font-semibold">{title}</span>{current && <span className="text-xs text-slate-500 dark:text-slate-400">Current plan</span>}</span>
        <span className="mt-2 text-2xl font-semibold tabular-nums">{price}</span>
        <span className="text-xs text-slate-500 dark:text-slate-400">{sub}</span>
        {extra && <span className="mt-3 text-xs text-slate-600 dark:text-slate-300">{extra}</span>}
      </button>
    );
  };
  return (
    <div role="radiogroup" aria-label="Plan" className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
      {trial && card('trial', 'Free trial', money(0, 'USD'), `${trial.days} days, all features`, 'No card needed. Upgrade any time from Plan & billing.')}
      {plans.map((p) => {
        const { cents, perMonthCents } = planPrice(p, interval);
        const modules = p.modules?.includes('*') ? 'All modules' : `${p.modules?.length || 0} modules`;
        return card(p.key, p.name, money(cents, p.currency), interval === 'YEARLY' ? `per year (${money(perMonthCents, p.currency)}/month)` : 'per month',
          `${modules} · up to ${p.maxUsers} users · ${p.maxDevices} devices · ${p.maxBranches} branch${p.maxBranches === 1 ? '' : 'es'}`);
      })}
    </div>
  );
}
