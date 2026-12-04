import request from 'supertest';
import { randomUUID } from 'node:crypto';
import { createApp } from '../../src/app.js';

export const app = createApp();
export const api = () => request(app);

let n = 0;
/** Registers a fresh account + first business through the public API and returns a client bound to it. */
export async function registerTenant(businessType = 'RESTAURANT', extra = {}) {
  n += 1;
  const email = `owner${Date.now()}${n}@test.abacco`;
  const res = await api().post('/api/v1/auth/register').send({
    accountName: `Acct ${n}`, name: 'Owner Test', email, password: 'Passw0rd!x', businessType, businessName: `Biz ${n}`,
    acceptTerms: true, acceptBaa: true, ...extra,
  });
  if (res.status !== 201) throw new Error(`register failed ${res.status} ${JSON.stringify(res.body)}`);
  const { accessToken, businesses, user } = res.body.data;
  const cookie = res.headers['set-cookie'];
  return client({ token: accessToken, businessId: businesses[0].id, user, email, password: 'Passw0rd!x', cookie, businesses });
}

export function client(session) {
  const wrap = (method) => (url) => {
    const r = api()[method](url).set('Authorization', `Bearer ${session.token}`);
    return session.businessId ? r.set('X-Business-Id', session.businessId) : r;
  };
  return { ...session, get: wrap('get'), post: wrap('post'), patch: wrap('patch'), put: wrap('put'), delete: wrap('delete'), idem: () => randomUUID() };
}

export async function login(email, password, businessId) {
  const res = await api().post('/api/v1/auth/login').send({ email, password });
  if (res.status !== 200) throw new Error(`login failed ${res.status} ${JSON.stringify(res.body)}`);
  return client({ token: res.body.data.accessToken, businessId: businessId ?? res.body.data.businesses[0]?.id, user: res.body.data.user, cookie: res.headers['set-cookie'] });
}
