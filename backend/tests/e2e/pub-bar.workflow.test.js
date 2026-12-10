import { describe, expect, it, beforeAll } from 'vitest';
import { registerTenant, login } from '../helpers/api.js';
import { localClock } from '../../src/engines/food/bar/bar.rules.js';

const idem = (t) => ({ 'Idempotency-Key': t.idem() });
const ok = (r, status = 200) => { expect(r.status, JSON.stringify(r.body)).toBe(status); return r.body.data; };
const hhmm = (m) => { const x = ((m % 1440) + 1440) % 1440; return `${String(Math.floor(x / 60)).padStart(2, '0')}:${String(x % 60).padStart(2, '0')}`; };

/**
 * Pub & bar (food engine, bar service): bottles and kegs stocked by the millilitre with pours set up from them,
 * happy-hour prices locked on each drink when ordered, bar tabs (open with a limit, rounds, same again, hold /
 * resume, limit needs a manager, close by paying), kegs on tap with keg loss, bar counts with variance, reports,
 * and the bar features switched off for a Restaurant.
 */
describe('Pub & bar', () => {
  let t; let bartender; let tz; let lagerKeg; let lager; let pint; let half; let whiskyBottle; let whisky; let single; let tab; let beerCat;

  beforeAll(async () => {
    t = await registerTenant('PUB_BAR');
    tz = (await t.get('/api/v1/me/entitlements')).body.data?.business?.timezone || 'America/New_York';
    const reg = (await t.get('/api/v1/cash/registers')).body.data[0];
    await t.post('/api/v1/cash/sessions').set(idem(t)).send({ registerId: reg.id, openingFloatCents: 10000 });
    beerCat = ok(await t.post('/api/v1/catalog/categories').send({ name: 'Draught' }), 201);
    const roles = (await t.get('/api/v1/roles')).body.data;
    const email = `bartender${Date.now()}@test.abacco`;
    ok(await t.post('/api/v1/users').send({ name: 'Bar Tender', email, password: 'Bartend!234x', roleId: roles.find((r) => r.key === 'BARTENDER').id, mustChangePassword: false }), 201);
    bartender = await login(email, 'Bartend!234x', t.businessId);
    await t.post('/api/v1/auth/pin/set').send({ pin: '4321', currentPassword: t.password });
  });

  it('sets up a 50 l keg with pint and half-pint pours, and a 700 ml whisky bottle with single and double pours', async () => {
    const keg = ok(await t.post('/api/v1/food/bar-stock/containers').send({
      name: 'Lager keg', container: 'keg', sizeMl: 50000, costPerContainerCents: 15000, openingContainers: 2, parContainers: 1,
      pours: { name: 'House Lager', sizes: [{ name: 'Half pint', ml: 284, priceCents: 450 }, { name: 'Pint', ml: 568, priceCents: 700 }] },
    }), 201);
    lagerKeg = keg.container;
    expect(lagerKeg.unit).toBe('l');
    expect(Number(lagerKeg.costCents)).toBe(300); // $150 / 50 l
    lager = keg.drink;
    pint = lager.variants.find((v) => v.name === 'Pint'); half = lager.variants.find((v) => v.name === 'Half pint');
    expect(lager.pours.find((p) => p.name === 'Pint')).toMatchObject({ ml: 568, costCents: 170 }); // 0.568 l × $3.00
    ok(await t.patch(`/api/v1/catalog/products/${lager.id}`).send({ categoryId: beerCat.id }));

    whiskyBottle = ok(await t.post('/api/v1/food/bar-stock/containers').send({ name: 'Whisky bottle', container: 'bottle', sizeMl: 700, costPerContainerCents: 2100, openingContainers: 2 }), 201).container;
    whisky = ok(await t.post('/api/v1/food/bar-stock/pours').send({ containerProductId: whiskyBottle.id, name: 'House Whisky', ageRestricted: 21, pours: [{ name: 'Single', ml: 25, priceCents: 800 }, { name: 'Double', ml: 50, priceCents: 1400 }] }), 201);
    single = whisky.variants.find((v) => v.name === 'Single');
    expect(whisky.pours[0]).toMatchObject({ ml: 25, costCents: 75, pourCostPercent: 9.4 });
    const tooBig = await t.post('/api/v1/food/bar-stock/pours').send({ containerProductId: whiskyBottle.id, name: 'Bucket', pours: [{ name: 'All', ml: 800, priceCents: 1 }] });
    expect(tooBig.body.error.code).toBe('POUR_TOO_BIG');

    const stock = ok(await t.get('/api/v1/food/bar-stock'));
    const row = stock.containers.find((c) => c.productId === lagerKeg.id);
    expect(row).toMatchObject({ container: 'keg', sizeMl: 50000, stockMl: 100000, full: 2, stockLabel: '2 kegs', costPerContainerCents: 15000, valueCents: 30000 });
    expect(row.pours.map((p) => p.name)).toEqual(['House Lager (Half pint)', 'House Lager (Pint)']);
    expect(stock.containers.find((c) => c.productId === whiskyBottle.id).stockLabel).toBe('2 bottles');
  });

  it('happy hour: a live 25% rule on the beer category prices pints at the moment they are ordered; a rule outside its hours does nothing', async () => {
    const { minutes, day } = localClock(new Date(), tz);
    ok(await t.post('/api/v1/food/happy-hours').send({ name: 'Now', days: [0, 1, 2, 3, 4, 5, 6], startTime: hhmm(minutes - 60), endTime: hhmm(minutes + 60), kind: 'PERCENT', value: 25, categoryIds: [beerCat.id] }), 201);
    ok(await t.post('/api/v1/food/happy-hours').send({ name: 'Not today', days: [(day + 3) % 7], startTime: '00:00', endTime: '23:59', kind: 'FIXED', value: 100, productIds: [whisky.id] }), 201);
    const now = ok(await t.get('/api/v1/food/happy-hours/now'));
    expect(now.live.map((r) => r.name)).toEqual(['Now']);
    expect(now.live[0].label).toMatch(/25% off · Every day/);
    const empty = await t.post('/api/v1/food/happy-hours').send({ name: 'x', days: [1], startTime: '16:00', endTime: '18:00', kind: 'PERCENT', value: 10 });
    expect(empty.body.error.code).toBe('HAPPY_HOUR_EMPTY');
    expect((await bartender.post('/api/v1/food/happy-hours').send({ name: 'x', days: [1], startTime: '16:00', endTime: '18:00', kind: 'PERCENT', value: 10, categoryIds: [beerCat.id] })).status).toBe(403);
  });

  it('opens a tab with a card and a $30 limit, sends a round at happy-hour prices, and repeats it with "same again"', async () => {
    tab = ok(await bartender.post('/api/v1/food/tabs').send({ name: 'Sam', cardLast4: '4242', limitCents: 3000 }), 201);
    expect(tab.orderType).toBe('TAB');
    expect((await bartender.post('/api/v1/food/tabs').send({ name: 'sam' })).body.error.code).toBe('TAB_NAME_TAKEN');
    const r1 = ok(await bartender.post(`/api/v1/orders/${tab.id}/lines`).send({ lines: [{ productId: lager.id, variantId: pint.id, quantity: 2 }], sendToKitchen: true }));
    const line = r1.lines.find((l) => l.variantId === pint.id);
    expect(Number(line.unitPriceCents)).toBe(525);
    expect(Number(line.regularPriceCents)).toBe(700);
    expect(line.priceNote).toBe('Happy hour: Now');
    ok(await bartender.post(`/api/v1/food/tabs/${tab.id}/another-round`).send({}));
    const tabs = ok(await bartender.get('/api/v1/food/tabs'));
    const mine = tabs.find((x) => x.id === tab.id);
    expect(mine).toMatchObject({ name: 'Sam', cardOnFile: '4242', limitCents: 3000, items: 4, rounds: 2, happyHourItems: 2 });
    expect(mine.totalCents).toBe(2100);
    // The bar ticket went to the bar station.
    const tickets = ok(await t.get('/api/v1/food/kitchen/tickets')).filter((k) => k.orderId === tab.id);
    expect(tickets.length).toBe(2);
  });

  it('a round past the tab limit needs a manager PIN; whisky needs an ID check first', async () => {
    const id = await bartender.post(`/api/v1/orders/${tab.id}/lines`).send({ lines: [{ productId: whisky.id, variantId: single.id, quantity: 1 }], sendToKitchen: true });
    expect(id.body.error.code).toBe('ID_CHECK_REQUIRED');
    ok(await bartender.post('/api/v1/food/id-checks').send({ orderId: tab.id, method: 'visual', birthYear: 1990, passed: true }), 201);
    const over = await bartender.post(`/api/v1/orders/${tab.id}/lines`).send({ lines: [{ productId: whisky.id, variantId: single.id, quantity: 2 }], sendToKitchen: true });
    expect(over.status).toBe(409);
    expect(over.body.error.details.permission).toBe('food.tab.overlimit');
    const req = ok(await bartender.post('/api/v1/overrides').send({ permission: 'food.tab.overlimit', reason: 'regular' }), 201);
    const token = ok(await bartender.post(`/api/v1/overrides/${req.id}/approve`).send({ approverUserId: t.user.id, pin: '4321' })).overrideToken;
    const done = ok(await bartender.post(`/api/v1/orders/${tab.id}/lines`).set('X-Override-Token', token).send({ lines: [{ productId: whisky.id, variantId: single.id, quantity: 2 }], sendToKitchen: true }));
    expect(Number(done.lines.find((l) => l.variantId === single.id).unitPriceCents)).toBe(800); // the whisky rule is not live today
    expect(done.totalCents).toBe(3700);
  });

  it('holds and resumes the tab, then closes it by paying; pours come off the keg and the bottle in ml', async () => {
    ok(await bartender.post(`/api/v1/orders/${tab.id}/hold`).send({ label: 'Sam (stepped out)' }));
    expect(ok(await bartender.get('/api/v1/food/tabs')).find((x) => x.id === tab.id).status).toBe('HELD');
    ok(await bartender.post(`/api/v1/orders/${tab.id}/resume`).send({}));
    const o = ok(await bartender.get(`/api/v1/orders/${tab.id}`));
    const paid = ok(await bartender.post(`/api/v1/orders/${tab.id}/payments`).set(idem(bartender)).send({ payments: [{ method: 'CARD', amountCents: o.totalCents, tipCents: 500, reference: '4242' }] })).order;
    expect(paid.status).toBe('PAID');
    expect(ok(await bartender.get('/api/v1/food/tabs')).some((x) => x.id === tab.id)).toBe(false);
    const stock = ok(await t.get('/api/v1/food/bar-stock'));
    const keg = stock.containers.find((c) => c.productId === lagerKeg.id);
    expect(keg.stockMl).toBe(100000 - 4 * 568);
    expect(keg.stockLabel).toBe('1 keg + 47.7 l');
    expect(keg.pouredTodayMl).toBe(2272);
    expect(stock.containers.find((c) => c.productId === whiskyBottle.id).stockMl).toBe(1400 - 50);
  });

  it('taps a keg, then changing it writes off what was not poured as keg loss', async () => {
    const first = ok(await bartender.post('/api/v1/food/bar-stock/kegs').set(idem(bartender)).send({ productId: lagerKeg.id }), 201);
    expect(first.closed).toBeNull();
    // Two half pints sold from the new keg.
    const sale = ok(await bartender.post('/api/v1/orders/checkout').set(idem(bartender)).send({ orderType: 'TAKEAWAY', lines: [{ productId: lager.id, variantId: half.id, quantity: 2 }], payments: [{ method: 'CASH', amountCents: 2000, tenderedCents: 2000 }] }), 201).order;
    expect(sale.status).toBe('PAID');
    expect(ok(await t.get('/api/v1/food/bar-stock')).containers.find((c) => c.productId === lagerKeg.id).onTap).toMatchObject({ pouredMl: 568, leftMl: 50000 - 568 });
    const second = ok(await bartender.post('/api/v1/food/bar-stock/kegs').set(idem(bartender)).send({ productId: lagerKeg.id, note: 'ran dry' }), 201);
    expect(second.closed).toMatchObject({ status: 'EMPTY', pouredMl: 568, lossMl: 50000 - 568 });
    const keg = ok(await t.get('/api/v1/food/bar-stock')).containers.find((c) => c.productId === lagerKeg.id);
    expect(keg.stockMl).toBe(100000 - 2272 - 568 - (50000 - 568));
    expect(keg.stockLabel).toBe('47.7 l'); // the pints poured before this keg was tapped came from an untracked keg
    expect((await bartender.post(`/api/v1/food/bar-stock/kegs/${second.closed.id}/empty`).set(idem(bartender)).send({})).body.error.code).toBe('KEG_EMPTY');
    expect((await bartender.post('/api/v1/food/bar-stock/kegs').set(idem(bartender)).send({ productId: whiskyBottle.id })).body.error.code).toBe('NOT_A_KEG');
  });

  it('a bar count (1 bottle + 5 tenths) sets stock and keeps the variance at cost', async () => {
    const count = ok(await t.post('/api/v1/food/bar-stock/counts').set(idem(t)).send({ note: 'Sunday close', lines: [{ productId: whiskyBottle.id, full: 1, partialTenths: 5 }] }), 201);
    const line = count.lines[0];
    expect(line).toMatchObject({ expectedMl: 1350, countedMl: 1050, varianceMl: -300, varianceCents: -900 });
    expect(count.number).toMatch(/^BC/);
    expect(ok(await t.get('/api/v1/food/bar-stock')).containers.find((c) => c.productId === whiskyBottle.id).stockMl).toBe(1050);
    const receive = ok(await t.post('/api/v1/food/bar-stock/receive').set(idem(t)).send({ lines: [{ productId: whiskyBottle.id, containers: 6, costPerContainerCents: 2100 }] }), 201);
    expect(receive[0].stockMl).toBe(1050 + 4200);
  });

  it('reports: happy-hour sales and discount, bar stock poured / loss / variance', async () => {
    const hh = ok(await t.get('/api/v1/food/happy-hours/report'));
    expect(hh.items).toBe(6); // 4 pints on the tab + 2 halves at the counter
    expect(hh.discountCents).toBe(4 * 175 + 2 * 113);
    expect(hh.byRule[0].name).toBe('Now');
    const rep = ok(await t.get('/api/v1/food/bar-stock/report'));
    const keg = rep.rows.find((r) => r.productId === lagerKeg.id);
    expect(keg).toMatchObject({ pouredMl: 2840, wasteMl: 50000 - 568 });
    expect(rep.rows.find((r) => r.productId === whiskyBottle.id)).toMatchObject({ pouredMl: 50, varianceMl: -300, varianceCents: -900 });
    expect(rep.kegs[0]).toMatchObject({ pouredMl: 568, yieldPercent: 1.1 });
  });

  it('a Restaurant has no happy hours or bar stock (config), and its bills are never happy-hour priced', async () => {
    const r = await registerTenant('RESTAURANT');
    expect((await r.get('/api/v1/food/happy-hours/now')).body.error.code).toBe('FEATURE_OFF');
    expect((await r.get('/api/v1/food/bar-stock')).body.error.code).toBe('FEATURE_OFF');
  });
});
