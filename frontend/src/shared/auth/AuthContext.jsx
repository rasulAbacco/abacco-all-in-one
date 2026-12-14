import { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';
import { api, refreshSession, session } from '../api/client.js';
import { clearOfflineSession, loadOfflineSession, saveOfflineSession } from '../../offline/db.js';

const withTimeout = (p, ms) => Promise.race([p, new Promise((_, rej) => setTimeout(() => rej(new Error('timeout')), ms))]);
/** A failed refresh only means "no network" when the request never got an answer (fetch TypeError or timeout) or the browser is offline. */
const isNetworkError = (e) => e instanceof TypeError || e?.name === 'TimeoutError' || e?.name === 'AbortError' || (typeof navigator !== 'undefined' && navigator.onLine === false);

const AuthCtx = createContext(null);

/**
 * Session state: user, businesses, active business and its entitlements (/me/entitlements → modules,
 * permissions, plan state, theme). Permissions here only shape the UI; the server enforces them.
 */
export function AuthProvider({ children }) {
  const [state, setState] = useState({ status: 'loading', user: null, businesses: [], ent: null });

  const loadEntitlements = useCallback(async (businesses) => {
    let bid = session.getBusiness();
    if (!businesses.some((b) => b.id === bid)) bid = businesses.length === 1 ? businesses[0].id : null;
    session.setBusiness(bid);
    if (!bid) return null;
    const r = await api.get('/me/entitlements');
    return r.data;
  }, []);

  const applySession = useCallback(async (data) => {
    session.setToken(data.accessToken);
    const ent = await loadEntitlements(data.businesses);
    setState({ status: 'ready', user: data.user, businesses: data.businesses, ent, offline: false });
    // Profile for offline reloads (no tokens). A failed write only means no offline sign-in this time.
    if (ent) saveOfflineSession({ user: data.user, businesses: data.businesses, ent }).catch(() => {});
    return ent;
  }, [loadEntitlements]);

  useEffect(() => {
    let alive = true;
    const anonymous = () => alive && setState((s) => ({ ...s, status: 'anonymous' }));
    refreshSession().then((data) => alive && applySession(data)).catch(async (err) => {
      // Page reloaded while offline: reopen with the last profile on this device so the till keeps selling
      // (sales queue in the outbox). The server is not asked for anything until the connection is back.
      if (!isNetworkError(err)) { clearOfflineSession().catch(() => {}); return anonymous(); }
      const cached = await withTimeout(loadOfflineSession(), 3000).catch(() => null);
      if (!alive) return;
      if (!cached?.ent) return anonymous();
      session.setBusiness(cached.ent.businessId);
      setState({ status: 'ready', user: cached.user, businesses: cached.businesses, ent: cached.ent, offline: true });
    });
    const off = session.onExpired(() => { clearOfflineSession().catch(() => {}); setState({ status: 'anonymous', user: null, businesses: [], ent: null }); });
    return () => { alive = false; off(); };
  }, [applySession]);

  // Back online after an offline start: get a real session (the refresh cookie is still there) and fresh entitlements.
  useEffect(() => {
    if (!state.offline) return undefined;
    const up = () => refreshSession().then(applySession).catch((err) => { if (!isNetworkError(err)) setState({ status: 'anonymous', user: null, businesses: [], ent: null }); });
    window.addEventListener('online', up);
    if (navigator.onLine) up();
    return () => window.removeEventListener('online', up);
  }, [state.offline, applySession]);

  const value = useMemo(() => ({
    ...state,
    can: (perm) => {
      const p = state.ent?.permissions || [];
      return p.includes('*') || p.includes(perm) || p.some((x) => x.endsWith('.*') && perm.startsWith(x.slice(0, -1)));
    },
    hasModule: (m) => !!state.ent?.modules?.includes(m),
    async login(email, password) {
      const r = await api.post('/auth/login', { email, password }, { business: false });
      if (r.data.mfaRequired) return { mfaToken: r.data.mfaToken };
      await applySession(r.data);
      return { ok: true };
    },
    async verifyMfa(mfaToken, code) { const r = await api.post('/auth/mfa/verify', { mfaToken, code }, { business: false }); await applySession(r.data); },
    async register(input) { const r = await api.post('/auth/register', input, { business: false }); await applySession(r.data); },
    async selectBusiness(id) {
      session.setBusiness(id);
      const r = await api.get('/me/entitlements');
      setState((s) => ({ ...s, ent: r.data }));
    },
    /** Re-reads the user's businesses (e.g. after adding one) without signing out. */
    async refreshBusinesses() {
      const r = await api.get('/businesses', { business: false });
      const list = r.data;
      setState((s) => ({ ...s, businesses: list }));
      return list;
    },
    async reloadEntitlements() { const r = await api.get('/me/entitlements'); setState((s) => ({ ...s, ent: r.data })); },
    async logout() {
      await api.post('/auth/logout', {}, { business: false }).catch(() => {});
      session.setToken(null); session.setBusiness(null);
      clearOfflineSession().catch(() => {});
      setState({ status: 'anonymous', user: null, businesses: [], ent: null });
    },
  }), [state, applySession]);

  return <AuthCtx.Provider value={value}>{children}</AuthCtx.Provider>;
}

export const useAuth = () => useContext(AuthCtx);
