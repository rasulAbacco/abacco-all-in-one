import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import { api, client, registerTenant } from '../helpers/api.js';

const idem = (t) => ({ 'Idempotency-Key': t.idem() });
const ok = (r, status = 200) => { expect(r.status, JSON.stringify(r.body)).toBe(status); return r.body.data; };
const kiosk = (token) => ({ get: (u) => api().get(u).set('Authorization', `Kiosk ${token}`), post: (u) => api().post(u).set('Authorization', `Kiosk ${token}`) });
const table = (code) => ({ get: (u) => api().get(u).set('Authorization', `Table ${code}`), post: (u) => api().post(u).set('Authorization', `Table ${code}`) });
const S = '/api/v1/self-order';

async function pairDevice(t, kind, name) {
  const created = ok(await t.post('/api/v1/devices').send({ name, kind }), 201);
  return ok(await api().post('/api/v1/device/pair').send({ code: created.pairingCode })).deviceToken;
}

describe('Self-order kiosk and table QR (public, tenant-scoped, never staff tokens)', () => {
  let t; let burger; let fries; let cola; let beer; let combo; let k; let order; let qrCode; let tables;
  beforeAll(async () => {
    t = await registerTenant('RESTAURANT');
    const reg = (await t.get('/api/v1/cash/registers')).body.data[0];
    await t.post('/api/v1/cash/sessions').set(idem(t)).send({ registerId: reg.id, openingFloatCents: 10000 });
    ok(await t.put('/api/v1/business/modules/promotions').send({ enabled: true }));
    burger = ok(await t.post('/api/v1/catalog/products').send({ kind: 'MENU_ITEM', name: 'Classic Burger', priceCents: 900, costCents: 300, description: 'Beef, cheddar, pickles' }), 201);
    fries = ok(await t.post('/api/v1/catalog/products').send({ kind: 'MENU_ITEM', name: 'Fries', priceCents: 400 }), 201);
    cola = ok(await t.post('/api/v1/catalog/products').send({ kind: 'GOODS', name: 'Cola', priceCents: 250, openingStock: 20 }), 201);
    beer = ok(await t.post('/api/v1/catalog/products').send({ kind: 'GOODS', name: 'Lager', priceCents: 600, ageRestricted: 21, openingStock: 20 }), 201);
    combo = ok(await t.post('/api/v1/catalog/products').send({ kind: 'BUNDLE', name: 'Burger Meal', priceCents: 1200, bundleItems: [{ productId: burger.id, quantity: 1 }, { productId: fries.id, quantity: 1 }, { productId: cola.id, quantity: 1 }] }), 201);
    ok(await t.post('/api/v1/promotions').send({ name: 'Fries BOGO', type: 'BOGO', productIds: [fries.id], buyQty: 1, getQty: 1, percentOff: 100 }), 201);
    k = kiosk(await pairDevice(t, 'kiosk', 'Front kiosk'));
  });

  it('refuses staff tokens, missing credentials and devices that are not kiosks', async () => {
    const staff = await api().get(`${S}/menu`).set('Authorization', `Bearer ${t.token}`).set('X-Business-Id', t.businessId);
    expect(staff.status).toBe(401);
    expect(staff.body.error.code).toBe('SELF_ORDER_TOKEN_REQUIRED');
    expect((await api().get(`${S}/menu`).set('Authorization', `Kiosk ${t.token}`)).body.error.code).toBe('DEVICE_TOKEN_INVALID');
    expect((await api().get(`${S}/menu`)).status).toBe(401);
    const pos = kiosk(await pairDevice(t, 'pos', 'Till 2'));
    expect((await pos.get(`${S}/menu`)).body.error.code).toBe('NOT_A_KIOSK');
    // A kiosk token is not a staff session either.
    expect((await api().get('/api/v1/orders').set('Authorization', `Bearer ${(await pairDevice(t, 'kiosk', 'K2'))}`).set('X-Business-Id', t.businessId)).status).toBe(401);
  });

  it('session and menu: branding, combos with contents, live offers, no age-restricted items, no cost or stock data', async () => {
    const s = ok(await k.get(`${S}/session`));
    expect(s).toMatchObject({ mode: 'kiosk', device: { name: 'Front kiosk' }, table: null, payment: { options: ['counter'] }, orderTypes: ['DINE_IN', 'TAKEAWAY'] });
    const m = ok(await k.get(`${S}/menu`));
    const names = m.products.map((p) => p.name);
    expect(names).toEqual(expect.arrayContaining(['Classic Burger', 'Fries', 'Cola', 'Burger Meal']));
    expect(names).not.toContain('Lager');
    expect(m.combos).toEqual([combo.id]);
    expect(m.products.find((p) => p.id === combo.id).includes.map((i) => i.name)).toEqual(['Classic Burger', 'Fries', 'Cola']);
    expect(m.products.find((p) => p.id === burger.id).description).toBe('Beef, cheddar, pickles');
    expect(m.offers).toEqual([expect.objectContaining({ name: 'Fries BOGO', type: 'BOGO', productIds: [fries.id] })]);
    const raw = JSON.stringify(m);
    for (const secret of ['costCents', '"stock"', '"sku"', '"barcode"']) expect(raw).not.toContain(secret);
  });

  it('rejects prices from the client, items not on the menu and age-restricted items', async () => {
    expect((await k.post(`${S}/orders`).send({ clientId: 'k-bad-00001', lines: [{ productId: burger.id, quantity: 1, priceCents: 1 }] })).status).toBe(422);
    expect((await k.post(`${S}/orders`).send({ clientId: 'k-bad-00002', lines: [{ productId: beer.id, quantity: 1 }] })).body.error.code).toBe('ITEM_NOT_ON_MENU');
  });

  it('a pay-at-counter kiosk order: offer applied on the server, shown on the Table View, not on the KDS until paid', async () => {
    const r = await k.post(`${S}/orders`).send({ clientId: 'kiosk-order-0001', orderType: 'TAKEAWAY', customerName: 'Sam', lines: [{ productId: fries.id, quantity: 2 }, { productId: combo.id, quantity: 1 }] });
    order = ok(r, 201);
    expect(order).toMatchObject({ orderType: 'TAKEAWAY', status: 'OPEN', channel: 'kiosk', payAt: 'counter', kitchenStatus: null, customerName: 'Sam' });
    // Takeaway kiosk orders get the business's daily pickup number (short, from 1 each day).
    expect(order.displayNumber).toMatch(/^\d+$/);
    expect(order.offers[0]).toMatchObject({ name: 'Fries BOGO', savingsCents: 400 });
    expect(order.subtotalCents).toBe(2000);
    // Same clientId (network retry) → the same order, not a second one.
    const again = ok(await k.post(`${S}/orders`).send({ clientId: 'kiosk-order-0001', orderType: 'TAKEAWAY', customerName: 'Sam', lines: [{ productId: fries.id, quantity: 2 }, { productId: combo.id, quantity: 1 }] }));
    expect(again.id).toBe(order.id);
    const card = ok(await t.get('/api/v1/food/orders/active')).find((o) => o.id === order.id);
    expect(card).toMatchObject({ channel: 'kiosk', selfOrder: { source: 'kiosk', payAt: 'counter', device: 'Front kiosk' }, unsentCount: 2, kitchenStatus: null });
    expect(ok(await t.get('/api/v1/food/kitchen/tickets')).some((x) => x.orderId === order.id)).toBe(false);
  });

  it('the guest follows the order with its status token only', async () => {
    expect((await k.get(`${S}/orders/${order.id}`)).status).toBe(401);
    expect((await k.get(`${S}/orders/${order.id}`).set('X-Order-Token', 'nope')).body.error.code).toBe('ORDER_TOKEN_INVALID');
    const s = ok(await k.get(`${S}/orders/${order.id}`).set('X-Order-Token', order.statusToken));
    expect(s).toMatchObject({ id: order.id, status: 'OPEN', kitchenStatus: null });
  });

  it('paying at the till sends it to the kitchen (KIOSK ticket) and the card stays until served', async () => {
    const pay = await t.post(`/api/v1/orders/${order.id}/payments`).set(idem(t)).send({ payments: [{ method: 'CASH', amountCents: order.totalCents, tenderedCents: order.totalCents }] });
    expect(pay.status, JSON.stringify(pay.body)).toBe(200);
    expect(pay.body.data.order.status).toBe('PAID');
    const ticket = ok(await t.get('/api/v1/food/kitchen/tickets')).find((x) => x.orderId === order.id);
    expect(ticket.notes.slice(0, 2)).toEqual([`CALL ${order.displayNumber} · Sam`, 'KIOSK']);
    const card = ok(await t.get('/api/v1/food/orders/active')).find((o) => o.id === order.id);
    expect(card).toMatchObject({ status: 'PAID', kitchenStatus: 'sent' });
    expect(ok(await k.get(`${S}/orders/${order.id}`).set('X-Order-Token', order.statusToken)).kitchenStatus).toBe('sent');
    ok(await t.post(`/api/v1/food/kitchen/tickets/${ticket.id}/status`).send({ status: 'READY' }));
    expect(ok(await k.get(`${S}/orders/${order.id}`).set('X-Order-Token', order.statusToken)).kitchenStatus).toBe('ready');
    ok(await t.post(`/api/v1/food/kitchen/orders/${order.id}/served`).send({}));
    expect(ok(await t.get('/api/v1/food/orders/active')).some((o) => o.id === order.id)).toBe(false);
  });

  it('"send right away" kiosk setting fires a dine-in order with its table tent to the KDS at once', async () => {
    ok(await t.put('/api/v1/food/settings').send({ kiosk: { kitchenTiming: 'on_order' } }));
    const o = ok(await k.post(`${S}/orders`).send({ clientId: 'kiosk-order-0002', orderType: 'DINE_IN', tent: '12', lines: [{ productId: burger.id, quantity: 1 }] }), 201);
    expect(o.kitchenStatus).toBe('sent');
    expect(ok(await t.get('/api/v1/food/kitchen/tickets')).find((x) => x.orderId === o.id).notes[0]).toBe('KIOSK · Tent 12');
    expect(ok(await t.get('/api/v1/food/orders/active')).find((x) => x.id === o.id).selfOrder.tent).toBe('12');
  });

  it('table QR: printable codes, rounds join the table bill and fire to the kitchen, call a waiter', async () => {
    const sheet = ok(await t.get('/api/v1/food/kiosk/qr-codes'));
    tables = sheet.tables;
    expect(tables.length).toBeGreaterThan(0);
    expect(tables[0].svg).toContain('<svg');
    qrCode = tables[0].url.split('/order/')[1];
    const q = table(qrCode);
    expect(ok(await q.get(`${S}/session`))).toMatchObject({ mode: 'qr', table: { name: tables[0].tableName }, orderTypes: ['DINE_IN'], payment: { options: ['table'] } });
    const first = ok(await q.post(`${S}/orders`).send({ clientId: 'qr-round-0001', customerName: 'Ana', lines: [{ productId: burger.id, quantity: 1 }] }), 201);
    expect(first).toMatchObject({ orderType: 'DINE_IN', channel: 'qr', kitchenStatus: 'sent', payAt: 'table' });
    const second = ok(await q.post(`${S}/orders`).send({ clientId: 'qr-round-0002', lines: [{ productId: cola.id, quantity: 2 }] }), 201);
    expect(second.id).toBe(first.id);
    expect(second.lines).toHaveLength(2);
    expect(ok(await q.post(`${S}/orders`).send({ clientId: 'qr-round-0002', lines: [{ productId: cola.id, quantity: 2 }] })).lines).toHaveLength(2);
    const floor = ok(await t.get('/api/v1/food/tables')).flatMap((a) => a.tables);
    expect(floor.find((x) => x.id === tables[0].tableId).order).toMatchObject({ id: first.id, channel: 'qr' });
    expect(ok(await q.post(`${S}/table/request`).send({ kind: 'bill' }))).toMatchObject({ ok: true, kind: 'bill' });
    expect((await k.post(`${S}/table/request`).send({ kind: 'bill' })).status).toBe(403);
  });

  it('a tampered or replaced QR code stops working', async () => {
    const tampered = qrCode.replace(/.$/, (c) => (c === 'A' ? 'B' : 'A'));
    expect((await table(tampered).get(`${S}/menu`)).body.error.code).toBe('QR_INVALID');
    ok(await t.post('/api/v1/food/kiosk/qr-codes/rotate'));
    expect((await table(qrCode).get(`${S}/menu`)).body.error.code).toBe('QR_REPLACED');
  });

  it('another business cannot read this order, and switching the kiosk off closes it', async () => {
    const other = await registerTenant('RESTAURANT');
    const k2 = kiosk(await pairDevice(other, 'kiosk', 'Other kiosk'));
    expect((await k2.get(`${S}/orders/${order.id}`).set('X-Order-Token', order.statusToken)).body.error.code).toBe('ORDER_TOKEN_INVALID');
    expect(ok(await k2.get(`${S}/menu`)).products.some((p) => p.id === burger.id)).toBe(false);
    ok(await t.put('/api/v1/food/settings').send({ kiosk: { enabled: false } }));
    expect((await k.get(`${S}/menu`)).body.error.code).toBe('KIOSK_OFF');
  });
});

describe('Kiosk card payments (test reader, Stripe key kept secret)', () => {
  let t; let k; let burger; let order; let kioskDev;
  beforeAll(async () => {
    t = await registerTenant('RESTAURANT');
    burger = ok(await t.post('/api/v1/catalog/products').send({ kind: 'MENU_ITEM', name: 'Classic Burger', priceCents: 900 }), 201);
    kioskDev = ok(await t.post('/api/v1/devices').send({ name: 'Card kiosk', kind: 'kiosk' }), 201);
    k = kiosk(ok(await api().post('/api/v1/device/pair').send({ code: kioskDev.pairingCode })).deviceToken);
  });

  it('offers card only when it is set up; the Stripe key is write-only', async () => {
    expect(ok(await k.get(`${S}/session`)).payment.options).toEqual(['counter']);
    const bad = await t.put('/api/v1/food/settings').send({ kiosk: { cardPayments: 'stripe' } });
    expect(bad.body.error.code).toBe('STRIPE_KEY_REQUIRED');
    const saved = ok(await t.put('/api/v1/food/settings').send({ kiosk: { cardPayments: 'stripe', stripeSecretKey: 'sk_test_abcdefghijklmnop1234' } }));
    expect(saved.kiosk).toMatchObject({ stripeKeySet: true, cardPayments: 'stripe' });
    expect(JSON.stringify(saved)).not.toContain('sk_test_');
    expect(JSON.stringify(ok(await t.get('/api/v1/food/settings')))).not.toMatch(/sk_test_|stripeKeyEnc/);
    // Stripe mode without a reader id on this kiosk: no card button.
    expect(ok(await k.get(`${S}/session`)).payment.options).toEqual(['counter']);
    ok(await t.put('/api/v1/food/settings').send({ kiosk: { cardPayments: 'test' } }));
    expect(ok(await k.get(`${S}/session`)).payment).toMatchObject({ options: ['card', 'counter'], cardMode: 'test' });
    expect((await t.put('/api/v1/food/settings').send({ kiosk: { cardPayments: 'off', payAtCounter: false } })).body.error.code).toBe('NO_PAYMENT_OPTION');
  });

  it('card order: waits for the card, then is paid (provider kiosk) and goes to the KDS', async () => {
    order = ok(await k.post(`${S}/orders`).send({ clientId: 'card-order-0001', orderType: 'TAKEAWAY', payment: 'card', lines: [{ productId: burger.id, quantity: 2 }] }), 201);
    expect(order).toMatchObject({ payAt: 'kiosk', status: 'OPEN', kitchenStatus: null });
    const hdr = { 'X-Order-Token': order.statusToken };
    expect((await k.post(`${S}/orders/${order.id}/payment/simulate`).set(hdr)).body.error.code).toBe('NO_PAYMENT');
    expect(ok(await k.post(`${S}/orders/${order.id}/payment`).set(hdr))).toMatchObject({ status: 'waiting', amountCents: order.totalCents, testMode: true });
    expect(ok(await k.get(`${S}/orders/${order.id}/payment`).set(hdr)).status).toBe('waiting');
    expect((await k.post(`${S}/orders/${order.id}/payment`)).status).toBe(401);
    const paid = ok(await k.post(`${S}/orders/${order.id}/payment/simulate`).set(hdr));
    expect(paid).toMatchObject({ status: 'paid', order: { status: 'PAID', paymentStatus: 'paid', kitchenStatus: 'sent' } });
    const full = ok(await t.get(`/api/v1/orders/${order.id}`));
    expect(full.payments).toEqual([expect.objectContaining({ method: 'CARD', provider: 'kiosk', amountCents: order.totalCents, cardLast4: '4242' })]);
    expect(ok(await t.get('/api/v1/food/kitchen/tickets')).some((x) => x.orderId === order.id)).toBe(true);
    expect(ok(await k.get(`${S}/orders/${order.id}/payment`).set(hdr)).status).toBe('paid');
  });

  it('a guest can give up on the card and pay at the counter instead', async () => {
    const o = ok(await k.post(`${S}/orders`).send({ clientId: 'card-order-0002', orderType: 'TAKEAWAY', payment: 'card', lines: [{ productId: burger.id, quantity: 1 }] }), 201);
    const hdr = { 'X-Order-Token': o.statusToken };
    ok(await k.post(`${S}/orders/${o.id}/payment`).set(hdr));
    const back = ok(await k.post(`${S}/orders/${o.id}/payment/cancel`).set(hdr).send({ payAtCounter: true }));
    expect(back).toMatchObject({ payAt: 'counter', status: 'OPEN', paymentStatus: 'cancelled' });
    expect(ok(await t.get('/api/v1/food/orders/active')).find((x) => x.id === o.id).selfOrder.payAt).toBe('counter');
  });

  it('another kiosk cannot pay for this kiosk\'s order', async () => {
    const other = ok(await t.post('/api/v1/devices').send({ name: 'Other kiosk', kind: 'kiosk' }), 201);
    const k2 = kiosk(ok(await api().post('/api/v1/device/pair').send({ code: other.pairingCode })).deviceToken);
    const o = ok(await k.post(`${S}/orders`).send({ clientId: 'card-order-0003', payment: 'card', lines: [{ productId: burger.id, quantity: 1 }] }), 201);
    expect((await k2.post(`${S}/orders/${o.id}/payment`).set('X-Order-Token', o.statusToken)).status).toBe(404);
  });
});

describe('Kiosk phone payments (UPI QR, staff confirm)', () => {
  let t; let k; let dish;
  beforeAll(async () => {
    const owner = await registerTenant('RESTAURANT');
    const biz = ok(await owner.post('/api/v1/businesses').send({ type: 'RESTAURANT', name: 'Chennai Kitchen', currency: 'INR', timezone: 'Asia/Kolkata' }), 201);
    t = client({ ...owner, businessId: biz.id ?? biz.business?.id });
    dish = ok(await t.post('/api/v1/catalog/products').send({ kind: 'MENU_ITEM', name: 'Masala Dosa', priceCents: 12000 }), 201);
    const dev = ok(await t.post('/api/v1/devices').send({ name: 'UPI kiosk', kind: 'kiosk' }), 201);
    k = kiosk(ok(await api().post('/api/v1/device/pair').send({ code: dev.pairingCode })).deviceToken);
  });

  it('needs a UPI ID, then offers "pay by phone" (INR only)', async () => {
    expect((await t.put('/api/v1/food/settings').send({ kiosk: { phonePay: 'upi' } })).body.error.code).toBe('UPI_ID_REQUIRED');
    expect((await t.put('/api/v1/food/settings').send({ kiosk: { phonePay: 'upi', upiId: 'not a vpa' } })).status).toBe(422);
    ok(await t.put('/api/v1/food/settings').send({ kiosk: { phonePay: 'upi', upiId: 'chennaikitchen@okhdfcbank', upiName: 'Chennai Kitchen' } }));
    expect(ok(await k.get(`${S}/session`)).payment).toMatchObject({ options: ['phone', 'counter'], phoneMode: 'upi' });
  });

  it('shows a UPI QR; "I have paid" sends the order to the counter flagged for staff to check', async () => {
    const o = ok(await k.post(`${S}/orders`).send({ clientId: 'upi-order-0001', orderType: 'TAKEAWAY', payment: 'phone', lines: [{ productId: dish.id, quantity: 1 }] }), 201);
    expect(o).toMatchObject({ payAt: 'kiosk', status: 'OPEN' });
    const hdr = { 'X-Order-Token': o.statusToken };
    const start = ok(await k.post(`${S}/orders/${o.id}/payment`).set(hdr).send({ method: 'phone' }));
    expect(start).toMatchObject({ status: 'waiting', provider: 'upi', upiId: 'chennaikitchen@okhdfcbank', amountCents: o.totalCents });
    expect(start.qrSvg).toContain('<svg');
    expect((await k.post(`${S}/orders/${o.id}/payment/simulate`).set(hdr)).body.error.code).toBe('NOT_SIMULATED');
    const claimed = ok(await k.post(`${S}/orders/${o.id}/payment/claim`).set(hdr));
    expect(claimed).toMatchObject({ payAt: 'counter', status: 'OPEN', paymentStatus: 'claimed' });
    const card = ok(await t.get('/api/v1/food/orders/active')).find((x) => x.id === o.id);
    expect(card.selfOrder).toMatchObject({ payAt: 'counter', upiClaimed: true });
  });

  it('UPI is not offered for a business that does not bill in INR', async () => {
    const usd = await registerTenant('RESTAURANT');
    const dev = ok(await usd.post('/api/v1/devices').send({ name: 'K', kind: 'kiosk' }), 201);
    const k2 = kiosk(ok(await api().post('/api/v1/device/pair').send({ code: dev.pairingCode })).deviceToken);
    ok(await usd.put('/api/v1/food/settings').send({ kiosk: { phonePay: 'upi', upiId: 'shop@okicici' } }));
    expect(ok(await k2.get(`${S}/session`)).payment.options).toEqual(['counter']);
  });
});

describe('Kiosk phone payments (Stripe Checkout QR, confirmed by the server)', () => {
  let t; let k; let dish;
  const stripe = { sessions: new Map(), paid: false };
  const fakeStripe = async (url, init = {}) => {
    const u = new URL(url);
    const json = (body, status = 200) => new Response(JSON.stringify(body), { status, headers: { 'content-type': 'application/json' } });
    if (init.method === 'POST' && u.pathname === '/v1/checkout/sessions') {
      const f = new URLSearchParams(init.body);
      expect(init.headers['Idempotency-Key']).toMatch(/^abacco-kioskqr-/);
      const s = { id: `cs_test_${stripe.sessions.size + 1}`, url: 'https://checkout.stripe.com/c/pay/cs_test', status: 'open', payment_status: 'unpaid', currency: f.get('line_items[0][price_data][currency]'), amount_total: Number(f.get('line_items[0][price_data][unit_amount]')), metadata: { orderId: f.get('metadata[orderId]') }, payment_intent: null, successUrl: f.get('success_url') };
      stripe.sessions.set(s.id, s);
      return json(s);
    }
    const m = u.pathname.match(/^\/v1\/checkout\/sessions\/([^/]+)(\/expire)?$/);
    if (m) {
      const s = stripe.sessions.get(m[1]);
      if (m[2]) { s.status = 'expired'; return json(s); }
      if (stripe.paid) Object.assign(s, { status: 'complete', payment_status: 'paid', payment_intent: `pi_${s.id}` });
      return json(s);
    }
    return json({ error: { type: 'invalid_request_error' } }, 404);
  };
  beforeAll(async () => {
    vi.stubGlobal('fetch', vi.fn(fakeStripe));
    t = await registerTenant('RESTAURANT');
    dish = ok(await t.post('/api/v1/catalog/products').send({ kind: 'MENU_ITEM', name: 'Smash Burger', priceCents: 1100 }), 201);
    const dev = ok(await t.post('/api/v1/devices').send({ name: 'QR kiosk', kind: 'kiosk' }), 201);
    k = kiosk(ok(await api().post('/api/v1/device/pair').send({ code: dev.pairingCode })).deviceToken);
  });
  afterAll(() => vi.unstubAllGlobals());

  it('QR to a Stripe page; the server confirms the payment with Stripe and the order goes to the KDS', async () => {
    expect((await t.put('/api/v1/food/settings').send({ kiosk: { phonePay: 'stripe' } })).body.error.code).toBe('STRIPE_KEY_REQUIRED');
    ok(await t.put('/api/v1/food/settings').send({ kiosk: { phonePay: 'stripe', stripeSecretKey: 'sk_test_abcdefghijklmnop1234' } }));
    expect(ok(await k.get(`${S}/session`)).payment).toMatchObject({ options: ['phone', 'counter'], phoneMode: 'stripe' });
    const o = ok(await k.post(`${S}/orders`).send({ clientId: 'qrpay-order-01', orderType: 'TAKEAWAY', payment: 'phone', lines: [{ productId: dish.id, quantity: 2 }] }), 201);
    const hdr = { 'X-Order-Token': o.statusToken };
    const start = ok(await k.post(`${S}/orders/${o.id}/payment`).set(hdr).send({ method: 'phone' }));
    expect(start).toMatchObject({ status: 'waiting', provider: 'stripe', amountCents: o.totalCents, testMode: true });
    expect(start.qrSvg).toContain('<svg');
    expect([...stripe.sessions.values()][0].successUrl).toMatch(/\/pay-done\?n=/);
    expect(ok(await k.get(`${S}/orders/${o.id}/payment`).set(hdr)).status).toBe('waiting');
    stripe.paid = true;
    const paid = ok(await k.get(`${S}/orders/${o.id}/payment`).set(hdr));
    expect(paid).toMatchObject({ status: 'paid', order: { status: 'PAID', kitchenStatus: 'sent' } });
    const full = ok(await t.get(`/api/v1/orders/${o.id}`));
    expect(full.payments).toEqual([expect.objectContaining({ method: 'CARD', provider: 'kiosk', reference: 'pi_cs_test_1', amountCents: o.totalCents })]);
    // Polling again does not record it twice.
    ok(await k.get(`${S}/orders/${o.id}/payment`).set(hdr));
    expect(ok(await t.get(`/api/v1/orders/${o.id}`)).payments).toHaveLength(1);
  });
});
