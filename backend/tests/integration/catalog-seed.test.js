import { describe, expect, it, beforeAll, afterAll } from 'vitest';
import { PrismaClient } from '../../generated/main/index.js';
import { registerTenant } from '../helpers/api.js';
import { seedCatalog, expandItems } from '../../prisma/seed/catalog/catalog.seeder.js';
import { PLATFORM_SEEDS } from '../../prisma/seed/catalog/data/index.js';
import { invalidateTenantContext } from '../../src/core/businesses/tenantContext.service.js';
import { isValidGs1 } from '../../src/shared/utils/barcode.js';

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
    expect(Object.keys(PLATFORM_SEEDS).sort()).toEqual(['coffee-shop', 'fruits-veggies', 'hardware-store', 'hotel', 'juice-center', 'liquor-wholesaler', 'pub-bar', 'restaurant', 'sports-store', 'supermarket']);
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
  for (const slug of ['pub-bar', 'coffee-shop', 'juice-center', 'hardware-store', 'sports-store', 'fruits-veggies', 'hotel', 'liquor-wholesaler']) {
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
