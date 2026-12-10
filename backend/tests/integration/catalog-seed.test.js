import { describe, expect, it, beforeAll, afterAll } from 'vitest';
import { PrismaClient } from '../../generated/main/index.js';
import { registerTenant } from '../helpers/api.js';
import { seedCatalog, expandItems } from '../../prisma/seed/catalog/catalog.seeder.js';
import { PLATFORM_SEEDS } from '../../prisma/seed/catalog/data/index.js';
import { invalidateTenantContext } from '../../src/core/businesses/tenantContext.service.js';
import { isValidGs1 } from '../../src/shared/utils/barcode.js';
import { BUSINESS_TYPES } from '../../src/shared/config/businessTypes.js';
import { sampleCatalogFor } from '../../src/core/catalog/sampleCatalog.js';

const db = new PrismaClient({ datasourceUrl: process.env.MIGRATION_MAIN_URL });
const bypass = (fn) => db.$transaction(async (tx) => { await tx.$executeRaw`SELECT set_config('app.rls_bypass', 'on', true)`; return fn(tx); }, { timeout: 180000 });

/** A registered tenant whose business is switched to INR (India) so the GST groups are created. */
async function indianTenant(type) {
  const t = await registerTenant(type);
  const business = await bypass((tx) => tx.business.update({ where: { id: t.businessId }, data: { currency: 'INR' } }));
  invalidateTenantContext({ businessId: t.businessId });
  return { t, business };
}

afterAll(() => db.$disconnect());

describe('catalog starter seeds: data files', () => {
  it('every platform file has at least 50 items with unique SKUs and valid barcodes', () => {
    expect(Object.keys(PLATFORM_SEEDS).sort()).toEqual(['coffee-shop', 'fast-food', 'fruits-veggies', 'hardware-store', 'hotel', 'juice-center', 'liquor-wholesaler', 'pub-bar', 'restaurant', 'sports-store', 'supermarket']);
    for (const data of Object.values(PLATFORM_SEEDS)) {
      const items = expandItems(data);
      expect(items.length, data.slug).toBeGreaterThanOrEqual(50);
      for (const it of items) {
        expect(it.priceCents > 0n, `${data.slug} ${it.name} price`).toBe(true);
        if (it.barcode) expect(isValidGs1(it.barcode), `${it.name} ${it.barcode}`).toBe(true);
      }
      const codes = items.map((i) => i.barcode).filter(Boolean);
      expect(new Set(codes).size, `${data.slug} barcodes`).toBe(codes.length);
    }
  });
});

describe('catalog starter seeds: every built platform has one', () => {
  it('each launched platform (except clinics / hospital: health data) ships 50+ sample items', () => {
    const launched = Object.values(BUSINESS_TYPES).filter((t) => t.launch === 'full' && t.engine !== 'health');
    expect(launched.length).toBeGreaterThan(0);
    for (const t of launched) {
      const data = sampleCatalogFor(t.key);
      expect(data, `${t.key}: add prisma/seed/catalog/data/${t.slug}.seed.js`).toBeTruthy();
      expect(data.key).toBe(t.key);
      expect(expandItems(data).length, t.key).toBeGreaterThanOrEqual(50);
    }
  });

  it('non-INR businesses get tidy local sample prices', () => {
    const inr = expandItems(PLATFORM_SEEDS['pub-bar']);
    const usd = expandItems(PLATFORM_SEEDS['pub-bar'], 'USD');
    const lager = (rows) => rows.find((i) => i.name === 'Lager Draught');
    expect(lager(inr).priceCents).toBe(22000n);
    expect(lager(usd).priceCents).toBe(725n);
    for (const it of usd) expect(Number(it.priceCents) % 5, it.name).toBe(0);
  });
});

describe('catalog starter seeds: restaurant', () => {
  let t; let business;
  beforeAll(async () => { ({ t, business } = await indianTenant('RESTAURANT')); });

  it('adds the menu with modifiers, variants and kitchen stations, and a second run adds nothing', async () => {
    const data = PLATFORM_SEEDS.restaurant;
    const first = await bypass((tx) => seedCatalog(tx, business, data));
    expect(first.products).toBeGreaterThanOrEqual(50);
    expect(first.modifierGroups).toBe(data.modifierGroups.length);
    const second = await bypass((tx) => seedCatalog(tx, business, data));
    expect(second).toMatchObject({ products: 0, categories: 0, modifierGroups: 0, stockedProducts: 0 });
    expect(second.skipped).toBe(expandItems(data).length);

    const pos = await t.get('/api/v1/catalog/pos');
    expect(pos.status, JSON.stringify(pos.body)).toBe(200);
    const byName = new Map(pos.body.data.products.map((p) => [p.name, p]));
    const bc = byName.get('Butter Chicken');
    expect(bc.priceCents).toBe(34000);
    expect(bc.stationId).toBeTruthy();
    expect(bc.modifierGroups.map((g) => g.name)).toEqual(['Spice level', 'Curry add-ons']);
    expect(bc.taxRates.reduce((s, r) => s + r.rate, 0)).toBe(5);
    expect(byName.get('Chicken Biryani').variants.map((v) => v.name)).toEqual(['Regular', 'Family pack']);
    expect(byName.get('Packaged Drinking Water 1 L').stock).toBe(120);
  });
});

describe('catalog starter seeds: supermarket', () => {
  let t; let business;
  beforeAll(async () => { ({ t, business } = await indianTenant('SUPERMARKET')); });

  it('adds products with barcodes, GST slabs and opening stock once', async () => {
    const data = PLATFORM_SEEDS.supermarket;
    await bypass((tx) => seedCatalog(tx, business, data));
    await bypass((tx) => seedCatalog(tx, business, data));
    // Registered as a US store (then switched to INR), so it also has the US deposit / bag-fee items: not seed items.
    const all = await bypass((tx) => tx.product.findMany({ where: { businessId: business.id }, select: { attributes: true } }));
    expect(all.filter((p) => !p.attributes?.role).length).toBe(expandItems(data).length);

    const milk = expandItems(data).find((i) => i.name === 'Toned Milk 500 ml');
    const scan = await t.get(`/api/v1/catalog/lookup?code=${milk.barcode}`);
    expect(scan.status, JSON.stringify(scan.body)).toBe(200);
    expect(scan.body.data.product.taxRates).toEqual([]); // GST 0%
    const detergent = await t.get(`/api/v1/catalog/lookup?code=${expandItems(data).find((i) => i.name === 'Detergent Powder 1 kg').barcode}`);
    expect(detergent.body.data.product.taxRates.reduce((s, r) => s + r.rate, 0)).toBe(18);
    const onion = await t.get('/api/v1/catalog/lookup?code=4093');
    expect(onion.body.data.product).toMatchObject({ name: 'Onion', soldByWeight: true, unit: 'kg' });

    const movements = await bypass((tx) => tx.stockMovement.count({ where: { businessId: business.id, refType: 'catalog-seed' } }));
    expect(movements).toBe(expandItems(data).filter((i) => i.stock > 0).length);
    const groups = await bypass((tx) => tx.taxGroup.findMany({ where: { businessId: business.id } }));
    expect(groups.filter((g) => g.isDefault).map((g) => g.name)).toHaveLength(1);
  });
});

describe('catalog starter seeds: every other platform', () => {
  for (const slug of ['pub-bar', 'coffee-shop', 'juice-center', 'fast-food', 'hardware-store', 'sports-store', 'fruits-veggies', 'hotel', 'liquor-wholesaler']) {
    it(`seeds ${slug} idempotently`, async () => {
      const data = PLATFORM_SEEDS[slug];
      const { business } = await indianTenant(data.key);
      const first = await bypass((tx) => seedCatalog(tx, business, data));
      expect(first.products).toBe(expandItems(data).length);
      const second = await bypass((tx) => seedCatalog(tx, business, data));
      expect(second.products).toBe(0);
    });
  }
});

describe('catalog starter seeds: pub & bar measures, kegs and happy hours', () => {
  it('pours come off bottles and kegs by size, kegs are tapped, happy hours are set', async () => {
    const data = PLATFORM_SEEDS['pub-bar'];
    const { t, business } = await indianTenant('PUB_BAR');
    const first = await bypass((tx) => seedCatalog(tx, business, data));
    expect(first).toMatchObject({ ingredients: data.ingredients.length, kegs: 4, happyHours: 2 });
    expect(first.products).toBeGreaterThanOrEqual(50);
    const again = await bypass((tx) => seedCatalog(tx, business, data));
    expect(again).toMatchObject({ products: 0, ingredients: 0, recipes: 0, kegs: 0, happyHours: 0 });

    const whisky = await bypass((tx) => tx.product.findFirst({ where: { businessId: business.id, name: 'Premium Whisky 750 ml' } }));
    expect(whisky).toMatchObject({ kind: 'INGREDIENT', unit: 'l', attributes: expect.objectContaining({ bar: { container: 'bottle', sizeMl: 750 } }) });
    const peg = await bypass((tx) => tx.product.findFirst({ where: { businessId: business.id, name: 'Premium Whisky (30 ml)' }, include: { variants: true } }));
    expect(peg.attributes.bar.pourFrom).toBe(whisky.id);
    const recipes = await bypass((tx) => tx.foodRecipe.findMany({ where: { productId: peg.id }, include: { lines: true } }));
    const ml = Object.fromEntries(recipes.map((r) => [peg.variants.find((v) => v.id === r.variantId).name, Number(r.lines[0].quantity)]));
    expect(ml).toEqual({ '30 ml': 0.03, '60 ml': 0.06 });

    const kegs = await t.get('/api/v1/food/bar-stock/kegs');
    expect(kegs.status, JSON.stringify(kegs.body)).toBe(200);
    expect(kegs.body.data.filter((k) => k.status === 'TAPPED').length).toBe(4);
    const bar = await t.get('/api/v1/food/bar-stock');
    expect(bar.status, JSON.stringify(bar.body)).toBe(200);
    expect(JSON.stringify(bar.body)).toContain('Premium Whisky 750 ml');
    const stock = await bypass((tx) => tx.stockLevel.findFirst({ where: { businessId: business.id, productId: whisky.id } }));
    expect(Number(stock.quantity)).toBe(4.5);
  });
});

describe('catalog starter seeds: juice center fruit by weight', () => {
  it('fruit is stocked in kg with dated batches and every juice size has a recipe', async () => {
    const data = PLATFORM_SEEDS['juice-center'];
    const { t, business } = await indianTenant('JUICE_CENTER');
    const first = await bypass((tx) => seedCatalog(tx, business, data));
    expect(first.products).toBeGreaterThanOrEqual(50);
    expect(first.recipes).toBeGreaterThan(40);
    const oj = await bypass((tx) => tx.product.findFirst({ where: { businessId: business.id, name: 'Orange Juice' }, include: { variants: true } }));
    const recipes = await bypass((tx) => tx.foodRecipe.findMany({ where: { productId: oj.id }, include: { lines: true } }));
    const kg = Object.fromEntries(recipes.map((r) => [oj.variants.find((v) => v.id === r.variantId).name, Number(r.lines[0].quantity)]));
    expect(kg).toEqual({ Regular: 0.6, Large: 0.9 });
    const orange = await bypass((tx) => tx.product.findFirst({ where: { businessId: business.id, name: 'Orange' } }));
    expect(orange).toMatchObject({ kind: 'INGREDIENT', unit: 'kg', soldByWeight: true });
    const batches = await bypass((tx) => tx.batch.findMany({ where: { businessId: business.id, productId: orange.id } }));
    expect(batches).toHaveLength(1);
    expect(Number(batches[0].remainingQty)).toBe(40);
    const produce = await t.get('/api/v1/food/produce');
    expect(produce.status, JSON.stringify(produce.body)).toBe(200);
    expect(produce.body.data.produce.map((p) => p.name)).toEqual(expect.arrayContaining(['Orange', 'Mango', 'Watermelon']));
  });
});

describe('catalog starter seeds: Load sample menu button (API)', () => {
  it('owner loads the sample menu into a US fast-food business in dollars; a second load adds nothing', async () => {
    const t = await registerTenant('FAST_FOOD');
    const before = await t.get('/api/v1/catalog/sample-data');
    expect(before.status, JSON.stringify(before.body)).toBe(200);
    expect(before.body.data).toMatchObject({ available: true, loaded: 0 });
    const r = await t.post('/api/v1/catalog/sample-data');
    expect(r.status, JSON.stringify(r.body)).toBe(201);
    expect(r.body.data.products).toBeGreaterThanOrEqual(50);
    const again = await t.post('/api/v1/catalog/sample-data');
    expect(again.body.data.products).toBe(0);
    const pos = await t.get('/api/v1/catalog/pos');
    const burger = pos.body.data.products.find((p) => p.name === 'Classic Veg Burger');
    expect(burger.priceCents).toBe(300); // ₹89 sample price → $3.00
  });
});
