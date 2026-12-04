import { createContext, useContext, useEffect, useMemo, useState } from 'react';
import { NavLink, Navigate, Route, Routes } from 'react-router-dom';
import { papi, platformRefresh, platformSession } from './platformApi.js';
import { Button, ErrorText, Input, Spinner } from '../shared/ui/index.jsx';
import { PlatformDashboard } from './pages/PlatformDashboard.jsx';
import { Accounts, AccountDetail } from './pages/Accounts.jsx';
import { Subscriptions } from './pages/Subscriptions.jsx';
import { Plans } from './pages/Plans.jsx';
import { Admins } from './pages/Admins.jsx';
import { Audit } from './pages/Audit.jsx';
import { Monitoring } from './pages/Monitoring.jsx';
import { SystemPage } from './pages/SystemPage.jsx';

const Ctx = createContext(null);
export const usePlatform = () => useContext(Ctx);

const MENU = [
  { to: 'dashboard', label: 'Overview', perm: 'dashboard.view' }, { to: 'accounts', label: 'Accounts', perm: 'accounts.view' },
  { to: 'subscriptions', label: 'Subscriptions', perm: 'subscriptions.view' }, { to: 'plans', label: 'Plans', perm: 'plans.view' },
  { to: 'admins', label: 'Admin users', perm: 'admins.manage' }, { to: 'audit', label: 'Audit log', perm: 'audit.view' },
  { to: 'monitoring', label: 'Monitoring', perm: 'monitoring.view' }, { to: 'system', label: 'System', perm: 'system.manage' },
];

/** Platform Admin (Abacco staff). Separate login, token, cookie and permission set from the tenant app. */
export function PlatformApp({ basePath }) {
  const [state, setState] = useState({ status: 'loading', admin: null, mfaSetupRequired: false });
  const apply = (d) => { platformSession.setToken(d.accessToken); setState({ status: 'ready', admin: d.admin, mfaSetupRequired: !!d.mfaSetupRequired }); };
  useEffect(() => {
    let alive = true;
    platformRefresh().then((d) => alive && apply(d)).catch(() => alive && setState({ status: 'anonymous' }));
    const off = platformSession.onExpired(() => setState({ status: 'anonymous' }));
    return () => { alive = false; off(); };
  }, []);
  const value = useMemo(() => ({
    ...state,
    can: (p) => { const perms = state.admin?.permissions || []; return perms.includes('*') || perms.includes(p); },
    apply,
    async logout() { await papi.post('/auth/logout', {}).catch(() => {}); platformSession.setToken(null); setState({ status: 'anonymous' }); },
  }), [state]);

  useEffect(() => { document.title = 'Abacco HQ'; }, []);
  if (state.status === 'loading') return <div className="grid h-screen place-items-center"><Spinner /></div>;
  if (state.status !== 'ready') return <PlatformLogin onDone={apply} />;
  if (state.mfaSetupRequired) return <Ctx.Provider value={value}><MfaSetup /></Ctx.Provider>;
  const items = MENU.filter((m) => value.can(m.perm));
  return (
    <Ctx.Provider value={value}>
      <div className="flex min-h-screen" style={{ '--brand': '#0F172A' }}>
        <aside className="w-56 shrink-0 bg-slate-900 p-3 text-slate-200">
          <div className="mb-4 px-2 text-lg font-semibold text-white">Abacco HQ</div>
          <nav className="space-y-1">{items.map((m) => <NavLink key={m.to} to={`${basePath}/${m.to}`} className={({ isActive }) => `block rounded-lg px-3 py-2 text-sm ${isActive ? 'bg-slate-700 text-white' : 'hover:bg-slate-800'}`}>{m.label}</NavLink>)}</nav>
          <div className="mt-6 border-t border-slate-700 px-2 pt-3 text-xs text-slate-400">{state.admin.name}<br />{state.admin.role.replace('_', ' ').toLowerCase()}<button className="mt-2 block underline" onClick={value.logout}>Sign out</button></div>
        </aside>
        <main className="min-w-0 flex-1 bg-slate-50 p-6">
          <Routes>
            <Route path={basePath} element={<Navigate to={`${basePath}/${items[0]?.to || 'dashboard'}`} replace />} />
            <Route path={`${basePath}/dashboard`} element={<PlatformDashboard />} />
            <Route path={`${basePath}/accounts`} element={<Accounts basePath={basePath} />} />
            <Route path={`${basePath}/accounts/:id`} element={<AccountDetail />} />
            <Route path={`${basePath}/subscriptions`} element={<Subscriptions />} />
            <Route path={`${basePath}/plans`} element={<Plans />} />
            <Route path={`${basePath}/admins`} element={<Admins />} />
            <Route path={`${basePath}/audit`} element={<Audit />} />
            <Route path={`${basePath}/monitoring`} element={<Monitoring />} />
            <Route path={`${basePath}/system`} element={<SystemPage />} />
            <Route path="*" element={<p className="text-sm text-slate-500">Not found.</p>} />
          </Routes>
        </main>
      </div>
    </Ctx.Provider>
  );
}

function Frame({ title, children }) {
  return <div className="grid min-h-screen place-items-center bg-slate-900 p-4"><div className="w-full max-w-sm rounded-2xl bg-white p-6 shadow-xl" style={{ '--brand': '#0F172A' }}><h1 className="mb-4 text-xl font-semibold">{title}</h1>{children}</div></div>;
}

function PlatformLogin({ onDone }) {
  const [f, setF] = useState({ email: '', password: '', code: '' });
  const [mfaToken, setMfaToken] = useState(null);
  const [error, setError] = useState(null);
  const [busy, setBusy] = useState(false);
  const submit = async (e) => {
    e.preventDefault(); setBusy(true); setError(null);
    try {
      const r = mfaToken ? await papi.post('/auth/mfa/verify', { mfaToken, code: f.code }) : await papi.post('/auth/login', { email: f.email, password: f.password });
      if (r.data.mfaRequired) setMfaToken(r.data.mfaToken); else onDone(r.data);
    } catch (err) { setError(err); } finally { setBusy(false); }
  };
  return (
    <Frame title="Abacco HQ sign in">
      <form onSubmit={submit} className="space-y-3">
        {!mfaToken ? <><Input label="Email" type="email" autoComplete="username" value={f.email} onChange={(e) => setF({ ...f, email: e.target.value })} /><Input label="Password" type="password" autoComplete="current-password" value={f.password} onChange={(e) => setF({ ...f, password: e.target.value })} /></>
          : <Input label="6-digit code from your authenticator" inputMode="numeric" autoComplete="one-time-code" value={f.code} onChange={(e) => setF({ ...f, code: e.target.value })} />}
        <ErrorText error={error} />
        <Button className="w-full" loading={busy} type="submit">{mfaToken ? 'Verify' : 'Sign in'}</Button>
      </form>
    </Frame>
  );
}

function MfaSetup() {
  const { apply, logout } = usePlatform();
  const [setup, setSetup] = useState(null);
  const [code, setCode] = useState('');
  const [error, setError] = useState(null);
  useEffect(() => { papi.post('/auth/mfa/setup', {}).then((r) => setSetup(r.data)).catch(setError); }, []);
  const enable = async () => { setError(null); try { const r = await papi.post('/auth/mfa/enable', { code }); apply(r.data); } catch (e) { setError(e); } };
  return (
    <Frame title="Set up two-factor sign-in">
      <p className="mb-3 text-sm text-slate-600">Platform admins must use an authenticator app. Scan the code, then enter the 6-digit number.</p>
      {setup ? <><img src={setup.qrDataUrl} alt="Authenticator QR code" className="mx-auto h-44 w-44" /><p className="my-2 break-all text-center font-mono text-xs">{setup.secret}</p></> : <Spinner />}
      <Input label="Code" inputMode="numeric" value={code} onChange={(e) => setCode(e.target.value)} />
      <ErrorText error={error} />
      <div className="mt-3 flex gap-2"><Button className="flex-1" disabled={code.length !== 6} onClick={enable}>Turn on</Button><Button variant="secondary" onClick={logout}>Sign out</Button></div>
    </Frame>
  );
}
