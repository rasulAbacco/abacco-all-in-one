/**
 * API client. Access token lives in memory only (never localStorage); the refresh token is an httpOnly cookie
 * scoped to /api/v1/auth, so XSS cannot read either. On 401 TOKEN_EXPIRED the client refreshes once and retries.
 * The active business is sent as X-Business-Id; the server re-checks access on every request.
 */
const BASE = import.meta.env.VITE_API_URL || '';
let accessToken = null;
let businessId = null;
let refreshing = null;
const listeners = new Set();
/** No request may hang forever (e.g. the API proxy is unreachable): the UI must always get an answer. */
const REFRESH_TIMEOUT_MS = 15000;
const REQUEST_TIMEOUT_MS = 60000;
const timeoutSignal = (ms) => (typeof AbortSignal !== 'undefined' && AbortSignal.timeout ? AbortSignal.timeout(ms) : undefined);

export const session = {
  setToken(t) { accessToken = t; },
  getToken: () => accessToken,
  setBusiness(id) { businessId = id; if (id) localStorage.setItem('abacco.business', id); else localStorage.removeItem('abacco.business'); },
  getBusiness: () => businessId || localStorage.getItem('abacco.business'),
  onExpired(fn) { listeners.add(fn); return () => listeners.delete(fn); },
};

export class ApiError extends Error {
  constructor(status, body) {
    super(body?.error?.message || `Request failed (${status})`);
    this.status = status;
    this.code = body?.error?.code || 'ERROR';
    this.details = body?.error?.details;
    this.requestId = body?.error?.requestId;
  }
}

export const newKey = () => (crypto.randomUUID ? crypto.randomUUID() : `${Date.now()}-${Math.random().toString(36).slice(2)}`);

async function refresh() {
  if (!refreshing) {
    refreshing = fetch(`${BASE}/api/v1/auth/refresh`, { method: 'POST', credentials: 'include', headers: { 'X-Requested-With': 'abacco' }, signal: timeoutSignal(REFRESH_TIMEOUT_MS) })
      .then(async (r) => {
        if (!r.ok) throw new ApiError(r.status, await r.json().catch(() => ({})));
        const body = await r.json();
        accessToken = body.data.accessToken;
        return body.data;
      })
      .finally(() => { setTimeout(() => { refreshing = null; }, 0); });
  }
  return refreshing;
}
export const refreshSession = refresh;

/**
 * request('GET', '/orders', { query, body, idempotent, headers, raw })
 * `idempotent: true` adds an Idempotency-Key (money/stock POSTs). Pass a string to reuse a key on retry.
 */
export async function request(method, path, { query, body, idempotent, headers = {}, raw = false, base = '/api/v1', business = true } = {}) {
  const qs = query ? `?${new URLSearchParams(Object.entries(query).filter(([, v]) => v !== undefined && v !== null && v !== '')).toString()}` : '';
  const url = `${BASE}${base}${path}${qs}`;
  const h = { 'X-Requested-With': 'abacco', ...headers };
  if (body !== undefined && !(body instanceof Blob)) h['Content-Type'] = 'application/json';
  if (idempotent) h['Idempotency-Key'] = typeof idempotent === 'string' ? idempotent : newKey();
  const bid = session.getBusiness();
  if (business && bid) h['X-Business-Id'] = bid;
  const send = () => fetch(url, { method, credentials: 'include', headers: { ...h, ...(accessToken ? { Authorization: `Bearer ${accessToken}` } : {}) }, body: body === undefined ? undefined : body instanceof Blob ? body : JSON.stringify(body), signal: timeoutSignal(REQUEST_TIMEOUT_MS) });
  let res = await send();
  if (res.status === 401) {
    const err = await res.clone().json().catch(() => ({}));
    if (['TOKEN_EXPIRED', 'TOKEN_MISSING'].includes(err?.error?.code) && !path.startsWith('/auth/refresh')) {
      try { await refresh(); res = await send(); } catch { listeners.forEach((fn) => fn()); }
    }
  }
  if (raw) return res;
  const data = res.status === 204 ? null : await res.json().catch(() => null);
  if (!res.ok) throw new ApiError(res.status, data);
  return data;
}

export const api = {
  get: (p, o) => request('GET', p, o),
  post: (p, body, o) => request('POST', p, { ...o, body }),
  patch: (p, body, o) => request('PATCH', p, { ...o, body }),
  put: (p, body, o) => request('PUT', p, { ...o, body }),
  del: (p, o) => request('DELETE', p, o),
};
