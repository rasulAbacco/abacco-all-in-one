import { describe, expect, it, beforeAll, afterAll } from 'vitest';
import http from 'node:http';
import { randomUUID } from 'node:crypto';
import { io as ioClient } from 'socket.io-client';
import { app, api, registerTenant } from '../helpers/api.js';
import { attachSockets } from '../../src/sockets/index.js';
import { publishBatch } from '../../src/shared/events/publisher.js';
import { withSystem } from '../../src/shared/db/transaction.js';
import { runJob } from '../../src/jobs/registry.js';
import { registerCoreJobs, subscriptionLifecycle } from '../../src/jobs/core.jobs.js';
import { verifyStripeSignature } from '../../src/webhooks/index.js';
import { hmac } from '../../src/shared/crypto/index.js';

const sync = (t, method, url) => api()[method](url).set('Authorization', `Bearer ${t.token}`).set('X-Business-Id', t.businessId);
const DAY = 86400000;

describe('Offline sync API (/sync/v1)', () => {
  let t; let product; let cursor;
  beforeAll(async () => {
    t = await registerTenant('RESTAURANT');
    product = (await t.post('/api/v1/catalog/products').send({ name: 'Sync Soda', kind: 'GOODS', priceCents: 250, openingStock: 10 })).body.data;
  });

  it('snapshot gives the POS data set, engine sections and a cursor', async () => {
    const r = await sync(t, 'get', '/sync/v1/snapshot');
    expect(r.status, JSON.stringify(r.body)).toBe(200);
    expect(r.body.data.products.some((p) => p.id === product.id)).toBe(true);
    expect(r.body.data.tables.length).toBeGreaterThan(0);
    expect(r.body.data.paymentMethods.length).toBeGreaterThan(0);
    cursor = r.body.data.cursor;
    expect(cursor).toBeGreaterThan(0);
  });

  it('pull returns changes after the cursor', async () => {
    await t.patch(`/api/v1/catalog/products/${product.id}`).send({ priceCents: 275 });
    const r = await sync(t, 'get', `/sync/v1/pull?cursor=${cursor}`);
    expect(r.status, JSON.stringify(r.body)).toBe(200);
    expect(r.body.data.changes.some((c) => c.entity === 'product' && c.id === product.id && c.op === 'update')).toBe(true);
    expect(r.body.data.nextCursor).toBeGreaterThan(cursor);
    const empty = await sync(t, 'get', `/sync/v1/pull?cursor=${r.body.data.nextCursor}`);
    expect(empty.body.data.changes).toEqual([]);
  });

  it('push applies an offline sale once (server prices), replays are duplicates, bad ones are rejected individually', async () => {
    expect((await t.patch('/api/v1/business/settings').send({ requireCashSession: false })).status).toBe(200);
    const clientId = randomUUID();
    const sale = { clientId, type: 'sale', createdAt: new Date(Date.now() - 3600000).toISOString(), payload: { orderType: 'TAKEAWAY', lines: [{ productId: product.id, quantity: 2 }], payments: [{ method: 'CARD', amountCents: 550 }], clientTotalCents: 500 } };
    const bad = { clientId: randomUUID(), type: 'sale', createdAt: new Date().toISOString(), payload: { lines: [] } };
    const r = await sync(t, 'post', '/sync/v1/push').send({ mutations: [sale, bad] });
    expect(r.status, JSON.stringify(r.body)).toBe(200);
    const [ok, rej] = r.body.data.results;
    expect(ok.status, JSON.stringify(ok)).toBe('applied');
    expect(ok).toMatchObject({ totalCents: 550, priceChanged: true, orderStatus: 'PAID' });
    expect(rej).toMatchObject({ status: 'rejected', error: { code: 'VALIDATION_FAILED' } });
    const again = await sync(t, 'post', '/sync/v1/push').send({ mutations: [sale] });
    expect(again.body.data.results[0]).toMatchObject({ status: 'duplicate', orderId: ok.orderId });
    const order = (await t.get(`/api/v1/orders/${ok.orderId}`)).body.data;
    expect(order.wasOffline).toBe(true);
    const stock = (await t.get(`/api/v1/catalog/products/${product.id}`)).body.data;
    expect(stock.stock).toBe(8);
  });

  it('rejects unknown devices and other tenants', async () => {
    expect((await sync(t, 'get', '/sync/v1/snapshot').set('X-Device-Id', randomUUID())).status).toBe(403);
    const other = await registerTenant('SUPERMARKET');
    expect((await api().get('/sync/v1/snapshot').set('Authorization', `Bearer ${other.token}`).set('X-Business-Id', t.businessId)).status).toBe(403);
    expect((await api().get('/sync/v1/snapshot')).status).toBe(401);
  });
});

describe('Realtime gateway (Socket.IO)', () => {
  let server; let io; let url; let t; let other;
  beforeAll(async () => {
    await withSystem((tx) => tx.$executeRaw`UPDATE core.outbox_events SET published_at = now() WHERE published_at IS NULL`);
    server = http.createServer(app);
    io = attachSockets(server);
    await new Promise((r) => server.listen(0, r));
    url = `http://127.0.0.1:${server.address().port}`;
    t = await registerTenant('RESTAURANT');
    other = await registerTenant('RESTAURANT');
  });
  afterAll(async () => { io.close(); await new Promise((r) => server.close(r)); });

  const connect = (auth) => new Promise((resolve, reject) => {
    const s = ioClient(url, { auth, transports: ['websocket'], reconnection: false });
    s.on('ready', () => resolve(s));
    s.on('connect_error', (e) => { s.close(); reject(e); });
  });

  it('rejects sockets without a valid token or business access', async () => {
    await expect(connect({ token: 'nope', businessId: t.businessId })).rejects.toThrow(/TOKEN_INVALID/);
    await expect(connect({ token: other.token, businessId: t.businessId })).rejects.toThrow(/TENANT_DENIED/);
  });

  it('delivers committed outbox events to the business room only', async () => {
    const mine = await connect({ token: t.token, businessId: t.businessId });
    const theirs = await connect({ token: other.token, businessId: other.businessId });
    const got = []; const leaked = [];
    mine.on('event', (e) => got.push(e));
    theirs.on('event', (e) => leaked.push(e));
    const p = (await t.post('/api/v1/catalog/products').send({ name: 'Live Item', priceCents: 100 })).body.data;
    const o = await t.post('/api/v1/orders').send({ orderType: 'TAKEAWAY', lines: [{ productId: p.id, quantity: 1 }] });
    expect(o.status).toBe(201);
    while (await publishBatch(500)) { /* drain */ }
    await new Promise((r) => setTimeout(r, 200));
    expect(got.some((e) => e.type === 'order.created' && e.payload.orderId === o.body.data.id)).toBe(true);
    expect(leaked.some((e) => e.payload?.orderId === o.body.data.id)).toBe(false);
    mine.close(); theirs.close();
  });
});

describe('Scheduled jobs', () => {
  let t;
  beforeAll(async () => { registerCoreJobs(); t = await registerTenant('SUPERMARKET'); });
  const sub = () => withSystem((tx) => tx.subscription.findUnique({ where: { businessId: t.businessId } }));
  const setSub = (data) => withSystem((tx) => tx.subscription.update({ where: { businessId: t.businessId }, data }));

  it('sends one reminder 3 days before the trial ends', async () => {
    await setSub({ trialEndsAt: new Date(Date.now() + 3 * DAY - 3600000), currentPeriodEnd: new Date(Date.now() + 3 * DAY - 3600000) });
    await subscriptionLifecycle();
    await subscriptionLifecycle();
    const notes = (await t.get('/api/v1/notifications')).body.data.filter((n) => n.type === 'plan.expiring');
    expect(notes.length).toBe(1);
    expect(notes[0].title).toMatch(/3 days/);
  });

  it('moves an overdue trial to LIMITED, blocks back office, keeps selling; recorded in jobs_log', async () => {
    await setSub({ trialEndsAt: new Date(Date.now() - 10 * DAY), currentPeriodEnd: new Date(Date.now() - 10 * DAY) });
    const r = await runJob('subscription-lifecycle');
    expect(r.status, JSON.stringify(r)).toBe('completed');
    expect((await sub()).status).toBe('LIMITED');
    const subId = (await sub()).id;
    const events = await withSystem((tx) => tx.subscriptionEvent.findMany({ where: { subscriptionId: subId, type: 'auto_transition' }, orderBy: { createdAt: 'asc' } }));
    expect(events.at(-1)).toMatchObject({ fromStatus: 'TRIAL', toStatus: 'LIMITED' });
    expect((await t.post('/api/v1/catalog/products').send({ name: 'Blocked', priceCents: 1 })).body.error.code).toBe('PLAN_LIMITED');
    expect((await t.get('/api/v1/catalog/pos')).status).toBe(200);
    const log = await withSystem((tx) => tx.jobRun.findFirst({ where: { name: 'subscription-lifecycle' }, orderBy: { startedAt: 'desc' } }));
    expect(log.status).toBe('completed');
  });

  it('cleanup and engine jobs run through the registry', async () => {
    for (const name of ['cleanup', 'liquor-licence-expiry', 'health-revenue-reconcile']) {
      const r = await runJob(name);
      expect(r.status, `${name} ${JSON.stringify(r)}`).toBe('completed');
    }
  });

  it('liquor licence expiry alert is sent once per threshold', async () => {
    const liq = await registerTenant('LIQUOR_WHOLESALER');
    const inSeven = new Date(Date.now() + 7 * DAY).toISOString().slice(0, 10);
    await liq.post('/api/v1/liquor/licences').send({ holderType: 'business', number: 'WH-9', licenceType: 'Wholesaler', expiresOn: inSeven });
    await runJob('liquor-licence-expiry');
    await runJob('liquor-licence-expiry');
    const notes = (await liq.get('/api/v1/notifications')).body.data.filter((n) => n.type === 'liquor.licence.expiry');
    expect(notes.length).toBe(1);
    expect(notes[0].title).toMatch(/7 days/);
  });
});

describe('Stripe webhook', () => {
  const secret = process.env.STRIPE_WEBHOOK_SECRET;
  const signed = (body, t = Math.floor(Date.now() / 1000)) => `t=${t},v1=${hmac(secret, `${t}.${body}`)}`;

  it('verifies signatures and rejects stale or forged ones', () => {
    const body = '{"a":1}';
    expect(verifyStripeSignature(body, signed(body), secret)).toBe(true);
    expect(verifyStripeSignature(body, signed(body, Math.floor(Date.now() / 1000) - 3600), secret)).toBe(false);
    expect(verifyStripeSignature('{"a":2}', signed(body), secret)).toBe(false);
  });

  it('invoice.paid renews the linked subscription exactly once', async () => {
    const t = await registerTenant('SUPERMARKET');
    const plan = await withSystem((tx) => tx.plan.findFirst({ where: { isTrial: false } }));
    await withSystem((tx) => tx.subscription.update({ where: { businessId: t.businessId }, data: { planId: plan.id, status: 'GRACE', externalRef: `sub_${t.businessId}`, currentPeriodEnd: new Date(Date.now() - DAY) } }));
    const evt = JSON.stringify({ id: `evt_${randomUUID()}`, type: 'invoice.paid', data: { object: { id: 'in_123', subscription: `sub_${t.businessId}`, amount_paid: 4900 } } });
    const send = (body, sig) => api().post('/webhooks/stripe').set('Content-Type', 'application/json').set('Stripe-Signature', sig).send(body);
    expect((await send(evt, 'v1=forged,t=1')).status).toBe(400);
    const r = await send(evt, signed(evt));
    expect(r.status, JSON.stringify(r.body)).toBe(200);
    const again = await send(evt, signed(evt));
    expect(again.body.duplicate).toBe(true);
    const s = await withSystem((tx) => tx.subscription.findUnique({ where: { businessId: t.businessId } }));
    expect(s.status).toBe('ACTIVE');
    const invoices = await withSystem((tx) => tx.platformInvoice.findMany({ where: { subscriptionId: s.id } }));
    expect(invoices.length).toBe(1);
    expect(invoices[0]).toMatchObject({ method: 'stripe', amountCents: 4900 });
  });
});
