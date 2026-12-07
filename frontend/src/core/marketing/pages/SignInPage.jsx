import { useState } from 'react';
import { Link, Navigate, useLocation, useNavigate } from 'react-router-dom';
import { useAuth } from '../../../shared/auth/AuthContext.jsx';
import { useShellStore } from '../../../store/session.store.js';
import { ErrorText, Spinner } from '../../../shared/ui/index.jsx';
import { BrandMark, ThemeToggle } from '../../../layouts/PublicLayout.jsx';
import { MkIcon } from '../components/MkIcon.jsx';
import { mk } from '../components/ui.js';
import { COMPANY } from '../data/company.js';
import { usePageMeta } from '../hooks/usePageMeta.js';
import '../marketing.css';

/** Only same-app paths are allowed as a return address (never another site, never the sign-in page itself). */
export function safeReturnPath(from) {
  if (typeof from !== 'string' || !from.startsWith('/') || from.startsWith('//') || from.startsWith('/\\')) return '/dashboard';
  if (from === '/' || from === '/login' || from === '/register') return '/dashboard';
  return from;
}

const field = 'w-full rounded-2xl border border-slate-200 bg-white px-4 py-3 text-[15px] text-[#0B1B3F] shadow-[0_1px_2px_rgba(11,27,63,.04)] outline-none transition placeholder:text-slate-400 focus:border-[#2F5BEA]/60 focus:shadow-[0_0_0_4px_rgba(47,91,234,.12)] dark:border-white/10 dark:bg-white/5 dark:text-white dark:placeholder:text-slate-500';

/**
 * Sign In. Uses the existing AuthContext (same /auth/login and /auth/mfa/verify calls, same in-memory token and
 * refresh cookie, same entitlements). After sign-in it goes to the page the user was sent from, else /dashboard;
 * the existing guards then route by business and role (business picker, permissions).
 */
export function SignInPage() {
  usePageMeta('Sign in', 'Sign in to your Abacco All-in-One account.');
  const { status, login, verifyMfa } = useAuth();
  const { theme } = useShellStore();
  const navigate = useNavigate();
  const location = useLocation();
  const to = safeReturnPath(location.state?.from);
  const [form, setForm] = useState({ email: '', password: '', code: '' });
  const [mfaToken, setMfaToken] = useState(null);
  const [error, setError] = useState(null);
  const [busy, setBusy] = useState(false);
  const [show, setShow] = useState(false);

  // Already signed in (session restored from the refresh cookie): straight into the app.
  if (status === 'ready' && !busy) return <Navigate to={to} replace />;

  const submit = async (e) => {
    e.preventDefault();
    setBusy(true);
    setError(null);
    try {
      if (mfaToken) {
        await verifyMfa(mfaToken, form.code);
        navigate(to, { replace: true });
        return;
      }
      const r = await login(form.email, form.password);
      if (r.mfaToken) setMfaToken(r.mfaToken);
      else navigate(to, { replace: true });
    } catch (err) {
      setError(err);
    } finally {
      setBusy(false);
    }
  };

  return (
    <div data-testid="sign-in" className={`mk-root grid min-h-screen bg-white text-[#0B1B3F] lg:grid-cols-[1fr_1.05fr] dark:bg-[#050A18] dark:text-slate-100 ${theme === 'dark' ? 'pos-dark' : 'pos-light'}`}>
      {/* Form */}
      <div className="flex flex-col px-6 py-6 sm:px-12">
        <div className="flex items-center justify-between">
          <BrandMark />
          <div className="flex items-center gap-2"><Link to="/" className="hidden rounded-full px-3 py-2 text-sm font-medium text-slate-500 hover:text-[#13307A] sm:inline dark:text-slate-400 dark:hover:text-white">← Back to website</Link><ThemeToggle /></div>
        </div>
        <div className="mx-auto flex w-full max-w-sm flex-1 flex-col justify-center py-12">
          <h1 className="text-3xl font-semibold tracking-[-0.03em] sm:text-4xl">{mfaToken ? 'Two-step verification' : <>Welcome <span className={mk.serif}>back</span></>}</h1>
          <p className="mt-3 text-[15px] text-slate-500 dark:text-slate-400">{mfaToken ? 'Enter the 6-digit code from your authenticator app, or a backup code.' : 'Sign in to manage your business.'}</p>

          {status === 'loading' ? (
            <div className="mt-10 flex items-center gap-3 text-sm text-slate-500"><Spinner small /> Checking your session…</div>
          ) : (
            <form onSubmit={submit} className="mt-10 space-y-5" noValidate={false}>
              {!mfaToken ? (
                <>
                  <label className="block">
                    <span className="mb-2 block text-sm font-medium text-slate-600 dark:text-slate-300">Email</span>
                    <input className={field} type="email" autoComplete="username" required placeholder="you@business.com" value={form.email} onChange={(e) => setForm({ ...form, email: e.target.value })} />
                  </label>
                  <label className="block">
                    <span className="mb-2 flex items-center justify-between text-sm font-medium text-slate-600 dark:text-slate-300">Password<Link to="/help" className="text-xs font-medium text-[#13307A] hover:underline dark:text-[#9DB6FF]">Forgot password?</Link></span>
                    <span className="relative block">
                      <input className={`${field} pr-12`} type={show ? 'text' : 'password'} autoComplete="current-password" required placeholder="••••••••" value={form.password} onChange={(e) => setForm({ ...form, password: e.target.value })} />
                      <button type="button" onClick={() => setShow((s) => !s)} aria-label={show ? 'Hide password' : 'Show password'} className="absolute top-1/2 right-3 grid h-8 w-8 -translate-y-1/2 place-items-center rounded-lg text-slate-400 hover:text-slate-600 dark:hover:text-white"><MkIcon name={show ? 'eyeOff' : 'eye'} className="h-[18px] w-[18px]" /></button>
                    </span>
                  </label>
                </>
              ) : (
                <label className="block">
                  <span className="mb-2 block text-sm font-medium text-slate-600 dark:text-slate-300">6-digit code or backup code</span>
                  <input className={`${field} tracking-[0.3em]`} inputMode="numeric" autoComplete="one-time-code" required autoFocus placeholder="••••••" value={form.code} onChange={(e) => setForm({ ...form, code: e.target.value })} />
                </label>
              )}
              <ErrorText error={error} />
              <button type="submit" disabled={busy} className={`${mk.btnPrimary} w-full !py-3.5 disabled:opacity-70`}>
                {busy && <Spinner small />}{mfaToken ? 'Verify' : 'Login'}
              </button>
              {mfaToken ? (
                <button type="button" className="w-full text-center text-sm text-slate-500 hover:text-[#13307A] dark:hover:text-white" onClick={() => { setMfaToken(null); setForm({ ...form, code: '' }); }}>← Back to sign in</button>
              ) : (
                <p className="text-center text-sm text-slate-500 dark:text-slate-400">New to Abacco? <Link to="/register" className="font-semibold text-[#13307A] hover:underline dark:text-[#9DB6FF]">Start a free trial</Link></p>
              )}
            </form>
          )}
        </div>
        <p className="text-center text-xs text-slate-400">Need help? <a href={`mailto:${COMPANY.email}`} className="hover:text-[#13307A] dark:hover:text-white">{COMPANY.email}</a> · {COMPANY.phone}</p>
      </div>

      {/* Brand panel */}
      <div className="relative hidden overflow-hidden bg-[#0B1B3F] lg:block dark:bg-[#081024]">
        <div className="pointer-events-none absolute inset-0 bg-[radial-gradient(60%_50%_at_70%_20%,rgba(76,123,255,.45),transparent),radial-gradient(40%_40%_at_10%_90%,rgba(201,165,76,.18),transparent)]" />
        <div className="mk-grid-lines pointer-events-none absolute inset-0 opacity-40" />
        <div className="relative flex h-full flex-col justify-center px-16 py-16">
          <p className="text-xs font-semibold tracking-[0.2em] text-blue-200/70 uppercase">Abacco All-in-One</p>
          <h2 className="mt-5 max-w-md text-4xl leading-tight font-semibold tracking-[-0.03em] text-white">Your till, kitchen and back office, <span className="font-['Iowan_Old_Style','Palatino_Linotype',Georgia,serif] font-normal italic text-[#AFC6FF]">all in one place.</span></h2>
          <ul className="mt-10 space-y-4">
            {[['offline', 'Keeps selling offline and syncs automatically'], ['shield', 'Two-step sign-in and role-based access'], ['realtime', 'Orders, stock and reports update live']].map(([i, t]) => (
              <li key={t} className="flex items-center gap-3 text-[15px] text-blue-50/85"><span className="grid h-9 w-9 place-items-center rounded-xl bg-white/10 text-[#E6CB7E]"><MkIcon name={i} className="h-[18px] w-[18px]" /></span>{t}</li>
            ))}
          </ul>
          <div className="mk-stage mt-14 max-w-md">
            <div className="mk-float rounded-2xl border border-white/10 bg-white/[.06] p-5 backdrop-blur" style={{ transform: 'rotateX(10deg) rotateY(-12deg)' }}>
              <div className="flex items-center justify-between text-xs text-blue-100/70"><span>Today's sales</span><span className="rounded-full bg-emerald-400/15 px-2 py-0.5 text-emerald-300">● Synced</span></div>
              <div className="mt-4 flex h-16 items-end gap-1.5">{[30, 45, 38, 60, 52, 70, 64, 85, 76, 92].map((h, i) => <span key={i} className="mk-bar flex-1 rounded-t bg-gradient-to-t from-[#2F5BEA] to-[#AFC6FF]" style={{ height: `${h}%`, animationDelay: `${i * 70}ms` }} />)}</div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
