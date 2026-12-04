/**
 * Catalog starter seeder: adds a ready-made menu / product list to an EXISTING business.
 *
 * Safe to run again: a product is skipped when the business already has the same SKU or the same name,
 * categories and modifier groups are matched by name, and opening stock is only booked for products
 * created in this run. Nothing that exists is changed or deleted, so prices you edited stay as they are.
 *
 * Prices in the data files are Indian rupees (₹) and are stored as paise. For INR businesses the GST
 * groups the data needs (0%, 5%, 18%, 40%, liquor/state VAT) are created next to the business default.
 */
import { gs1CheckDigit } from '../../../src/shared/utils/barcode.js';
import { applyStockMovement } from '../../../src/core/inventory/inventory.service.js';
import { logChange } from '../../../src/shared/events/outbox.js';
import { writeAudit } from '../../../src/core/audit/audit.service.js';

/**
 * Tax slabs used by the starter data (data files name them 'GST 5%' etc.; businesses only ever see "Tax" names:
 * see TAX_GROUP_NAME). One rate per slab, no GST split.
 */
export const TAX_GROUPS = {
  'GST 0%': [],
  'GST 5%': [['TAX5', 'Tax 5%', 5]],
  'GST 18%': [['TAX18', 'Tax 18%', 18]],
  'GST 40%': [['TAX40', 'Tax 40%', 40]],
  // Liquor: rate starts at 0, set your state's rate.
  'Liquor - state VAT': [['TAX_LIQUOR', 'Liquor tax (set your rate)', 0]],
};
/** Name the business sees for a data-file slab. */
export const TAX_GROUP_NAME = (key) => (key === 'Liquor - state VAT' ? 'Liquor tax' : key.replace(/^GST /, 'Tax '));

const rupees = (r) => BigInt(Math.round(Number(r) * 100));
const slug = (s) => s.toUpperCase().replace(/&/g, 'AND').replace(/[^A-Z0-9]+/g, '-').replace(/^-|-$/g, '');

/** Stable SKU from the item name, so re-ordering the data never changes an item's identity. */
export function skuFor(prefix, name) {
  return `${prefix}-${slug(name)}`.slice(0, 40).replace(/-$/, '');
}

/** In-store EAN-13 (prefix 2 = restricted circulation), stable per SKU. Replace with the pack's real barcode if it has one. */
export function storeBarcode(platformCode, sku) {
  let h = 2166136261;
  for (const ch of sku) { h ^= ch.charCodeAt(0); h = Math.imul(h, 16777619) >>> 0; }
  const base = `2${platformCode}${String(h % 1e9).padStart(9, '0')}`;
  return `${base}${gs1CheckDigit(base)}`;
}

/** Flattens a data file into product rows with SKUs, barcodes and paise prices; throws on duplicate SKUs. */
export function expandItems(data) {
  const out = [];
  const seen = new Set();
  for (const cat of data.categories) {
    for (const [name, priceRupees, opts = {}] of cat.items) {
      const kind = opts.kind || cat.kind || data.kind || 'GOODS';
      const sku = opts.sku || skuFor(data.prefix, name);
      if (seen.has(sku)) throw new Error(`${data.slug}: duplicate SKU ${sku} (${name})`);
      seen.add(sku);
      const measured = !!(opts.weight || opts.measured);
      const tracked = kind === 'GOODS' || kind === 'INGREDIENT';
      const priceCents = rupees(priceRupees);
      out.push({
        category: cat, name, kind, sku, opts,
        priceCents,
        costCents: opts.cost !== undefined ? rupees(opts.cost) : BigInt(Math.round(Number(priceCents) * (cat.costRatio ?? data.costRatio ?? 0.7))),
        unit: opts.unit || (opts.weight ? 'kg' : cat.unit || 'each'),
        soldByWeight: measured,
        barcode: data.barcodes && tracked && !measured && !opts.noBarcode ? storeBarcode(data.barcodeCode, sku) : null,
        plu: opts.plu ? String(opts.plu) : null,
        trackStock: tracked,
        stock: tracked ? (opts.stock ?? cat.stock ?? data.stock ?? 24) : 0,
        taxGroup: opts.tax || cat.tax || data.tax || null,
      });
    }
  }
  return out;
}

async function ensureTaxGroups(tx, ctx, names) {
  const map = new Map();
  for (const name of names) {
    const label = TAX_GROUP_NAME(name);
    let group = await tx.taxGroup.findFirst({ where: { businessId: ctx.businessId, name: label } });
    if (!group) {
      group = await tx.taxGroup.create({ data: { accountId: ctx.accountId, businessId: ctx.businessId, name: label, isDefault: false } });
      for (const [code, rName, rate] of TAX_GROUPS[name]) {
        const find = (c) => tx.taxRate.findUnique({ where: { businessId_code: { businessId: ctx.businessId, code: c } } });
        const make = (c) => tx.taxRate.create({ data: { accountId: ctx.accountId, businessId: ctx.businessId, code: c, name: rName, rate, jurisdiction: null } });
        let r = await find(code);
        if (r && Number(r.rate) !== rate) {
          // The business already uses this code for another rate: keep theirs, add ours under a suffixed code.
          const alt = `${code}_${String(rate).replace('.', '_')}`;
          r = (await find(alt)) ?? (await make(alt));
        } else if (!r) r = await make(code);
        await tx.taxGroupRate.create({ data: { accountId: ctx.accountId, businessId: ctx.businessId, groupId: group.id, rateId: r.id } });
      }
    }
    map.set(name, group.id);
  }
  return map;
}

/**
 * Seeds one business inside an RLS-bypass transaction `tx`.
 * Returns counts: { categories, products, skipped, modifierGroups, stockedProducts }.
 */
export async function seedCatalog(tx, business, data, { log = () => {} } = {}) {
  const ctx = { accountId: business.accountId, businessId: business.id, userId: null, requestId: 'catalog-seed' };
  const s = { accountId: ctx.accountId, businessId: ctx.businessId };
  const items = expandItems(data);
  const india = business.currency === 'INR';
  const stats = { categories: 0, products: 0, skipped: 0, modifierGroups: 0, stockedProducts: 0 };

  // Tax groups (INR businesses only; other countries keep their default tax group).
  let taxIds = new Map();
  if (india) {
    const needed = new Set([data.tax, ...data.categories.map((c) => c.tax), ...items.map((i) => i.taxGroup)].filter(Boolean));
    taxIds = await ensureTaxGroups(tx, ctx, [...needed]);
  }

  // Units
  const units = { each: 'Each', kg: 'Kilogram', g: 'Gram', l: 'Litre', ml: 'Millilitre', m: 'Metre', pc: 'Piece', pack: 'Pack', dozen: 'Dozen', bunch: 'Bunch', case: 'Case', bag: 'Bag', set: 'Set', pair: 'Pair', box: 'Box', plate: 'Plate', glass: 'Glass', night: 'Night' };
  const usedUnits = [...new Set(items.map((i) => i.unit))];
  await tx.unit.createMany({ data: usedUnits.map((code) => ({ ...s, code, name: units[code] || code })), skipDuplicates: true });

  // Kitchen / bar stations (food engine) by kind.
  const stations = data.engine === 'food' ? await tx.foodKitchenStation.findMany({ where: { businessId: ctx.businessId } }) : [];
  const stationFor = (kind) => (kind ? (stations.find((x) => x.kind === kind)?.id ?? stations[0]?.id ?? null) : null);

  // Modifier groups (matched by name).
  const groups = {};
  for (const g of data.modifierGroups || []) {
    let group = await tx.modifierGroup.findFirst({ where: { businessId: ctx.businessId, name: g.name, isActive: true } });
    if (!group) {
      group = await tx.modifierGroup.create({ data: { ...s, name: g.name, minSelect: g.min ?? 0, maxSelect: g.max ?? 1, modifiers: { create: g.options.map(([name, r], i) => ({ ...s, name, priceCents: rupees(r), sortOrder: i })) } } });
      stats.modifierGroups += 1;
    }
    groups[g.name] = group.id;
  }

  // Categories (matched by name; top level).
  const existingCats = await tx.category.findMany({ where: { businessId: ctx.businessId, deletedAt: null } });
  const catIds = new Map(existingCats.map((c) => [c.name.toLowerCase(), c.id]));
  let catSort = existingCats.length;
  for (const cat of data.categories) {
    if (catIds.has(cat.name.toLowerCase())) continue;
    const taxGroupId = taxIds.get(cat.tax || data.tax) ?? null;
    const c = await tx.category.create({ data: { ...s, name: cat.name, icon: cat.icon ?? null, color: cat.color ?? null, sortOrder: catSort++, taxGroupId } });
    await logChange(tx, ctx, 'category', c.id, 'insert', c);
    catIds.set(cat.name.toLowerCase(), c.id);
    stats.categories += 1;
  }

  // Products: skip when the SKU or the name already exists. Each product carries its own GST group, so
  // categories that already existed (e.g. departments made at sign-up) keep their own tax setting.
  const existing = await tx.product.findMany({ where: { businessId: ctx.businessId, deletedAt: null }, select: { sku: true, name: true } });
  const haveSku = new Set(existing.map((p) => p.sku).filter(Boolean));
  const haveName = new Set(existing.map((p) => p.name.trim().toLowerCase()));
  const sortBase = await tx.product.count({ where: { businessId: ctx.businessId } });
  let sort = sortBase;
  for (const it of items) {
    if (haveSku.has(it.sku) || haveName.has(it.name.trim().toLowerCase())) { stats.skipped += 1; continue; }
    const { opts } = it;
    let barcode = it.barcode;
    if (barcode && await tx.product.findFirst({ where: { businessId: ctx.businessId, barcode }, select: { id: true } })) barcode = null;
    const attributes = { ...(opts.attrs || {}), ...(opts.veg !== undefined ? { veg: opts.veg } : {}), seed: data.slug };
    const p = await tx.product.create({ data: {
      ...s, categoryId: catIds.get(it.category.name.toLowerCase()) ?? null, kind: it.kind, name: it.name,
      kitchenName: opts.kitchenName ?? null, description: opts.desc ?? null, sku: it.sku, shortCode: opts.code ?? null, barcode, plu: it.plu,
      unit: it.unit, soldByWeight: it.soldByWeight, priceCents: it.priceCents, costCents: it.costCents,
      taxGroupId: it.taxGroup ? (taxIds.get(it.taxGroup) ?? null) : null,
      trackStock: it.trackStock, lowStockThreshold: it.trackStock ? (opts.low ?? Math.max(1, Math.round(it.stock / 5))) : 0, reorderQty: it.trackStock ? (opts.reorder ?? it.stock) : 0,
      isQuickKey: !!opts.quick, ageRestricted: opts.age ?? it.category.age ?? null,
      stationId: stationFor(opts.station || it.category.station || (data.engine === 'food' && it.kind === 'MENU_ITEM' ? 'kitchen' : null)),
      prepMinutes: opts.prep ?? it.category.prep ?? null, attributes, sortOrder: sort++,
    } });
    let vs = 0;
    for (const [vName, vRupees, vAttrs] of opts.variants || []) {
      await tx.productVariant.create({ data: { ...s, productId: p.id, name: vName, priceCents: rupees(vRupees), costCents: it.costCents, sku: `${it.sku}-${slug(vName)}`.slice(0, 48), attributes: vAttrs || {}, sortOrder: vs++ } });
    }
    let gs = 0;
    for (const gName of opts.groups || it.category.groups || []) {
      if (!groups[gName]) throw new Error(`${data.slug}: unknown modifier group "${gName}" on ${it.name}`);
      await tx.productModifierGroup.create({ data: { ...s, productId: p.id, groupId: groups[gName], sortOrder: gs++ } });
    }
    await logChange(tx, ctx, 'product', p.id, 'insert', p);
    if (it.trackStock && it.stock > 0) {
      await applyStockMovement(tx, ctx, { productId: p.id, quantity: it.stock, type: 'OPENING', reason: 'Opening stock (catalog seed)', unitCostCents: Number(it.costCents), refType: 'catalog-seed', refId: p.id });
      stats.stockedProducts += 1;
    }
    haveSku.add(it.sku); haveName.add(it.name.trim().toLowerCase());
    stats.products += 1;
  }

  if (stats.products || stats.categories || stats.modifierGroups) {
    await writeAudit(tx, ctx, 'catalog.seeded', { entity: 'business', entityId: ctx.businessId, after: { platform: data.slug, ...stats } });
  }
  log(`  ${business.name} (${business.id}): +${stats.products} products, +${stats.categories} categories, +${stats.modifierGroups} modifier groups, ${stats.skipped} already there`);
  return stats;
}
