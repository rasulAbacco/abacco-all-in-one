import { describe, expect, it, beforeAll, afterAll } from 'vitest';
import { PrismaClient } from '../../generated/main/index.js';
import { registerTenant, login } from '../helpers/api.js';

const idem = (t) => ({ 'Idempotency-Key': t.idem() });
const ok = (r, status = 200) => { expect(r.status, JSON.stringify(r.body)).toBe(status); return r.body.data; };
const db = new PrismaClient({ datasourceUrl: process.env.MIGRATION_MAIN_URL });
const bypass = (fn) => db.$transaction(async (tx) => { await tx.$executeRaw`SELECT set_config('app.rls_bypass', 'on', true)`; return fn(tx); });

/**
 * Juice center (food engine, counter service + juice service): fresh produce stocked by weight with use-by
 * batches, juices that take fruit off stock through their recipe per size (first-expiring batch first), boosters,
 * combo deals with choice slots (each pick's recipe comes off stock, upcharges, savings), waste by reason and the
 * end-of-day write-off of expired batches, cold-pressed bottles from production runs, the juice report, the Juicer
 * role, and juice features switched off for a Restaurant.
 */
describe('Juice center', () => {
  let t; let juicer; let station; let orange; let spinach; let chia; let oj; let ojLarge; let green; let greenLarge; let boosters; let combo; let bar; let bottle;
  const stock = async (id) => Number(ok(await t.get(`/api/v1/catalog/products/${id}`)).stock);
  const sale = (body) => t.post('/api/v1/orders/checkout').set(idem(t)).send({ orderType: 'TAKEAWAY', sendToKitchen: true, ...body });
  const produceRow = async (id) => ok(await t.get('/api/v1/food/produce')).produce.find((p) => p.id === id);

  beforeAll(async () => {
    t = await registerTenant('JUICE_CENTER');
    const reg = (await t.get('/api/v1/cash/registers')).body.data[0];
    await t.post('/api/v1/cash/sessions').set(idem(t)).send({ registerId: reg.id, openingFloatCents: 10000 });
    station = ok(await t.get('/api/v1/food/kitchen/stations')).find((s) => s.kind === 'juice');
    const roles = (await t.get('/api/v1/roles')).body.data;
    const email = `juicer${Date.now()}@test.abacco`;
    ok(await t.post('/api/v1/users').send({ name: 'Jo Juicer', email, password: 'Juicer!234x', roleId: roles.find((r) => r.key === 'JUICER').id, mustChangePassword: false }), 201);
    juicer = await login(email, 'Juicer!234x', t.businessId);
  });
  afterAll(() => db.$disconnect());

  it('sets up fresh produce by weight; each delivery is a batch with a use-by date (typed or from shelf life)', async () => {
    orange = ok(await t.post('/api/v1/food/produce').send({ name: 'Orange', unit: 'kg', costPerUnitCents: 200, shelfLifeDays: 7, parQty: 5, openingQty: 2 }), 201);
    spinach = ok(await t.post('/api/v1/food/produce').send({ name: 'Spinach', unit: 'kg', costPerUnitCents: 400, shelfLifeDays: 3 }), 201);
    chia = ok(await t.post('/api/v1/catalog/products').send({ kind: 'INGREDIENT', name: 'Chia seeds', unit: 'kg', priceCents: 0, costCents: 1200, openingStock: 1 }), 201);
    // A past use-by date is refused.
    const past = await t.post('/api/v1/food/produce/receive').set(idem(t)).send({ lines: [{ productId: orange.id, quantity: 1, useBy: '2020-01-01' }] });
    expect(past.status).toBe(422);
    expect(past.body.error.code).toBe('USE_BY_PAST');
    // Not produce → refused.
    const notProduce = await t.post('/api/v1/food/produce/receive').set(idem(t)).send({ lines: [{ productId: chia.id, quantity: 1 }] });
    expect(notProduce.body.error.code).toBe('NOT_PRODUCE');
    const key = t.idem();
    const body = { supplierName: 'Green Farms', lines: [{ productId: orange.id, quantity: 10, unitCostCents: 180 }, { productId: spinach.id, quantity: 2, unitCostCents: 400 }] };
    const rec = ok(await t.post('/api/v1/food/produce/receive').set('Idempotency-Key', key).send(body), 201);
    expect(rec.batches).toHaveLength(2);
    expect(rec.batches[0]).toMatchObject({ receivedQty: 10, remainingQty: 10, unitCostCents: 180, daysLeft: 7, status: 'FRESH' });
    expect(rec.totalCents).toBe(1800 + 800);
    // Same key again: nothing received twice.
    ok(await t.post('/api/v1/food/produce/receive').set('Idempotency-Key', key).send(body), 201);
    expect(await stock(orange.id)).toBeCloseTo(12, 3);
    const row = await produceRow(orange.id);
    expect(row).toMatchObject({ unit: 'kg', shelfLifeDays: 7, onHand: 12, parQty: 5, status: 'OK' });
    expect(row.batches.map((b) => b.remainingQty)).toEqual([2, 10]);
  });

  it('a Large juice takes its own recipe in kg off stock, first-expiring batch first; boosters take theirs', async () => {
    boosters = ok(await t.post('/api/v1/catalog/modifier-groups').send({ name: 'Boosters', minSelect: 0, maxSelect: 2, modifiers: [{ name: 'Chia seeds', priceCents: 75, ingredientProductId: chia.id, ingredientQty: 0.015 }] }), 201);
    oj = ok(await t.post('/api/v1/catalog/products').send({ kind: 'MENU_ITEM', name: 'Fresh Orange', priceCents: 500, stationId: station.id, variants: [{ name: 'Regular', priceCents: 500 }, { name: 'Large', priceCents: 650 }], modifierGroupIds: [boosters.id] }), 201);
    ojLarge = oj.variants.find((v) => v.name === 'Large');
    ok(await t.put(`/api/v1/food/recipes/${oj.id}`).send({ yieldQty: 1, lines: [{ ingredientProductId: orange.id, quantity: 0.6, unit: 'kg' }] }));
    ok(await t.put(`/api/v1/food/recipes/${oj.id}`).send({ variantId: ojLarge.id, yieldQty: 1, lines: [{ ingredientProductId: orange.id, quantity: 0.9, unit: 'kg' }] }));
    green = ok(await t.post('/api/v1/catalog/products').send({ kind: 'MENU_ITEM', name: 'Green Detox', priceCents: 600, stationId: station.id, variants: [{ name: 'Regular', priceCents: 600 }, { name: 'Large', priceCents: 750 }] }), 201);
    greenLarge = green.variants.find((v) => v.name === 'Large');
    ok(await t.put(`/api/v1/food/recipes/${green.id}`).send({ variantId: greenLarge.id, yieldQty: 1, lines: [{ ingredientProductId: spinach.id, quantity: 0.1, unit: 'kg' }, { ingredientProductId: orange.id, quantity: 0.2, unit: 'kg' }] }));

    const order = ok(await sale({ meta: { callName: 'Mia' }, lines: [{ productId: oj.id, variantId: ojLarge.id, modifierIds: [boosters.modifiers[0].id], quantity: 2 }], payments: [{ method: 'CASH', amountCents: 5000, tenderedCents: 5000 }] }), 201).order;
    expect(order.status).toBe('PAID');
    expect(order.meta.callout).toEqual({ number: 1, name: 'Mia' });
    expect(await stock(orange.id)).toBeCloseTo(12 - 1.8, 3);
    expect(await stock(chia.id)).toBeCloseTo(1 - 0.03, 3);
    // FEFO: the 2 kg opening batch (expires first) is used up before the delivery.
    const row = await produceRow(orange.id);
    expect(row.batches.map((b) => b.remainingQty)).toEqual([0.2, 10]);
    expect(row.usedToday).toBeCloseTo(1.8, 3);
    expect(row.usedIn.map((u) => u.name).sort()).toEqual(['Fresh Orange', 'Fresh Orange (Large)', 'Green Detox (Large)']);
  });

  it('combo deals: sizes are required, each pick is a choice group, the picks come off stock through their recipes', async () => {
    // A juice that comes in sizes must name the size.
    const noSize = await t.post('/api/v1/food/combos').send({ name: 'Bad', priceCents: 1000, slots: [{ label: 'Juice', options: [{ productId: oj.id }] }] });
    expect(noSize.status).toBe(422);
    expect(noSize.body.error.code).toBe('COMBO_SIZE_REQUIRED');
    const dup = await t.post('/api/v1/food/combos').send({ name: 'Bad', priceCents: 1000, slots: [{ label: 'Juice', options: [{ productId: oj.id, variantId: ojLarge.id }, { productId: oj.id, variantId: ojLarge.id }] }] });
    expect(dup.body.error.code).toBe('COMBO_INVALID');
    // The Juicer cannot set up combos.
    expect((await juicer.post('/api/v1/food/combos').send({ name: 'Nope', priceCents: 1000, slots: [{ label: 'Juice', options: [{ productId: oj.id, variantId: ojLarge.id }] }] })).status).toBe(403);

    bar = ok(await t.post('/api/v1/catalog/products').send({ kind: 'GOODS', name: 'Energy Bar', priceCents: 300, openingStock: 10 }), 201);
    combo = ok(await t.post('/api/v1/food/combos').send({
      name: 'Two Large Juices + Bar', priceCents: 1500, stationId: station.id,
      slots: [
        { label: 'Juice', count: 2, options: [{ productId: oj.id, variantId: ojLarge.id }, { productId: green.id, variantId: greenLarge.id, upchargeCents: 100 }] },
        { label: 'Snack', options: [{ productId: bar.id }] },
      ],
    }), 201);
    expect(combo.groupIds).toHaveLength(3);
    const list = ok(await t.get('/api/v1/food/combos'));
    const c = list.find((x) => x.id === combo.id);
    expect(c.slots[0].options.map((o) => o.name)).toEqual(['Fresh Orange (Large)', 'Green Detox (Large)']);
    expect(c).toMatchObject({ priceCents: 1500, regularLowCents: 650 * 2 + 300, regularHighCents: 750 * 2 + 300, savingFromCents: 100 });

    // The till: the combo is an item with three required choice groups.
    const pos = ok(await t.get('/api/v1/catalog/pos'));
    const posCombo = pos.products.find((p) => p.id === combo.id);
    expect(posCombo.kind).toBe('BUNDLE');
    expect(posCombo.modifierGroups.map((g) => g.name)).toEqual(['Juice 1', 'Juice 2', 'Snack']);
    const pick = (gi, name) => posCombo.modifierGroups[gi].modifiers.find((m) => m.name.startsWith(name)).id;
    const missing = await sale({ lines: [{ productId: combo.id, modifierIds: [pick(0, 'Fresh'), pick(2, 'Energy')], quantity: 1 }], payments: [] });
    expect(missing.body.error.code).toBe('MODIFIER_REQUIRED');

    const orangeBefore = await stock(orange.id); const spinachBefore = await stock(spinach.id);
    const order = ok(await sale({ lines: [{ productId: combo.id, modifierIds: [pick(0, 'Fresh'), pick(1, 'Green'), pick(2, 'Energy')], quantity: 1 }], payments: [{ method: 'CASH', amountCents: 5000, tenderedCents: 5000 }] }), 201).order;
    expect(order.status).toBe('PAID');
    expect(Number(order.lines[0].modifiersCents)).toBe(100); // Green Detox upcharge
    // Large OJ 0.9 kg + Large Green 0.2 kg orange and 0.1 kg spinach; the bar comes off as itself.
    expect(await stock(orange.id)).toBeCloseTo(orangeBefore - 1.1, 3);
    expect(await stock(spinach.id)).toBeCloseTo(spinachBefore - 0.1, 3);
    expect(await stock(bar.id)).toBe(9);
    const ticket = ok(await t.get('/api/v1/food/kitchen/tickets')).find((k) => k.orderId === order.id);
    expect(ticket.items[0].name).toBe('Two Large Juices + Bar');

    // Change the price and choices: old groups switched off, new ones linked.
    ok(await t.put(`/api/v1/food/combos/${combo.id}`).send({ priceCents: 1400, slots: [{ label: 'Juice', count: 2, options: [{ productId: oj.id, variantId: ojLarge.id }] }] }));
    const pos2 = ok(await t.get('/api/v1/catalog/pos'));
    expect(pos2.products.find((p) => p.id === combo.id).modifierGroups.map((g) => g.name)).toEqual(['Juice 1', 'Juice 2']);
  });

  it('waste by reason, against a batch, and the end-of-day write-off of produce past its use-by date', async () => {
    const bad = await t.post('/api/v1/food/produce/waste').set(idem(t)).send({ productId: orange.id, quantity: 0.5, kind: 'NOPE' });
    expect(bad.status).toBe(422);
    const before = await stock(orange.id);
    const w = ok(await juicer.post('/api/v1/food/produce/waste').set(idem(juicer)).send({ productId: orange.id, quantity: 0.5, kind: 'BRUISED' }), 201);
    expect(w).toMatchObject({ kind: 'BRUISED', label: 'Bruised / damaged', reason: 'Bruised / damaged' });
    expect(Number(w.costCents)).toBe(Math.round(0.5 * Math.round((2 * 200 + 10 * 180) / 12))); // 0.5 kg at the average cost
    expect(await stock(orange.id)).toBeCloseTo(before - 0.5, 3);
    // The general waste log takes a reason code too, and groups by it.
    ok(await t.post('/api/v1/food/waste').send({ productId: orange.id, quantity: 0.2, kind: 'DROPPED' }), 201);
    const log = ok(await t.get('/api/v1/food/waste'));
    expect(log.byKind.map((k) => k.kind).sort()).toEqual(['BRUISED', 'DROPPED']);

    // Spinach delivery gone past its use-by (set back two days in the database).
    const spinachLot = (await produceRow(spinach.id)).batches[0];
    await bypass((tx) => tx.batch.update({ where: { id: spinachLot.id }, data: { expiresAt: new Date(Date.now() - 2 * 86400000) } }));
    const overview = ok(await t.get('/api/v1/food/produce'));
    expect(overview.useFirst.find((b) => b.id === spinachLot.id).status).toBe('EXPIRED');
    expect(overview.summary.expired).toBe(1);
    const left = spinachLot.remainingQty;
    const done = ok(await t.post('/api/v1/food/produce/write-off-expired').set(idem(t)).send({}));
    expect(done.writtenOff).toHaveLength(1);
    expect(done.writtenOff[0]).toMatchObject({ batchId: spinachLot.id, productName: 'Spinach', quantity: left });
    expect(done.totalCostCents).toBe(Math.round(left * 400));
    expect(await stock(spinach.id)).toBeCloseTo(0, 3);
    expect((await produceRow(spinach.id)).batches).toHaveLength(0);
    // Nothing left to write off.
    expect(ok(await t.post('/api/v1/food/produce/write-off-expired').set(idem(t)).send({})).writtenOff).toHaveLength(0);
  });

  it('cold-pressed bottles: the production run uses the fruit, selling a bottle does not take fruit again', async () => {
    bottle = ok(await t.post('/api/v1/catalog/products').send({ kind: 'GOODS', name: 'Cold-pressed OJ 350ml', priceCents: 700 }), 201);
    ok(await t.put(`/api/v1/food/recipes/${bottle.id}`).send({ yieldQty: 1, lines: [{ ingredientProductId: orange.id, quantity: 0.8, unit: 'kg' }] }));
    const before = await stock(orange.id);
    ok(await t.post('/api/v1/food/production').send({ productId: bottle.id, quantity: 5, expiresAt: new Date(Date.now() + 3 * 86400000).toISOString().slice(0, 10) }), 201);
    expect(await stock(orange.id)).toBeCloseTo(before - 4, 3);
    expect(await stock(bottle.id)).toBe(5);
    ok(await sale({ sendToKitchen: false, lines: [{ productId: bottle.id, quantity: 1 }], payments: [{ method: 'CASH', amountCents: 5000, tenderedCents: 5000 }] }), 201);
    expect(await stock(bottle.id)).toBe(4);
    expect(await stock(orange.id)).toBeCloseTo(before - 4, 3);
    const overview = ok(await t.get('/api/v1/food/produce'));
    expect(overview.bottles.find((b) => b.productId === bottle.id)).toMatchObject({ remainingQty: 4, daysLeft: 3, status: 'FRESH' });
  });

  it('juice report: fruit used vs wasted, waste by reason, sizes, combos with picks and savings', async () => {
    const r = ok(await t.get('/api/v1/food/produce/report'));
    const o = r.fruit.find((f) => f.name === 'Orange');
    // Used = juices sold (1.8 + 1.1 kg) + the cold-pressed run (4 kg); wasted = bruised + dropped.
    expect(o.usedQty).toBeCloseTo(1.8 + 1.1 + 4, 3);
    expect(o.wastedQty).toBeCloseTo(0.7, 3);
    expect(o.wastePercent).toBeCloseTo(Math.round((0.7 / 7.6) * 1000) / 10, 1);
    expect(r.fruit.find((f) => f.name === 'Spinach').wastedQty).toBeCloseTo(1.9, 3);
    expect(r.wasteByKind.map((k) => k.kind).sort()).toEqual(['BRUISED', 'DROPPED', 'EXPIRED']);
    expect(r.sizes.find((s) => s.size === 'Large').quantity).toBe(2);
    const c = r.combos.find((x) => x.productId === combo.id);
    expect(c.sold).toBe(1);
    expect(c.choices.map((x) => x.name).sort()).toEqual(['Energy Bar', 'Fresh Orange (Large)', 'Green Detox (Large)']);
    expect(c.savingCents).toBe(650 + 750 + 300 - 1600);
  });

  it('the Juicer can see fruit stock and log waste but not change shelf life; a Restaurant has no juice screens', async () => {
    ok(await juicer.get('/api/v1/food/produce'));
    expect((await juicer.put(`/api/v1/food/produce/${orange.id}`).send({ shelfLifeDays: 9 })).status).toBe(403);
    ok(await t.put(`/api/v1/food/produce/${orange.id}`).send({ shelfLifeDays: 9, parQty: 6 }));
    expect((await produceRow(orange.id))).toMatchObject({ shelfLifeDays: 9, parQty: 6 });
    const restaurant = await registerTenant('RESTAURANT');
    const r1 = await restaurant.get('/api/v1/food/produce');
    expect(r1.status).toBe(403);
    expect(r1.body.error.code).toBe('FEATURE_OFF');
    expect((await restaurant.get('/api/v1/food/combos')).body.error.code).toBe('FEATURE_OFF');
  });
});
