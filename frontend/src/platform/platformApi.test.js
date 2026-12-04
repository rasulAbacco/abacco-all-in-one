import { afterEach, describe, expect, it, vi } from 'vitest';
import { papi, platformSession } from './platformApi.js';
import { session } from '../shared/api/client.js';

afterEach(() => { vi.restoreAllMocks(); platformSession.setToken(null); session.setToken(null); session.setBusiness(null); });

describe('Platform Admin client is separate from tenant auth', () => {
  it('uses /platform/api/v1, its own token and never a tenant token or business id', async () => {
    session.setToken('tenant-token'); session.setBusiness('biz-1');
    platformSession.setToken('admin-token');
    const f = vi.spyOn(globalThis, 'fetch').mockResolvedValue(new Response(JSON.stringify({ data: {} }), { status: 200 }));
    await papi.get('/accounts');
    const [url, init] = f.mock.calls[0];
    expect(url).toBe('/platform/api/v1/accounts');
    expect(init.headers.Authorization).toBe('Bearer admin-token');
    expect(init.headers['X-Business-Id']).toBeUndefined();
  });
});
