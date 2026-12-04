import { describe, expect, it, beforeAll, afterAll, vi } from 'vitest';
import { randomUUID } from 'node:crypto';
import { URLSearchParams } from 'node:url';

const { Response } = globalThis;

// Stripe in test mode, answered by a local fake (no network). Set before the app (and env.js) load.
vi.hoisted(() => {
  process.env.STRIPE_SECRET_KEY = 'sk_test_fake_for_abacco_tests';
  process.env.STRIPE_API_BASE = 'https://stripe.test.local';
});

const { registerTenant, client, login, api } = await import('../helpers/api.js');
const { withSystem } = await import('../../src/shared/db/transaction.js');
const { hmac } = await import('../../src/shared/crypto/index.js');

/** Minimal fake of the two Stripe endpoints Abacco uses. */
const sessions = new Map();
const calls = [];
function fakeStripe(url, init = {}) {
  const u = new URL(url);
  calls.push({ method: init.method, path: u.pathname, headers: init.headers, body: init.body });
  if (init.headers?.Authorization !== `Bearer ${process.env.STRIPE_SECRET_KEY}`) return Promise.resolve(new Response(JSON.stringify({ error: { type: 'invalid_request_error' } }), { status: 401 }));
  if (init.method === 'POST' && u.pathname === '/v1/checkout/sessions') {
    const f = Object.fromEntries(new URLSearchParams(init.body));
    const idem = init.headers['Idempotency-Key'];
    const existing = [...sessions.values()].find((s) => s._idem === idem);
    if (existing) return Promise.resolve(Response.json(existing));
    const id = `cs_test_${randomUUID().replace(/-/g, '')}`;
    const metadata = Object.fromEntries(Object.entries(f).filter(([k]) => k.startsWith('metadata[')).map(([k, v]) => [k.slice(9, -1), v]));
    const s = { id, object: 'checkout.session', mode: f.mode, url: `https://checkout.stripe.com/c/pay/${id}`, status: 'open', payment_status: 'unpaid', amount_total: Number(f['line_items[0][price_data][unit_amount]']), currency: f['line_items[0][price_data][currency]'], metadata, subscription: null, invoice: null, _idem: idem, _form: f };
    sessions.set(id, s);
    return Promise.resolve(Response.json(s));
  }
  const m = u.pathname.match(/^\/v1\/checkout\/sessions\/(cs_[\w]+)$/);
  if (init.method === 'GET' && m && sessions.has(m[1])) return Promise.resolve(Response.json(sessions.get(m[1])));
  return Promise.resolve(new Response(JSON.stringify({ error: { type: 'invalid_request_error', code: 'resource_missing' } }), { status: 404 }));
}
/** Simulates the customer paying with test card 4242 4242 4242 4242. */
function pay(id) {
  const s = sessions.get(id);
  Object.assign(s, { status: 'complete', payment_status: 'paid', subscription: `sub_${randomUUID().slice(0, 8)}`, invoice: `in_${randomUUID().slice(0, 8)}` });
  return s;
}

const secret = process.env.STRIPE_WEBHOOK_SECRET;
const signed = (body, t = Math.floor(Date.now() / 1000)) => `t=${t},v1=${hmac(secret, `${t}.${body}`)}`;
const sendWebhook = (evt) => { const body = JSON.stringify(evt); return api().post('/webhooks/stripe').set('Content-Type', 'application/json').set('Stripe-Signature', signed(body)).send(body); };
const invoicesOf = (businessId) => withSystem(async (tx) => { const s = await tx.subscription.findUnique({ where: { businessId } }); return tx.platformInvoice.findMany({ where: { subscriptionId: s.id } }); });

describe('Buy a platform / upgrade with Stripe Checkout (test mode, faked Stripe)', () => {
  let owner;
  beforeAll(async () => {
    vi.stubGlobal('fetch', vi.fn(fakeStripe));
    owner = await registerTenant('COFFEE_SHOP');
  });
  afterAll(() => vi.unstubAllGlobals());

  it('reports Stripe as configured in test mode', async () => {
    const r = await owner.get('/api/v1/businesses/catalog');
    expect(r.body.data.payments).toEqual({ stripe: true, mode: 'test' });
  });

  it('upgrades trial → paid: checkout, confirm on return, idempotent with the webhook', async () => {
    const key = randomUUID();
    const start = await owner.post('/api/v1/subscription/checkout').set('Idempotency-Key', key).send({ planKey: 'food-pro', interval: 'YEARLY' });
    expect(start.status, JSON.stringify(start.body)).toBe(201);
    expect(start.body.data.checkoutUrl).toMatch(/^https:\/\/checkout\.stripe\.com\//);
    const { sessionId } = start.body.data;
    const s = sessions.get(sessionId);
    expect(s._form).toMatchObject({
      mode: 'subscription', 'line_items[0][price_data][unit_amount]': '89000', 'line_items[0][price_data][recurring][interval]': 'year',
      'metadata[abacco_business_id]': owner.businessId, 'metadata[abacco_plan_key]': 'food-pro', 'metadata[abacco_interval]': 'YEARLY',
    });
    expect(s._form.success_url).toContain('/subscription/return?session_id={CHECKOUT_SESSION_ID}');
    expect(s._idem).toBe(`abacco-checkout:${owner.businessId}:${key}`);

    // Retried click: same response, no second Stripe session.
    const replay = await owner.post('/api/v1/subscription/checkout').set('Idempotency-Key', key).send({ planKey: 'food-pro', interval: 'YEARLY' });
    expect(replay.body.data.sessionId).toBe(sessionId);

    // Owner came back before paying.
    const pending = await owner.post('/api/v1/subscription/checkout/confirm').send({ sessionId });
    expect(pending.body.data.status).toBe('pending');

    const paid = pay(sessionId);
    const done = await owner.post('/api/v1/subscription/checkout/confirm').send({ sessionId });
    expect(done.status, JSON.stringify(done.body)).toBe(200);
    expect(done.body.data).toMatchObject({ status: 'active', alreadyApplied: false, planKey: 'food-pro' });

    const ent = (await owner.get('/api/v1/me/entitlements')).body.data;
    expect(ent.plan).toMatchObject({ key: 'food-pro', state: 'ACTIVE' });
    const sub = await withSystem((tx) => tx.subscription.findUnique({ where: { businessId: owner.businessId } }));
    expect(sub).toMatchObject({ status: 'ACTIVE', interval: 'YEARLY', externalRef: paid.subscription, trialEndsAt: null });
    expect(sub.currentPeriodEnd.getTime()).toBeGreaterThan(Date.now() + 360 * 86400000);

    // Stripe then sends its own events: nothing is applied or billed twice.
    expect((await owner.post('/api/v1/subscription/checkout/confirm').send({ sessionId })).body.data.alreadyApplied).toBe(true);
    expect((await sendWebhook({ id: `evt_${randomUUID()}`, type: 'checkout.session.completed', data: { object: paid } })).status).toBe(200);
    expect((await sendWebhook({ id: `evt_${randomUUID()}`, type: 'invoice.paid', data: { object: { id: paid.invoice, subscription: paid.subscription, amount_paid: 89000, billing_reason: 'subscription_create' } } })).status).toBe(200);
    const invoices = await invoicesOf(owner.businessId);
    expect(invoices).toHaveLength(1);
    expect(invoices[0]).toMatchObject({ method: 'stripe', amountCents: 89000, externalRef: paid.invoice, status: 'paid' });

    // A later renewal invoice extends the period once.
    const renewal = { id: `evt_${randomUUID()}`, type: 'invoice.paid', data: { object: { id: `in_renew_${randomUUID().slice(0, 6)}`, subscription: paid.subscription, amount_paid: 89000, billing_reason: 'subscription_cycle' } } };
    expect((await sendWebhook(renewal)).status).toBe(200);
    expect(await invoicesOf(owner.businessId)).toHaveLength(2);

    // Already paying through Stripe: a second checkout is refused.
    const twice = await owner.post('/api/v1/subscription/checkout').set('Idempotency-Key', randomUUID()).send({ planKey: 'food-premium' });
    expect(twice.status).toBe(409);
    expect(twice.body.error.code).toBe('ALREADY_SUBSCRIBED');
  });

  it('new business: created on trial, switched to, then activated by the webhook alone', async () => {
    const created = await owner.post('/api/v1/businesses').set('Idempotency-Key', randomUUID()).send({ type: 'HARDWARE_STORE', name: `Bolt & Nut ${Date.now()}`, planKey: 'retail-starter' });
    expect(created.status, JSON.stringify(created.body)).toBe(201);
    const nb = client({ ...owner, businessId: created.body.data.id });
    expect((await nb.get('/api/v1/me/entitlements')).body.data.plan.state).toBe('TRIAL');

    const wrongPlan = await nb.post('/api/v1/subscription/checkout').set('Idempotency-Key', randomUUID()).send({ planKey: 'food-pro' });
    expect(wrongPlan.status).toBe(422);

    const start = await nb.post('/api/v1/subscription/checkout').set('Idempotency-Key', randomUUID()).send({ planKey: 'retail-starter' });
    expect(start.status, JSON.stringify(start.body)).toBe(201);
    const paid = pay(start.body.data.sessionId);
    expect((await sendWebhook({ id: `evt_${randomUUID()}`, type: 'checkout.session.completed', data: { object: paid } })).status).toBe(200);
    const ent = (await nb.get('/api/v1/me/entitlements')).body.data;
    expect(ent.plan).toMatchObject({ key: 'retail-starter', state: 'ACTIVE' });
    expect(await invoicesOf(nb.businessId)).toHaveLength(1);

    // A session of another business can never be confirmed here.
    const other = await owner.post('/api/v1/subscription/checkout/confirm').send({ sessionId: paid.id });
    expect(other.status).toBe(404);
  });

  it('only the owner can open a checkout', async () => {
    const t = await registerTenant('JUICE_CENTER');
    const roles = (await t.get('/api/v1/roles')).body.data;
    const email = `adm${Date.now()}@test.abacco`;
    await t.post('/api/v1/users').send({ name: 'Ad Min', email, password: 'Admin!234xyz', roleId: roles.find((r) => r.key === 'ADMIN').id, mustChangePassword: false });
    const admin = await login(email, 'Admin!234xyz', t.businessId);
    const r = await admin.post('/api/v1/subscription/checkout').set('Idempotency-Key', randomUUID()).send({ planKey: 'food-starter' });
    expect(r.status).toBe(403);
    expect(r.body.error.code).toBe('OWNER_ONLY');
  });
});
