import { describe, expect, it, beforeAll } from 'vitest';
import { registerTenant } from '../helpers/api.js';

const idem = (t) => ({ 'Idempotency-Key': t.idem() });

describe('sales: register, checkout, split tender, refunds, exchange, void, close', () => {
  let t; let reg; let session; let milk; let bread; let customer;
  beforeAll(async () => {
    t = await registerTenant('SUPERMARKET');
    const tax = await t.get('/api/v1/tax');
    await t.patch(`/api/v1/tax/rates/${tax.body.data.rates[0].id}`).send({ rate: 8 });
    milk = (await t.post('/api/v1/catalog/products').send({ name: 'Milk', barcode: '000111', priceCents: 250, costCents: 150, openingStock: 20 })).body.data;
    bread = (await t.post('/api/v1/catalog/products').send({ name: 'Bread', priceCents: 300, costCents: 100, openingStock: 10 })).body.data;
    customer = (await t.post('/api/v1/customers').send({ name: 'Ravi', phone: '+15551231234', creditLimitCents: 1000 })).body.data;
    reg = (await t.get('/api/v1/cash/registers')).body.data[0];
  });

  it('refuses cash before the register is opened', async () => {
    const r = await t.post('/api/v1/orders/checkout').set(idem(t)).send({ lines: [{ productId: milk.id, quantity: 1 }], payments: [{ method: 'CASH', amountCents: 270 }] });
    expect(r.status).toBe(422);
    expect(r.body.error.code).toBe('REGISTER_CLOSED');
  });

  it('opens a cash session', async () => {
    const r = await t.post('/api/v1/cash/sessions').set(idem(t)).send({ registerId: reg.id, openingFloatCents: 10000 });
    expect(r.status, JSON.stringify(r.body)).toBe(201);
    session = r.body.data;
    const dup = await t.post('/api/v1/cash/sessions').set(idem(t)).send({ registerId: reg.id, openingFloatCents: 10000 });
    expect(dup.status).toBe(409);
  });

  it('fast checkout: prices + tax from server, change, stock, invoice', async () => {
    const r = await t.post('/api/v1/orders/checkout').set(idem(t)).send({ registerId: reg.id, lines: [{ productId: milk.id, quantity: 2, priceOverrideCents: undefined }, { productId: bread.id, quantity: 1 }], payments: [{ method: 'CASH', amountCents: 900, tenderedCents: 1000 }] });
    expect(r.status, JSON.stringify(r.body)).toBe(201);
    const { order, changeCents } = r.body.data;
    expect(order.subtotalCents).toBe(800);
    expect(order.taxCents).toBe(64);
    expect(order.totalCents).toBe(864);
    expect(changeCents).toBe(136);
    expect(order.status).toBe('PAID');
    expect(order.invoice.number).toMatch(/^INV-/);
    const lv = await t.get('/api/v1/inventory/levels');
    expect(Number(lv.body.data.find((l) => l.productId === milk.id).quantity)).toBe(18);
  });

  it('replays the same Idempotency-Key without charging twice', async () => {
    const key = t.idem();
    const body = { clientId: `dev1-${Date.now()}`, lines: [{ productId: bread.id, quantity: 1 }], payments: [{ method: 'CARD', amountCents: 324, cardLast4: '4242' }] };
    const a = await t.post('/api/v1/orders/checkout').set('Idempotency-Key', key).send(body);
    const b = await t.post('/api/v1/orders/checkout').set('Idempotency-Key', key).send(body);
    expect(a.status, JSON.stringify(a.body)).toBe(201);
    expect(b.headers['idempotent-replay']).toBe('true');
    expect(b.body.data.order.id).toBe(a.body.data.order.id);
    // offline replay with same clientId but new key returns the same order
    const c = await t.post('/api/v1/orders/checkout').set(idem(t)).send(body);
    expect(c.body.data.order.id).toBe(a.body.data.order.id);
  });

  it('rejects card overpayment and disabled methods', async () => {
    const o = (await t.post('/api/v1/orders').send({ lines: [{ productId: bread.id, quantity: 1 }] })).body.data;
    const over = await t.post(`/api/v1/orders/${o.id}/payments`).set(idem(t)).send({ payments: [{ method: 'CARD', amountCents: 999 }] });
    expect(over.body.error.code).toBe('OVERPAYMENT');
    await t.put('/api/v1/payments/methods/CHECK').send({ isActive: false });
    const dis = await t.post(`/api/v1/orders/${o.id}/payments`).set(idem(t)).send({ payments: [{ method: 'CHECK', amountCents: 100 }] });
    expect(dis.body.error.code).toBe('PAYMENT_METHOD_DISABLED');
  });

  it('split tender: part cash, part house account (credit limit enforced)', async () => {
    const o = (await t.post('/api/v1/orders').send({ customerId: customer.id, lines: [{ productId: milk.id, quantity: 4 }] })).body.data; // 1000 + 80 tax
    expect(o.totalCents).toBe(1080);
    const tooMuch = await t.post(`/api/v1/orders/${o.id}/payments`).set(idem(t)).send({ payments: [{ method: 'HOUSE_ACCOUNT', amountCents: 1080 }] });
    expect(tooMuch.body.error.code).toBe('CREDIT_LIMIT');
    const p1 = await t.post(`/api/v1/orders/${o.id}/payments`).set(idem(t)).send({ payments: [{ method: 'CASH', amountCents: 500, splitLabel: 'Guest 1' }] });
    expect(p1.body.data.order.status).toBe('PARTIALLY_PAID');
    expect(p1.body.data.dueCents).toBe(580);
    const p2 = await t.post(`/api/v1/orders/${o.id}/payments`).set(idem(t)).send({ payments: [{ method: 'HOUSE_ACCOUNT', amountCents: 580, splitLabel: 'Guest 2' }] });
    expect(p2.body.data.order.status).toBe('PAID');
    const c = await t.get(`/api/v1/customers/${customer.id}`);
    expect(c.body.data.houseBalanceCents).toBe(580);
    expect(c.body.data.loyaltyPoints).toBe(10);
  });

  it('discount above the cashier limit needs a manager override (owner passes)', async () => {
    const o = (await t.post('/api/v1/orders').send({ lines: [{ productId: bread.id, quantity: 2 }] })).body.data;
    const r = await t.post(`/api/v1/orders/${o.id}/discount`).send({ discount: { type: 'percent', value: 50, reason: 'damaged' } });
    expect(r.status, JSON.stringify(r.body)).toBe(200);
    expect(r.body.data.billDiscountCents).toBe(300);
    expect(r.body.data.totalCents).toBe(324);
  });

  it('partial refund restocks and pays cash out of the drawer, full refund closes it', async () => {
    const sale = (await t.post('/api/v1/orders/checkout').set(idem(t)).send({ registerId: reg.id, lines: [{ productId: milk.id, quantity: 3 }], payments: [{ method: 'CASH', amountCents: 810 }] })).body.data.order;
    const line = sale.lines[0];
    const r1 = await t.post(`/api/v1/orders/${sale.id}/refunds`).set(idem(t)).send({ lines: [{ orderLineId: line.id, quantity: 1 }], reason: 'expired', method: 'CASH' });
    expect(r1.status, JSON.stringify(r1.body)).toBe(201);
    expect(r1.body.data.amountCents).toBe(270);
    expect(r1.body.data.order.status).toBe('PARTIALLY_REFUNDED');
    const tooMany = await t.post(`/api/v1/orders/${sale.id}/refunds`).set(idem(t)).send({ lines: [{ orderLineId: line.id, quantity: 3 }], reason: 'again' });
    expect(tooMany.body.error.code).toBe('REFUND_QTY_EXCEEDED');
    const r2 = await t.post(`/api/v1/orders/${sale.id}/refunds`).set(idem(t)).send({ all: true, reason: 'customer return', method: 'STORE_CREDIT' });
    expect(r2.body.data.amountCents).toBe(540);
    expect(r2.body.data.order.status).toBe('REFUNDED');
    expect(r2.body.data.creditCode).toMatch(/^SC/);
    const gc = await t.get(`/api/v1/payments/gift-cards/${r2.body.data.creditCode}`);
    expect(gc.body.data.balanceCents).toBe(540);
  });

  it('exchange: returns an item and applies its value to a new bill', async () => {
    const sale = (await t.post('/api/v1/orders/checkout').set(idem(t)).send({ registerId: reg.id, lines: [{ productId: bread.id, quantity: 1 }], payments: [{ method: 'CASH', amountCents: 324 }] })).body.data.order;
    const r = await t.post(`/api/v1/orders/${sale.id}/exchange`).set(idem(t)).send({ returnLines: [{ orderLineId: sale.lines[0].id, quantity: 1 }], newLines: [{ productId: milk.id, quantity: 1 }], reason: 'wrong item' });
    expect(r.status, JSON.stringify(r.body)).toBe(201);
    expect(r.body.data.returnValueCents).toBe(324);
    expect(r.body.data.newOrder.status).toBe('PAID');
    expect(r.body.data.payoutCents).toBe(54);
  });

  it('holds and resumes a bill, voids an unpaid bill with reason', async () => {
    const o = (await t.post('/api/v1/orders').send({ lines: [{ productId: bread.id, quantity: 1 }] })).body.data;
    expect((await t.post(`/api/v1/orders/${o.id}/hold`).send({ label: 'Lady in red' })).body.data.status).toBe('HELD');
    const held = await t.get('/api/v1/orders?status=HELD');
    expect(held.body.data.some((x) => x.id === o.id)).toBe(true);
    expect((await t.post(`/api/v1/orders/${o.id}/resume`)).body.data.status).toBe('OPEN');
    const v = await t.post(`/api/v1/orders/${o.id}/void`).send({ reason: 'customer left' });
    expect(v.body.data.status).toBe('VOIDED');
    const pay = await t.post(`/api/v1/orders/${o.id}/payments`).set(idem(t)).send({ payments: [{ method: 'CARD', amountCents: 100 }] });
    expect(pay.body.error.code).toBe('ORDER_LOCKED');
  });

  it('cash in/out and closing computes over/short', async () => {
    await t.post(`/api/v1/cash/sessions/${session.id}/movements`).set(idem(t)).send({ type: 'cash_out', amountCents: 1000, reason: 'supplier payout' });
    const rep = await t.get(`/api/v1/cash/sessions/${session.id}/report`);
    const expected = rep.body.data.summary.expectedCashCents;
    // float 10000 + 864 + 500 + 810 + 324 - 270 - 54 - 1000
    expect(expected).toBe(10000 + 864 + 500 + 810 + 324 - 270 - 54 - 1000);
    const close = await t.post(`/api/v1/cash/sessions/${session.id}/close`).set(idem(t)).send({ countedCashCents: expected - 200 });
    expect(close.status, JSON.stringify(close.body)).toBe(200);
    expect(close.body.data.overShortCents).toBe(-200);
    expect(close.body.data.status).toBe('closed');
  });

  it('reads invoices with a printable receipt', async () => {
    const list = await t.get('/api/v1/invoices');
    expect(list.body.data.length).toBeGreaterThan(0);
    const inv = await t.get(`/api/v1/invoices/${list.body.data[0].id}`);
    expect(inv.body.data.text).toContain('TOTAL');
  });
});

describe('sales: fixed-amount bill discount', () => {
  it('applies an amount discount in cents (not as a percentage)', async () => {
    const t = await registerTenant('SUPERMARKET');
    const p = (await t.post('/api/v1/catalog/products').send({ name: 'Rice', priceCents: 2000 })).body.data;
    const o = (await t.post('/api/v1/orders').send({ lines: [{ productId: p.id, quantity: 1 }] })).body.data;
    const r = await t.post(`/api/v1/orders/${o.id}/discount`).send({ discount: { type: 'amount', value: 150 } });
    expect(r.body.data.billDiscountCents).toBe(150);
    expect(r.body.data.totalCents).toBe(1850);
  });
});
