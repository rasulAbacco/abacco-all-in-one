import { describe, expect, it, beforeAll, afterAll } from 'vitest';
import { PrismaClient } from '../../generated/main/index.js';
import { registerTenant, login } from '../helpers/api.js';

const idem = (t) => ({ 'Idempotency-Key': t.idem() });
const ok = (r, status = 200) => { expect(r.status, JSON.stringify(r.body)).toBe(status); return r.body.data; };
const db = new PrismaClient({ datasourceUrl: process.env.MIGRATION_MAIN_URL });
const bypass = (fn) => db.$transaction(async (tx) => { await tx.$executeRaw`SELECT set_config('app.rls_bypass', 'on', true)`; return fn(tx); });

/**
 * Hardware store (retail engine, trade counter): cable by the metre and nails by the kg with fractional stock,
 * contractor accounts (trade price, credit limit, running balance, terms, overdue, statement with ageing),
 * quotes that turn into invoices (charged to the account at once, or parked for the till) at the quoted prices,
 * expiry and renewal, permissions, and the trade features switched off for a Supermarket.
 */
describe('Hardware store', () => {
  let t; let cashier; let cable; let nails; let hammer; let contractor; let quote;
  const stock = async (id) => Number(ok(await t.get(`/api/v1/catalog/products/${id}`)).stock);
  const sale = (who, body) => who.post('/api/v1/orders/checkout').set(idem(who)).send({ orderType: 'COUNTER', ...body });

  beforeAll(async () => {
    t = await registerTenant('HARDWARE_STORE');
    const tax = await t.get('/api/v1/tax');
    for (const r of tax.body.data.rates) await t.patch(`/api/v1/tax/rates/${r.id}`).send({ rate: 0 });
    const reg = (await t.get('/api/v1/cash/registers')).body.data[0];
    await t.post('/api/v1/cash/sessions').set(idem(t)).send({ registerId: reg.id, openingFloatCents: 10000 });
    const roles = (await t.get('/api/v1/roles')).body.data;
    const email = `cashier${Date.now()}@test.abacco`;
    ok(await t.post('/api/v1/users').send({ name: 'Cal Cashier', email, password: 'Cashier!234x', roleId: roles.find((r) => r.key === 'CASHIER').id, mustChangePassword: false }), 201);
    cashier = await login(email, 'Cashier!234x', t.businessId);
  });
  afterAll(() => db.$disconnect());

  it('is provisioned as a trade counter: departments, metre unit, quotes + trade accounts + scale modules', async () => {
    const ent = ok(await t.get('/api/v1/me/entitlements'));
    expect(ent.modules).toEqual(expect.arrayContaining(['quotes', 'tradeAccounts', 'houseAccounts', 'scale', 'barcode', 'serviceJobs']));
    const cats = ok(await t.get('/api/v1/catalog/categories')).map((c) => c.name);
    expect(cats).toEqual(expect.arrayContaining(['Tools', 'Fasteners', 'Plumbing', 'Electrical']));
    cable = ok(await t.post('/api/v1/catalog/products').send({ name: 'Copper Wire 1.5 sq mm (per m)', unit: 'm', soldByWeight: true, priceCents: 4500, costCents: 3000, openingStock: 100 }), 201);
    nails = ok(await t.post('/api/v1/catalog/products').send({ name: 'Wire Nails 2 inch (per kg)', unit: 'kg', soldByWeight: true, priceCents: 9500, costCents: 6000, openingStock: 25.5 }), 201);
    hammer = ok(await t.post('/api/v1/catalog/products').send({ name: 'Claw Hammer', barcode: '8901234567897', priceCents: 35000, costCents: 22000, openingStock: 10 }), 201);
    expect(await stock(nails.id)).toBeCloseTo(25.5, 3);
  });

  it('sells cable by the metre and nails by the kg; fractional stock comes off; whole items stay whole', async () => {
    const r = ok(await sale(cashier, { lines: [{ productId: cable.id, quantity: 2.5 }, { productId: nails.id, quantity: 0.75 }], payments: [{ method: 'CASH', amountCents: 18375, tenderedCents: 20000 }] }), 201);
    expect(r.order.status).toBe('PAID');
    expect(r.order.subtotalCents).toBe(11250 + 7125);
    expect(await stock(cable.id)).toBeCloseTo(97.5, 3);
    expect(await stock(nails.id)).toBeCloseTo(24.75, 3);
    const half = await sale(cashier, { lines: [{ productId: hammer.id, quantity: 1.5 }], payments: [] });
    expect(half.status).toBe(422);
    expect(half.body.error.code).toBe('QTY_NOT_WHOLE');
  });

  it('opens a contractor account (owner only) with trade discount, terms and credit limit', async () => {
    const denied = await cashier.post('/api/v1/retail/trade-accounts').send({ name: 'Nope Builders', discountPercent: 40 });
    expect(denied.status).toBe(403);
    contractor = ok(await t.post('/api/v1/retail/trade-accounts').send({ name: 'Sharma Builders', company: 'Sharma Builders Pvt Ltd', phone: '+91 98200 11111', taxId: '27ABCDE1234F1Z5', contactName: 'R. Sharma', discountPercent: 10, termsDays: 30, creditLimitCents: 200000 }), 201);
    expect(contractor).toMatchObject({ name: 'Sharma Builders', discountPercent: 10, termsDays: 30, creditLimitCents: 200000, balanceCents: 0, availableCents: 200000, status: 'ok' });
    const tooMuch = await t.put(`/api/v1/retail/trade-accounts/${contractor.customerId}`).send({ discountPercent: 75 });
    expect(tooMuch.status).toBe(422);
    // Counter staff can see standing (the till shows it) but cannot change terms.
    expect(ok(await cashier.get(`/api/v1/retail/trade-accounts/${contractor.customerId}`)).discountPercent).toBe(10);
    expect((await cashier.put(`/api/v1/retail/trade-accounts/${contractor.customerId}`).send({ discountPercent: 20 })).status).toBe(403);
    const list = ok(await t.get('/api/v1/retail/trade-accounts'));
    expect(list.map((a) => a.customerId)).toContain(contractor.customerId);
  });

  it('bills a contractor at trade prices and charges their account; the credit limit holds', async () => {
    const r = ok(await sale(cashier, { customerId: contractor.customerId, lines: [{ productId: cable.id, quantity: 10 }], payments: [{ method: 'HOUSE_ACCOUNT', amountCents: 40500 }] }), 201);
    const order = ok(await t.get(`/api/v1/orders/${r.order.id}`));
    expect(order.lines[0]).toMatchObject({ unitPriceCents: 4050, regularPriceCents: 4500, priceNote: 'Trade price (10% off)' });
    expect(order.totalCents).toBe(40500);
    let acct = ok(await t.get(`/api/v1/retail/trade-accounts/${contractor.customerId}`));
    expect(acct).toMatchObject({ balanceCents: 40500, availableCents: 159500, status: 'ok' });
    // A walk-in buying the same cable pays list price.
    const walkIn = ok(await sale(cashier, { lines: [{ productId: cable.id, quantity: 1 }], payments: [{ method: 'CASH', amountCents: 4500 }] }), 201);
    expect(walkIn.order.totalCents).toBe(4500);
    // Six hammers at trade price (189,000) would take them to 229,500 > 200,000.
    const over = await sale(cashier, { customerId: contractor.customerId, lines: [{ productId: hammer.id, quantity: 6 }], payments: [{ method: 'HOUSE_ACCOUNT', amountCents: 189000 }] });
    expect(over.status).toBe(422);
    expect(over.body.error.code).toBe('CREDIT_LIMIT');
    // Payment on account brings the balance down.
    ok(await t.post(`/api/v1/crm/customers/${contractor.customerId}/ledger`).set(idem(t)).send({ ledger: 'house', type: 'payment', amount: 20000, note: 'Cheque 000123', method: 'CHECK' }), 201);
    acct = ok(await t.get(`/api/v1/retail/trade-accounts/${contractor.customerId}`));
    expect(acct).toMatchObject({ balanceCents: 20500, availableCents: 179500 });
  });

  it('quotes at trade prices, then converts to a bill charged on account at the quoted prices with an invoice', async () => {
    const denied = await t.post('/api/v1/retail/quotes').send({ lines: [] });
    expect(denied.status).toBe(422);
    quote = ok(await cashier.post('/api/v1/retail/quotes').send({ customerId: contractor.customerId, notes: 'Site: Plot 14 rewiring', lines: [{ productId: cable.id, quantity: 12.5 }, { productId: hammer.id, quantity: 1 }] }), 201);
    expect(quote.number).toMatch(/^QT/);
    expect(quote).toMatchObject({ status: 'draft', customerName: 'Sharma Builders Pvt Ltd', tradeDiscountPercent: 10 });
    expect(quote.lines.map((l) => l.unitPriceCents)).toEqual([4050, 31500]);
    expect(quote.totalCents).toBe(Math.round(12.5 * 4050) + 31500);
    expect(quote.discountCents).toBe(Math.round(12.5 * 450) + 3500);
    expect(quote.validUntil).toMatch(/^\d{4}-\d{2}-\d{2}$/);
    ok(await cashier.post(`/api/v1/retail/quotes/${quote.id}/status`).send({ status: 'sent' }));
    const bad = await cashier.post(`/api/v1/retail/quotes/${quote.id}/status`).send({ status: 'draft' });
    expect(bad.status).toBe(422);
    expect(bad.body.error.code).toBe('BAD_QUOTE_TRANSITION');
    expect(ok(await cashier.get('/api/v1/retail/quotes?status=sent')).map((q) => q.id)).toContain(quote.id);

    // The hammer goes up after the quote: the customer still pays the quoted price.
    ok(await t.patch(`/api/v1/catalog/products/${hammer.id}`).send({ priceCents: 39900 }));
    const key = t.idem();
    const conv = ok(await cashier.post(`/api/v1/retail/quotes/${quote.id}/convert`).set('Idempotency-Key', key).send({ settle: 'account' }), 201);
    expect(conv.order.status).toBe('PAID');
    expect(conv.order.totalCents).toBe(quote.totalCents);
    expect(conv.invoice.number).toBeTruthy();
    expect(conv.quote.status).toBe('converted');
    const order = ok(await t.get(`/api/v1/orders/${conv.order.id}`));
    expect(order.lines.map((l) => [l.unitPriceCents, l.priceNote])).toEqual([[4050, `Quote ${quote.number}`], [31500, `Quote ${quote.number}`]]);
    expect(order.meta.quoteNumber).toBe(quote.number);
    // Same request again (network retry): same answer, no second bill.
    const replay = ok(await cashier.post(`/api/v1/retail/quotes/${quote.id}/convert`).set('Idempotency-Key', key).send({ settle: 'account' }), 201);
    expect(replay.order.id).toBe(conv.order.id);
    const again = await cashier.post(`/api/v1/retail/quotes/${quote.id}/convert`).set(idem(cashier)).send({ settle: 'account' });
    expect(again.body.error.code).toBe('QUOTE_CONVERTED');
    const acct = ok(await t.get(`/api/v1/retail/trade-accounts/${contractor.customerId}`));
    expect(acct.balanceCents).toBe(20500 + quote.totalCents);
    expect(Number(ok(await t.get(`/api/v1/catalog/products/${cable.id}`)).stock)).toBeCloseTo(97.5 - 10 - 1 - 12.5, 3);
    const got = ok(await t.get(`/api/v1/retail/quotes/${quote.id}`));
    expect(got).toMatchObject({ status: 'converted', invoice: { number: conv.invoice.number } });
  });

  it('a walk-in quote goes to the till as a held bill and is paid there', async () => {
    const q = ok(await cashier.post('/api/v1/retail/quotes').send({ customerName: 'Mr Patel', customerPhone: '+91 90000 22222', lines: [{ productId: nails.id, quantity: 2.25 }] }), 201);
    expect(q.totalCents).toBe(Math.round(2.25 * 9500));
    const onAccount = await cashier.post(`/api/v1/retail/quotes/${q.id}/convert`).set(idem(cashier)).send({ settle: 'account' });
    expect(onAccount.body.error.code).toBe('CUSTOMER_REQUIRED');
    const conv = ok(await cashier.post(`/api/v1/retail/quotes/${q.id}/convert`).set(idem(cashier)).send({ settle: 'till' }), 201);
    expect(conv.order.status).toBe('HELD');
    expect(conv.invoice).toBeNull();
    const held = ok(await cashier.get('/api/v1/orders?status=HELD'));
    expect(held.find((o) => o.id === conv.order.id).holdLabel).toBe(`Quote ${q.number}`);
    ok(await cashier.post(`/api/v1/orders/${conv.order.id}/resume`).send({}));
    const paid = ok(await cashier.post(`/api/v1/orders/${conv.order.id}/payments`).set(idem(cashier)).send({ payments: [{ method: 'CASH', amountCents: q.totalCents }] }));
    expect(paid.order.status).toBe('PAID');
  });

  it('an expired quote cannot be invoiced until it is updated (prices renewed)', async () => {
    const q = ok(await cashier.post('/api/v1/retail/quotes').send({ customerId: contractor.customerId, lines: [{ productId: hammer.id, quantity: 1 }] }), 201);
    expect(q.lines[0].unitPriceCents).toBe(Math.round(39900 * 0.9));
    await bypass((tx) => tx.retailQuote.update({ where: { id: q.id }, data: { validUntil: new Date('2026-01-01') } }));
    expect(ok(await cashier.get(`/api/v1/retail/quotes/${q.id}`)).status).toBe('expired');
    expect(ok(await cashier.get('/api/v1/retail/quotes?status=expired')).map((x) => x.id)).toContain(q.id);
    const conv = await cashier.post(`/api/v1/retail/quotes/${q.id}/convert`).set(idem(cashier)).send({ settle: 'account' });
    expect(conv.body.error.code).toBe('QUOTE_EXPIRED');
    const renewed = ok(await cashier.patch(`/api/v1/retail/quotes/${q.id}`).send({}));
    expect(renewed.status).toBe('draft');
    expect(renewed.validUntil > new Date().toISOString().slice(0, 10)).toBe(true);
    ok(await cashier.post(`/api/v1/retail/quotes/${q.id}/status`).send({ status: 'cancelled' }));
    expect((await cashier.patch(`/api/v1/retail/quotes/${q.id}`).send({ notes: 'x' })).body.error.code).toBe('QUOTE_CLOSED');
  });

  it('flags overdue accounts by their terms and ages the balance on the statement', async () => {
    // Make the first charge 45 days old: 30-day terms → 15 days overdue.
    await bypass(async (tx) => {
      const first = await tx.customerLedger.findFirst({ where: { customerId: contractor.customerId, ledger: 'house', type: 'charge' }, orderBy: { createdAt: 'asc' } });
      await tx.customerLedger.update({ where: { id: first.id }, data: { createdAt: new Date(Date.now() - 45 * 86400000) } });
    });
    const acct = ok(await t.get(`/api/v1/retail/trade-accounts/${contractor.customerId}`));
    expect(acct.status).toBe('overdue');
    expect(acct.overdueDays).toBe(15);
    const list = ok(await t.get('/api/v1/retail/trade-accounts'));
    expect(list[0].customerId).toBe(contractor.customerId);
    const st = ok(await t.get(`/api/v1/retail/trade-accounts/${contractor.customerId}/statement`));
    expect(st.closingBalanceCents).toBe(acct.balanceCents);
    // 40,500 charged 45 days ago, 20,000 paid → 20,500 is 1–30 days past due; the quote bill is current.
    expect(st.ageing.d30).toBe(20500);
    expect(st.ageing.current).toBe(quote.totalCents);
    expect(st.entries.filter((e) => e.invoiceNumber).length).toBe(2);
    const today = new Date().toISOString().slice(0, 10);
    const ranged = ok(await t.get(`/api/v1/retail/trade-accounts/${contractor.customerId}/statement?from=${today}&to=${today}`));
    // Only the old charge is before today (the payment was today).
    expect(ranged.openingBalanceCents).toBe(40500);
  });

  it('a Supermarket has no quotes or trade accounts', async () => {
    const s = await registerTenant('SUPERMARKET');
    expect((await s.get('/api/v1/retail/quotes')).status).toBe(403);
    expect((await s.get('/api/v1/retail/trade-accounts')).status).toBe(403);
  });
});
