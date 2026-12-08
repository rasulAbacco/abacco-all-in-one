import { useState } from 'react';
import { Link, Navigate, useLocation, useNavigate } from 'react-router-dom';
import { useAuth } from '../../../shared/auth/AuthContext.jsx';
import { ErrorText, Spinner } from '../../../shared/ui/index.jsx';
import { AuthShell, AuthShowcase, AuthTrust, authField, authLabel } from '../components/AuthShell.jsx';
import { MkIcon } from '../components/MkIcon.jsx';
import { mk } from '../components/ui.js';
import { usePageMeta } from '../hooks/usePageMeta.js';

/** Only same-app paths are allowed as a return address (never another site, never the sign-in page itself). */
export function safeReturnPath(from) {
  if (typeof from !== 'string' || !from.startsWith('/') || from.startsWith('//') || from.startsWith('/\\')) return '/dashboard';
  if (from === '/' || from === '/login' || from === '/register') return '/dashboard';
  return from;
}


/**
 * Sign In. Uses the existing AuthContext (same /auth/login and /auth/mfa/verify calls, same in-memory token and
 * refresh cookie, same entitlements). After sign-in it goes to the page the user was sent from, else /dashboard;
 * the existing guards then route by business and role (business picker, permissions).
 */
export function SignInPage() {
  usePageMeta('Sign in', 'Sign in to your Abacco All-in-One account.');
  const { status, login, verifyMfa } = useAuth();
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
    <AuthShell testId="sign-in" showcase={<AuthShowcase title="Your till, kitchen and back office," accent="all in one place." />}>
      <span className="inline-flex w-fit items-center gap-2 rounded-full border border-[#DDE2EA] bg-white/70 px-3 py-1 text-xs font-medium text-slate-500 backdrop-blur dark:border-white/10 dark:bg-white/[.04] dark:text-slate-400">
        <span className="h-1.5 w-1.5 rounded-full bg-emerald-500 mk-pulse" />{mfaToken ? 'Step 2 of 2' : 'Secure sign-in'}
      </span>
      <h1 className="mt-5 text-3xl font-semibold tracking-[-0.03em] sm:text-4xl">{mfaToken ? 'Two-step verification' : <>Welcome <span className={mk.accent}>back</span></>}</h1>
      <p className="mt-3 text-[15px] text-slate-500 dark:text-slate-400">{mfaToken ? 'Enter the 6-digit code from your authenticator app, or a backup code.' : 'Sign in to manage your business.'}</p>

      {status === 'loading' ? (
        <div className="mt-10 flex items-center gap-3 text-sm text-slate-500"><Spinner small /> Checking your session…</div>
      ) : (
        <form onSubmit={submit} className="mt-9 space-y-5" noValidate={false}>
          {!mfaToken ? (
            <>
              <label className="block">
                <span className={authLabel}>Email</span>
                <span className="relative block">
                  <MkIcon name="mail" className="pointer-events-none absolute top-1/2 left-4 h-[18px] w-[18px] -translate-y-1/2 text-slate-400" />
                  <input className={`${authField} pl-11`} type="email" autoComplete="username" required placeholder="you@business.com" value={form.email} onChange={(e) => setForm({ ...form, email: e.target.value })} />
                </span>
              </label>
              <label className="block">
                <span className={`${authLabel} flex items-center justify-between`}>Password<Link to="/help" className="text-xs font-medium text-[#13307A] hover:underline dark:text-[#AFC2FF]">Forgot password?</Link></span>
                <span className="relative block">
                  <MkIcon name="lock" className="pointer-events-none absolute top-1/2 left-4 h-[18px] w-[18px] -translate-y-1/2 text-slate-400" />
                  <input className={`${authField} pr-12 pl-11`} type={show ? 'text' : 'password'} autoComplete="current-password" required placeholder="••••••••" value={form.password} onChange={(e) => setForm({ ...form, password: e.target.value })} />
                  <button type="button" onClick={() => setShow((s) => !s)} aria-label={show ? 'Hide password' : 'Show password'} className="absolute top-1/2 right-3 grid h-8 w-8 -translate-y-1/2 place-items-center rounded-lg text-slate-400 hover:text-slate-600 dark:hover:text-white"><MkIcon name={show ? 'eyeOff' : 'eye'} className="h-[18px] w-[18px]" /></button>
                </span>
              </label>
            </>
          ) : (
            <label className="block">
              <span className={authLabel}>6-digit code or backup code</span>
              <input className={`${authField} text-center text-lg tracking-[0.4em]`} inputMode="numeric" autoComplete="one-time-code" required autoFocus placeholder="••••••" value={form.code} onChange={(e) => setForm({ ...form, code: e.target.value })} />
            </label>
          )}
          <ErrorText error={error} />
          <button type="submit" disabled={busy} className={`${mk.btnPrimary} w-full !rounded-xl !py-3.5 disabled:opacity-70`}>
            {busy && <Spinner small />}{mfaToken ? 'Verify' : 'Login'}{!busy && <MkIcon name="arrow" className="h-4 w-4" />}
          </button>
          {mfaToken ? (
            <button type="button" className="w-full text-center text-sm text-slate-500 hover:text-[#13307A] dark:hover:text-white" onClick={() => { setMfaToken(null); setForm({ ...form, code: '' }); }}>← Back to sign in</button>
          ) : (
            <>
              <div className="flex items-center gap-3 text-xs text-slate-400"><span className="h-px flex-1 bg-[#DDE2EA] dark:bg-white/10" />New to Abacco?<span className="h-px flex-1 bg-[#DDE2EA] dark:bg-white/10" /></div>
              <Link to="/register" className={`${mk.btnGhost} w-full !rounded-xl !py-3.5`}>Start a 14-day free trial</Link>
            </>
          )}
        </form>
      )}
      <AuthTrust />
    </AuthShell>
  );
}
