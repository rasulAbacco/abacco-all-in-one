import { describe, expect, it, beforeAll } from 'vitest';
import { registerTenant } from '../helpers/api.js';

const idem = (t) => ({ 'Idempotency-Key': t.idem() });
const active = async (t) => {
  const r = await t.get('/api/v1/food/orders/active');
  expect(r.status, JSON.stringify(r.body)).toBe(200);
  return r.body.data;
};

describe('Restaurant takeaway / delivery cards: send to kitchen → KDS stages → served → bill', () => {
  let t; let curry; let water; let takeaway; let delivery; let reg;
  beforeAll(async () => {
    t = await registerTenant('RESTAURANT');
    reg = (await t.get('/api/v1/cash/registers')).body.data[0];
    await t.post('/api/v1/cash/sessions').set(idem(t)).send({ registerId: reg.id, openingFloatCents: 10000 });
    curry = (await t.post('/api/v1/catalog/products').send({ kind: 'MENU_ITEM', name: 'Paneer Tikka', priceCents: 1200 })).body.data;
    water = (await t.post('/api/v1/catalog/products').send({ kind: 'GOODS', name: 'Water bottle', priceCents: 100, openingStock: 20 })).body.data;
  });

  it('a takeaway sent to the kitchen shows as an open card, Sent to kitchen, with item count', async () => {
    takeaway = (await t.post('/api/v1/orders').send({ orderType: 'TAKEAWAY' })).body.data;
    const add = await t.post(`/api/v1/orders/${takeaway.id}/lines`).send({ sendToKitchen: true, lines: [{ productId: curry.id, quantity: 2 }, { productId: water.id, quantity: 1 }] });
    expect(add.status, JSON.stringify(add.body)).toBe(200);
    const card = (await active(t)).find((o) => o.id === takeaway.id);
    expect(card).toMatchObject({ orderType: 'TAKEAWAY', status: 'OPEN', kitchenStatus: 'sent', itemCount: 3, unsentCount: 0 });
    expect(card.totalCents).toBe(add.body.data.totalCents);
  });

  it('follows the KDS: accepted → preparing → ready → served', async () => {
    const ticket = (await t.get('/api/v1/food/kitchen/tickets')).body.data.find((k) => k.orderId === takeaway.id);
    expect(ticket.orderType).toBe('TAKEAWAY');
    const step = async (status, expected) => {
      const r = await t.post(`/api/v1/food/kitchen/tickets/${ticket.id}/status`).send({ status });
      expect(r.status, JSON.stringify(r.body)).toBe(200);
      expect((await active(t)).find((o) => o.id === takeaway.id).kitchenStatus).toBe(expected);
    };
    await step('ACCEPTED', 'accepted');
    await step('IN_PROGRESS', 'preparing');
    await step('READY', 'ready');
    // Handed over from the POS card (same endpoint as Expo "served").
    const served = await t.post(`/api/v1/food/kitchen/orders/${takeaway.id}/served`).send({});
    expect(served.status, JSON.stringify(served.body)).toBe(200);
    expect((await active(t)).find((o) => o.id === takeaway.id).kitchenStatus).toBe('served');
  });

  it('a served takeaway stays until billed, then leaves the Table View', async () => {
    const o = (await t.get(`/api/v1/orders/${takeaway.id}`)).body.data;
    const pay = await t.post(`/api/v1/orders/${takeaway.id}/payments`).set(idem(t)).send({ payments: [{ method: 'CASH', amountCents: o.totalCents, tenderedCents: o.totalCents }] });
    expect(pay.status, JSON.stringify(pay.body)).toBe(200);
    expect(pay.body.data.order.status).toBe('PAID');
    expect((await active(t)).some((x) => x.id === takeaway.id)).toBe(false);
  });

  it('a delivery paid up front stays on screen until delivered', async () => {
    delivery = (await t.post('/api/v1/orders').send({ orderType: 'DELIVERY', customerName: 'Rahul' })).body.data;
    await t.post(`/api/v1/orders/${delivery.id}/lines`).send({ sendToKitchen: true, lines: [{ productId: curry.id, quantity: 1 }] });
    const o = (await t.get(`/api/v1/orders/${delivery.id}`)).body.data;
    const pay = await t.post(`/api/v1/orders/${delivery.id}/payments`).set(idem(t)).send({ payments: [{ method: 'CARD', amountCents: o.totalCents, reference: 'X' }] });
    expect(pay.body.data.order.status).toBe('PAID');
    const card = (await active(t)).find((x) => x.id === delivery.id);
    expect(card).toMatchObject({ orderType: 'DELIVERY', status: 'PAID', kitchenStatus: 'sent', customerName: 'Rahul' });
    const ticket = (await t.get('/api/v1/food/kitchen/tickets')).body.data.find((k) => k.orderId === delivery.id);
    await t.post(`/api/v1/food/kitchen/tickets/${ticket.id}/status`).send({ status: 'READY' });
    await t.post(`/api/v1/food/kitchen/tickets/${ticket.id}/status`).send({ status: 'SERVED' });
    expect((await active(t)).some((x) => x.id === delivery.id)).toBe(false);
  });
});
