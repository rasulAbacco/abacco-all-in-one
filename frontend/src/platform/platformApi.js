/**
 * Platform Admin API client. Completely separate from the tenant client: its own in-memory token, its own
 * refresh cookie (scoped to /platform/api/v1/auth) and no X-Business-Id. A tenant token is never sent here.
 */
import { ApiError, newKey } from '../shared/api/client.js';

const BASE = `${import.meta.env.VITE_API_URL || ''}/platform/api/v1`;
let token = null;
let refreshing = null;
const expired = new Set();

export const platformSession = {
  setToken(t) { token = t; },
  onExpired(fn) { expired.add(fn); return () => expired.delete(fn); },
};

export function platformRefresh() {
  if (!refreshing) {
    refreshing = fetch(`${BASE}/auth/refresh`, { method: 'POST', credentials: 'include', headers: { 'X-Requested-With': 'abacco' } })
      .then(async (r) => {
        const body = await r.json().catch(() => ({}));
        if (!r.ok) throw new ApiError(r.status, body);
        token = body.data.accessToken;
        return body.data;
      })
      .finally(() => { setTimeout(() => { refreshing = null; }, 0); });
  }
  return refreshing;
}

async function call(method, path, { query, body, idempotent } = {}) {
  const qs = query ? `?${new URLSearchParams(Object.entries(query).filter(([, v]) => v !== undefined && v !== null && v !== '')).toString()}` : '';
  const headers = { 'X-Requested-With': 'abacco' };
  if (body !== undefined) headers['Content-Type'] = 'application/json';
  if (idempotent) headers['Idempotency-Key'] = typeof idempotent === 'string' ? idempotent : newKey();
  const send = () => fetch(`${BASE}${path}${qs}`, { method, credentials: 'include', headers: { ...headers, ...(token ? { Authorization: `Bearer ${token}` } : {}) }, body: body === undefined ? undefined : JSON.stringify(body) });
  let res = await send();
  if (res.status === 401 && !path.startsWith('/auth/')) {
    try { await platformRefresh(); res = await send(); } catch { expired.forEach((fn) => fn()); }
  }
  const data = res.status === 204 ? null : await res.json().catch(() => null);
  if (!res.ok) throw new ApiError(res.status, data);
  return data;
}

export const papi = {
  get: (p, o) => call('GET', p, o),
  post: (p, body, o) => call('POST', p, { ...o, body }),
  patch: (p, body, o) => call('PATCH', p, { ...o, body }),
  put: (p, body, o) => call('PUT', p, { ...o, body }),
};
