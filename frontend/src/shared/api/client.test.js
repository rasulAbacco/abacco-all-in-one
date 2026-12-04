import { afterEach, describe, expect, it, vi } from 'vitest';
import { api, session } from './client.js';

const json = (status, body) => new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json' } });
afterEach(() => { vi.restoreAllMocks(); session.setToken(null); session.setBusiness(null); });

describe('tenant API client', () => {
  it('sends bearer token, business id, CSRF header and idempotency key', async () => {
    session.setToken('tok'); session.setBusiness('biz-1');
    const f = vi.spyOn(globalThis, 'fetch').mockResolvedValue(json(200, { data: { ok: true } }));
    await api.post('/orders/checkout', { a: 1 }, { idempotent: 'sale-1' });
    const [url, init] = f.mock.calls[0];
    expect(url).toBe('/api/v1/orders/checkout');
    expect(init.headers.Authorization).toBe('Bearer tok');
    expect(init.headers['X-Business-Id']).toBe('biz-1');
    expect(init.headers['X-Requested-With']).toBe('abacco');
    expect(init.headers['Idempotency-Key']).toBe('sale-1');
    expect(init.credentials).toBe('include');
  });
  it('refreshes once on TOKEN_EXPIRED and retries with the new token', async () => {
    session.setToken('old');
    const f = vi.spyOn(globalThis, 'fetch')
      .mockResolvedValueOnce(json(401, { error: { code: 'TOKEN_EXPIRED' } }))
      .mockResolvedValueOnce(json(200, { data: { accessToken: 'new' } }))
      .mockResolvedValueOnce(json(200, { data: [1] }));
    const r = await api.get('/orders');
    expect(r.data).toEqual([1]);
    expect(f.mock.calls[1][0]).toBe('/api/v1/auth/refresh');
    expect(f.mock.calls[2][1].headers.Authorization).toBe('Bearer new');
  });
  it('turns error bodies into ApiError with code and message', async () => {
    vi.spyOn(globalThis, 'fetch').mockResolvedValue(json(422, { error: { code: 'VALIDATION', message: 'Bad input' } }));
    await expect(api.get('/x')).rejects.toMatchObject({ status: 422, code: 'VALIDATION', message: 'Bad input' });
  });
  it('never stores the access token in localStorage', async () => {
    session.setToken('secret-token');
    expect(JSON.stringify({ ...localStorage })).not.toContain('secret-token');
  });
});
