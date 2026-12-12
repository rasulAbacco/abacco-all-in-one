import { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { useAuth } from '../../shared/auth/AuthContext.jsx';
import { BUSINESS_TYPES, isLaunched } from '../../shared/config/businessTypes.js';
import { ErrorText, Spinner } from '../../shared/ui/index.jsx';
import { AuthShell, AuthShowcase, AuthTrust, authField, authLabel } from '../../core/marketing/components/AuthShell.jsx';
import { IndustryImage } from '../../core/marketing/components/IndustryImage.jsx';
import { MkIcon } from '../../core/marketing/components/MkIcon.jsx';
import { ENGINE_TINT, mk } from '../../core/marketing/components/ui.js';
import { ENGINE_IMAGE } from '../../core/marketing/data/industries.js';
import { ENGINE_COPY, ENGINE_ORDER } from '../../core/marketing/data/platforms.js';
import { usePageMeta } from '../../core/marketing/hooks/usePageMeta.js';

const GROUPS = Object.values(BUSINESS_TYPES).reduce((a, t) => ({ ...a, [t.engine]: [...(a[t.engine] || []), t] }), {});
/** Live platforms of an industry (launch 'full'); the others are shown as coming soon and cannot be picked. */
const liveOf = (eng) => (GROUPS[eng] || []).filter((t) => isLaunched(t.key));

/**
 * Register (start a free trial). Same AuthContext register() call, fields and rules as before; only the layout is new.
 * The industry tiles pick the first live business type of that industry; the select then picks the exact type.
 * Only live platforms (Restaurant, Supermarket, Coffee shop, Pub & bar, Juice center, Fast food, Hardware store) can be chosen; the rest are marked coming soon and disabled
 * (the server refuses them too).
 */
export function Register() {
  usePageMeta('Start your free trial', 'Create your Abacco All-in-One account and start a 14-day free trial.');
  const { register } = useAuth();
  const navigate = useNavigate();
  const [f, setF] = useState({ accountName: '', name: '', email: '', password: '', businessName: '', businessType: 'RESTAURANT', acceptTerms: false, acceptBaa: false, timezone: Intl.DateTimeFormat().resolvedOptions().timeZone || 'America/New_York' });
  const [error, setError] = useState(null);
  const [busy, setBusy] = useState(false);
  const [show, setShow] = useState(false);
  const engine = BUSINESS_TYPES[f.businessType]?.engine;
  const isHealth = engine === 'health';
  const submit = async (e) => {
    e.preventDefault(); setBusy(true); setError(null);
    try { await register({ ...f, accountName: f.accountName || f.businessName, acceptBaa: isHealth ? f.acceptBaa : undefined }); navigate('/dashboard'); } catch (err) { setError(err); } finally { setBusy(false); }
  };
  const set = (k) => (e) => setF({ ...f, [k]: e.target.type === 'checkbox' ? e.target.checked : e.target.value });
  const pickEngine = (eng) => { const first = liveOf(eng)[0]; if (eng !== engine && first) setF({ ...f, businessType: first.key }); };

  return (
    <AuthShell testId="register" wide showcase={<AuthShowcase pinned={engine} eyebrow="14-day free trial · no card needed" title="Set up your business" accent="in minutes." />}>
      <span className="inline-flex w-fit items-center gap-2 rounded-full border border-[#DDE2EA] bg-white/70 px-3 py-1 text-xs font-medium text-slate-500 backdrop-blur dark:border-white/10 dark:bg-white/[.04] dark:text-slate-400">
        <MkIcon name="rocket" className="h-3.5 w-3.5 text-[#2F5BEA]" />14 days free · no card needed
      </span>
      <h1 className="mt-5 text-3xl font-semibold tracking-[-0.03em] sm:text-4xl">Start your <span className={mk.accent}>free trial</span></h1>
      <p className="mt-3 text-[15px] text-slate-500 dark:text-slate-400">Tell us about your business. You can add more branches and staff later.</p>

      <form onSubmit={submit} className="mt-8 space-y-5">
        <fieldset>
          <legend className={authLabel}>Your industry</legend>
          <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-4">
            {ENGINE_ORDER.filter((e) => GROUPS[e]).map((e) => {
              const on = e === engine;
              const soon = !liveOf(e).length;
              return (
                <button key={e} type="button" onClick={() => pickEngine(e)} aria-pressed={on} disabled={soon} title={soon ? 'Coming soon' : undefined}
                  className={`group flex flex-col items-center rounded-xl border p-2 pb-2.5 text-center transition disabled:cursor-not-allowed ${on
                    ? 'border-[#2F5BEA] bg-[#2F5BEA]/[.06] shadow-[0_0_0_3px_rgba(47,91,234,.14)] dark:border-[#7C9BFF] dark:bg-[#7C9BFF]/10'
                    : 'border-[#DDE2EA] bg-white hover:border-[#A9B4C6] disabled:hover:border-[#DDE2EA] dark:border-white/10 dark:bg-white/[.03] dark:hover:border-white/25'}`}>
                  <span className={`block w-full transition-transform duration-300 ${soon ? 'opacity-50 grayscale' : 'group-hover:scale-105'}`}><IndustryImage src={ENGINE_IMAGE[e]} alt="" icon={ENGINE_COPY[e].icon} tint={ENGINE_TINT[e]} size="sm" /></span>
                  <span className={`mt-1 text-xs leading-tight font-semibold ${on ? 'text-[#13307A] dark:text-white' : soon ? 'text-slate-400 dark:text-slate-500' : 'text-slate-600 dark:text-slate-300'}`}>{ENGINE_COPY[e].title}</span>
                  {soon && <span className="mt-1 rounded-full bg-amber-100 px-2 py-0.5 text-[10px] font-semibold text-amber-800 dark:bg-amber-400/15 dark:text-amber-300">Coming soon</span>}
                </button>
              );
            })}
          </div>
        </fieldset>

        <label className="block">
          <span className={authLabel}>Type of business</span>
          <span className="relative block">
            <select className={`${authField} appearance-none pr-10`} value={f.businessType} onChange={set('businessType')}>
              {ENGINE_ORDER.filter((e) => GROUPS[e]).map((eng) => <optgroup key={eng} label={ENGINE_COPY[eng].title}>{GROUPS[eng].map((t) => (isLaunched(t.key) ? <option key={t.key} value={t.key}>{t.name}</option> : <option key={t.key} value={t.key} disabled>{t.name} (coming soon)</option>))}</optgroup>)}
            </select>
            <MkIcon name="arrow" className="pointer-events-none absolute top-1/2 right-4 h-4 w-4 -translate-y-1/2 rotate-90 text-slate-400" />
          </span>
          <span className="mt-1.5 block text-xs text-slate-400">Live now: Restaurant, Supermarket, Coffee shop, Pub &amp; bar, Juice center, Fast food and Hardware store. Other platforms are coming soon.</span>
        </label>

        <div className="grid gap-5 sm:grid-cols-2">
          <label className="block"><span className={authLabel}>Business name</span><input className={authField} required placeholder="e.g. Blue Lagoon Café" value={f.businessName} onChange={set('businessName')} /></label>
          <label className="block"><span className={authLabel}>Your name</span><input className={authField} required autoComplete="name" placeholder="Full name" value={f.name} onChange={set('name')} /></label>
        </div>
        <label className="block">
          <span className={authLabel}>Email</span>
          <span className="relative block">
            <MkIcon name="mail" className="pointer-events-none absolute top-1/2 left-4 h-[18px] w-[18px] -translate-y-1/2 text-slate-400" />
            <input className={`${authField} pl-11`} type="email" required autoComplete="username" placeholder="you@business.com" value={f.email} onChange={set('email')} />
          </span>
        </label>
        <label className="block">
          <span className={authLabel}>Password</span>
          <span className="relative block">
            <MkIcon name="lock" className="pointer-events-none absolute top-1/2 left-4 h-[18px] w-[18px] -translate-y-1/2 text-slate-400" />
            <input className={`${authField} pr-12 pl-11`} type={show ? 'text' : 'password'} required autoComplete="new-password" placeholder="Create a password" value={f.password} onChange={set('password')} />
            <button type="button" onClick={() => setShow((s) => !s)} aria-label={show ? 'Hide password' : 'Show password'} className="absolute top-1/2 right-3 grid h-8 w-8 -translate-y-1/2 place-items-center rounded-lg text-slate-400 hover:text-slate-600 dark:hover:text-white"><MkIcon name={show ? 'eyeOff' : 'eye'} className="h-[18px] w-[18px]" /></button>
          </span>
          <span className="mt-1.5 block text-xs text-slate-400">At least 10 characters with letters and numbers.</span>
        </label>

        <div className="space-y-3">
          <label className="flex items-start gap-3 text-sm text-slate-600 dark:text-slate-300">
            <input type="checkbox" checked={f.acceptTerms} onChange={set('acceptTerms')} className="mt-0.5 h-4 w-4 shrink-0 rounded accent-[#13307A]" />
            <span>I accept the Terms of Service and Privacy Policy.</span>
          </label>
          {isHealth && (
            <label className="flex items-start gap-3 text-sm text-slate-600 dark:text-slate-300">
              <input type="checkbox" checked={f.acceptBaa} onChange={set('acceptBaa')} className="mt-0.5 h-4 w-4 shrink-0 rounded accent-[#13307A]" />
              <span>I accept the Business Associate Agreement (required for healthcare data).</span>
            </label>
          )}
        </div>
        <ErrorText error={error} />
        <button type="submit" disabled={busy} className={`${mk.btnPrimary} w-full !rounded-xl !py-3.5 disabled:opacity-70`}>
          {busy && <Spinner small />}Create account{!busy && <MkIcon name="arrow" className="h-4 w-4" />}
        </button>
        <p className="text-center text-sm text-slate-500 dark:text-slate-400">Already have an account? <Link className="font-semibold text-[#13307A] hover:underline dark:text-[#AFC2FF]" to="/login">Sign in</Link></p>
      </form>
      <AuthTrust />
    </AuthShell>
  );
}
