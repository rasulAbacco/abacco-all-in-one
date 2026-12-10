/**
 * Sample catalog loader: adds a ready-made menu / product list (50+ items) to an EXISTING business.
 * Used by `npm run db:seed` (demo businesses), `npm run seed:catalog` (any business), "Add business"
 * (new businesses, unless the owner unticks it) and the "Load sample menu" button (POST /catalog/sample-data).
 *
 * Safe to run again: a product is skipped when the business already has the same SKU or the same name;
 * categories, modifier groups, ingredients and happy hours are matched by name; recipes, opening stock,
 * produce batches and tapped kegs are only made for things created in this run. Nothing that exists is
 * changed or deleted, so prices you edited stay as they are. Every item it makes carries attributes.seed.
 *
 * Data files (prisma/seed/catalog/data) are priced in Indian rupees. INR businesses get those prices and the
 * GST groups; other currencies get the same menu at local-looking sample prices (see SAMPLE_PRICE_DIVISOR)
 * and keep their own default tax.
 *
 * Data file extras (all optional):
 *   ingredients: [{ name, unit, cost, stock, attrs }]   stocked ingredients (cost per unit in ₹). attrs.bar
 *                 = { container, sizeMl } makes a bottle / keg (unit "l"); attrs.produce = { shelfLifeDays }
 *                 makes fresh produce (gets a dated batch for its opening stock).
 *   item opts:    recipe [[ingredient, qty]], variantRecipes { size: [[ingredient, qty]] }, instructions,
 *                 pourFrom (bottle / keg the drink is poured from), image (https URL).
 *   modifier option: [name, ₹, ingredient?, qty?] takes the ingredient off stock when chosen.
 *   kegs:        [ingredient name]  tapped kegs (pub & bar).
 *   happyHours:  [{ name, days, start, end, kind, value, categories, products }] (FIXED / AMOUNT_OFF value in ₹).
 */
import { gs1CheckDigit } from '../../shared/utils/barcode.js';
import { applyStockMovement } from '../inventory/inventory.service.js';
import { logChange } from '../../shared/events/outbox.js';
import { writeAudit } from '../audit/audit.service.js';
import { BUSINESS_TYPES } from '../../shared/config/businessTypes.js';
import { PLATFORM_SEEDS } from '../../../prisma/seed/catalog/data/index.js';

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

/**
 * Sample prices outside India: rupee menu prices divided by roughly what a café / bar menu costs there in rupees
 * (menu-price parity, not the exchange rate), rounded to tidy prices. Currencies not listed keep the rupee numbers.
 */
export const SAMPLE_PRICE_DIVISOR = {
  INR: 1, NPR: 1 / 1.6, BDT: 1 / 1.3, PKR: 1 / 3, LKR: 1 / 3,
  USD: 30, CAD: 24, AUD: 22, NZD: 20, GBP: 38, EUR: 34, CHF: 28, AED: 9, SAR: 9, QAR: 9, OMR: 90, KWD: 100, BHD: 90,
  SGD: 24, MYR: 8, ZAR: 5, KES: 1 / 1.6,
};

const slug = (s) => s.toUpperCase().replace(/&/g, 'AND').replace(/[^A-Z0-9]+/g, '-').replace(/^-|-$/g, '');
const paise = (r) => BigInt(Math.round(Number(r) * 100));

/** Price converter for a currency: menu prices are rounded to tidy amounts; costs to the cent. */
export function pricing(currency = 'INR') {
  const div = SAMPLE_PRICE_DIVISOR[String(currency).toUpperCase()] ?? 1;
  const tidy = (v) => {
    if (div <= 1) return Math.round(v);
    if (v < 1) return Math.max(0.05, Math.round(v * 20) / 20);
    if (v < 20) return Math.round(v * 4) / 4;
    if (v < 100) return Math.round(v * 2) / 2;
    return Math.round(v);
  };
  return {
    divisor: div,
    price: (r) => (Number(r) > 0 ? paise(tidy(Number(r) / div)) : 0n),
    cost: (r) => paise(Number(r) / div),
  };
}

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

/** Flattens a data file into product rows with SKUs, barcodes and prices (paise, or `currency`); throws on bad data. */
export function expandItems(data, currency = 'INR') {
  const money = pricing(currency);
  const out = [];
  const seen = new Set();
  const ingredients = new Set((data.ingredients || []).map((i) => i.name));
  const groups = new Set((data.modifierGroups || []).map((g) => g.name));
  for (const cat of data.categories) {
    for (const [name, priceRupees, opts = {}] of cat.items) {
      const kind = opts.kind || cat.kind || data.kind || 'GOODS';
      const sku = opts.sku || skuFor(data.prefix, name);
      if (seen.has(sku)) throw new Error(`${data.slug}: duplicate SKU ${sku} (${name})`);
      seen.add(sku);
      const recipeRows = [...(opts.recipe || []), ...Object.values(opts.variantRecipes || {}).flat()];
      for (const [ing] of recipeRows) if (!ingredients.has(ing)) throw new Error(`${data.slug}: ${name} uses unknown ingredient "${ing}"`);
      if (opts.pourFrom && !ingredients.has(opts.pourFrom)) throw new Error(`${data.slug}: ${name} pours from unknown "${opts.pourFrom}"`);
      for (const v of Object.keys(opts.variantRecipes || {})) if (!(opts.variants || []).some(([n]) => n === v)) throw new Error(`${data.slug}: ${name} has a recipe for unknown size "${v}"`);
      for (const g of opts.groups || cat.groups || []) if (!groups.has(g)) throw new Error(`${data.slug}: unknown modifier group "${g}" on ${name}`);
      const measured = !!(opts.weight || opts.measured);
      const tracked = kind === 'GOODS' || kind === 'INGREDIENT';
      const priceCents = money.price(priceRupees);
      const ratio = cat.costRatio ?? data.costRatio ?? 0.7;
      out.push({
        category: cat, name, kind, sku, opts,
        priceCents,
        costCents: opts.cost !== undefined ? money.cost(opts.cost) : BigInt(Math.round(Number(priceCents) * ratio)),
        unit: opts.unit || (opts.weight ? 'kg' : cat.unit || 'each'),
        soldByWeight: measured,
        barcode: data.barcodes && tracked && !measured && !opts.noBarcode ? storeBarcode(data.barcodeCode, sku) : null,
        plu: opts.plu ? String(opts.plu) : null,
        trackStock: tracked,
        stock: tracked ? (opts.stock ?? cat.stock ?? data.stock ?? 24) : 0,
        taxGroup: opts.tax || cat.tax || data.tax || null,
        image: opts.image || cat.image || null,
      });
    }
  }
  for (const g of data.modifierGroups || []) {
    for (const [, , ing] of g.options) if (ing && !ingredients.has(ing)) throw new Error(`${data.slug}: modifier ${g.name} uses unknown ingredient "${ing}"`);
  }
  for (const k of data.kegs || []) if (!ingredients.has(k)) throw new Error(`${data.slug}: keg "${k}" is not an ingredient`);
  return out;
}

/** Sample data for a business type key (RESTAURANT …) or slug, or null when the platform has none. */
export function sampleCatalogFor(typeOrSlug) {
  const t = BUSINESS_TYPES[typeOrSlug];
  return PLATFORM_SEEDS[t ? t.slug : typeOrSlug] ?? null;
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

const UNIT_NAMES = { each: 'Each', kg: 'Kilogram', g: 'Gram', l: 'Litre', ml: 'Millilitre', m: 'Metre', pc: 'Piece', pack: 'Pack', dozen: 'Dozen', bunch: 'Bunch', case: 'Case', bag: 'Bag', set: 'Set', pair: 'Pair', box: 'Box', plate: 'Plate', glass: 'Glass', night: 'Night' };
const dayUtc = (n = 0) => { const d = new Date(); d.setUTCHours(0, 0, 0, 0); return new Date(d.getTime() + n * 86400000); };

/**
 * Loads one platform's sample catalog into `business` ({ id, accountId, name, currency }) inside transaction `tx`
 * (withTenant for that business, or an RLS-bypass transaction). Returns counts:
 * { categories, products, skipped, modifierGroups, stockedProducts, ingredients, recipes, kegs, happyHours }.
 */
export async function seedCatalog(tx, business, data, { log = () => {}, userId = null } = {}) {
  const ctx = { accountId: business.accountId, businessId: business.id, userId, requestId: 'catalog-seed' };
  const s = { accountId: ctx.accountId, businessId: ctx.businessId };
  const currency = business.currency || 'INR';
  const money = pricing(currency);
  const items = expandItems(data, currency);
  const india = currency === 'INR';
  const food = data.engine === 'food';
  const stats = { categories: 0, products: 0, skipped: 0, modifierGroups: 0, stockedProducts: 0, ingredients: 0, recipes: 0, kegs: 0, happyHours: 0 };

  // Tax groups (INR businesses only; other countries keep their default tax group).
  let taxIds = new Map();
  if (india) {
    const needed = new Set([data.tax, ...data.categories.map((c) => c.tax), ...items.map((i) => i.taxGroup)].filter(Boolean));
    taxIds = await ensureTaxGroups(tx, ctx, [...needed]);
  }

  // Units
  const usedUnits = [...new Set([...items.map((i) => i.unit), ...(data.ingredients || []).map((i) => i.unit)])];
  await tx.unit.createMany({ data: usedUnits.map((code) => ({ ...s, code, name: UNIT_NAMES[code] || code })), skipDuplicates: true });

  // Kitchen / bar stations (food engine) by kind.
  const stations = food ? await tx.foodKitchenStation.findMany({ where: { businessId: ctx.businessId } }) : [];
  const stationFor = (kind) => (kind ? (stations.find((x) => x.kind === kind)?.id ?? stations[0]?.id ?? null) : null);

  const existing = await tx.product.findMany({ where: { businessId: ctx.businessId, deletedAt: null }, select: { id: true, sku: true, name: true } });
  const haveSku = new Set(existing.map((p) => p.sku).filter(Boolean));
  const byName = new Map(existing.map((p) => [p.name.trim().toLowerCase(), p.id]));
  let sort = await tx.product.count({ where: { businessId: ctx.businessId } });

  // Ingredients (stocked raw materials, bottles and kegs, fresh produce), matched by name.
  const ing = new Map();
  const newIngredients = new Set();
  for (const d of data.ingredients || []) {
    const key = d.name.trim().toLowerCase();
    if (byName.has(key)) { ing.set(d.name, byName.get(key)); continue; }
    const sku = skuFor(`${data.prefix}-I`, d.name);
    const costCents = money.cost(d.cost);
    const stock = Number(d.stock || 0);
    const p = await tx.product.create({ data: {
      ...s, kind: 'INGREDIENT', name: d.name, sku: haveSku.has(sku) ? null : sku, unit: d.unit, soldByWeight: d.unit === 'kg',
      priceCents: 0n, costCents, trackStock: true, lowStockThreshold: d.par ?? Math.round((stock / 4) * 1000) / 1000, reorderQty: d.reorder ?? stock,
      attributes: { ...(d.attrs || {}), seed: data.slug }, sortOrder: sort++,
    } });
    await logChange(tx, ctx, 'product', p.id, 'insert', p);
    if (stock > 0) {
      let batchId;
      const shelf = d.attrs?.produce?.shelfLifeDays;
      if (shelf) {
        const b = await tx.batch.create({ data: { ...s, productId: p.id, lotNumber: `SAMPLE-${slug(d.name).slice(0, 20)}`, expiresAt: dayUtc(Math.max(1, shelf - 1)), receivedQty: stock, remainingQty: stock, costCents, origin: 'catalog-seed' } });
        batchId = b.id;
      }
      await applyStockMovement(tx, ctx, { productId: p.id, quantity: stock, type: 'OPENING', reason: 'Opening stock (sample data)', unitCostCents: Number(costCents), refType: 'catalog-seed', refId: p.id, batchId });
    }
    ing.set(d.name, p.id); byName.set(key, p.id); haveSku.add(sku); newIngredients.add(d.name);
    stats.ingredients += 1;
  }

  // Modifier groups (matched by name). An option may take an ingredient off stock.
  const groups = {};
  for (const g of data.modifierGroups || []) {
    let group = await tx.modifierGroup.findFirst({ where: { businessId: ctx.businessId, name: g.name, isActive: true } });
    if (!group) {
      group = await tx.modifierGroup.create({ data: { ...s, name: g.name, minSelect: g.min ?? 0, maxSelect: g.max ?? 1, modifiers: { create: g.options.map(([name, r, ingName, qty], i) => ({
        ...s, name, priceCents: money.price(r), sortOrder: i, ...(ingName && ing.get(ingName) ? { ingredientProductId: ing.get(ingName), ingredientQty: qty } : {}),
      })) } } });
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
    const c = await tx.category.create({ data: { ...s, name: cat.name, icon: cat.icon ?? null, color: cat.color ?? null, imageUrl: cat.image ?? null, sortOrder: catSort++, taxGroupId } });
    await logChange(tx, ctx, 'category', c.id, 'insert', c);
    catIds.set(cat.name.toLowerCase(), c.id);
    stats.categories += 1;
  }

  // Products: skip when the SKU or the name already exists. Each product carries its own GST group, so
  // categories that already existed (e.g. departments made at sign-up) keep their own tax setting.
  const recipeLines = (rows) => ({ create: rows.map(([iName, q]) => ({ ...s, ingredientProductId: ing.get(iName), quantity: q, unit: (data.ingredients.find((x) => x.name === iName)?.unit) || 'each' })) });
  for (const it of items) {
    const key = it.name.trim().toLowerCase();
    if (haveSku.has(it.sku) || byName.has(key)) { stats.skipped += 1; continue; }
    const { opts } = it;
    let barcode = it.barcode;
    if (barcode && await tx.product.findFirst({ where: { businessId: ctx.businessId, barcode }, select: { id: true } })) barcode = null;
    const attributes = {
      ...(opts.attrs || {}), ...(opts.veg !== undefined ? { veg: opts.veg } : {}),
      ...(opts.pourFrom && ing.get(opts.pourFrom) ? { bar: { pourFrom: ing.get(opts.pourFrom) } } : {}), seed: data.slug,
    };
    const p = await tx.product.create({ data: {
      ...s, categoryId: catIds.get(it.category.name.toLowerCase()) ?? null, kind: it.kind, name: it.name,
      kitchenName: opts.kitchenName ?? null, description: opts.desc ?? null, sku: it.sku, shortCode: opts.code ?? null, barcode, plu: it.plu,
      unit: it.unit, soldByWeight: it.soldByWeight, priceCents: it.priceCents, costCents: it.costCents, imageUrl: it.image,
      taxGroupId: it.taxGroup ? (taxIds.get(it.taxGroup) ?? null) : null,
      trackStock: it.trackStock, lowStockThreshold: it.trackStock ? (opts.low ?? Math.max(1, Math.round(it.stock / 5))) : 0, reorderQty: it.trackStock ? (opts.reorder ?? it.stock) : 0,
      isQuickKey: !!opts.quick, ageRestricted: opts.age ?? it.category.age ?? null,
      stationId: stationFor(opts.station || it.category.station || (food && it.kind === 'MENU_ITEM' ? 'kitchen' : null)),
      prepMinutes: opts.prep ?? it.category.prep ?? null, attributes, sortOrder: sort++,
    } });
    const variantIds = new Map();
    let vs = 0;
    for (const [vName, vRupees, vAttrs] of opts.variants || []) {
      const v = await tx.productVariant.create({ data: { ...s, productId: p.id, name: vName, priceCents: money.price(vRupees), costCents: it.costCents, sku: `${it.sku}-${slug(vName)}`.slice(0, 48), attributes: vAttrs || {}, sortOrder: vs++ } });
      variantIds.set(vName, v.id);
    }
    let gs = 0;
    for (const gName of opts.groups || it.category.groups || []) {
      await tx.productModifierGroup.create({ data: { ...s, productId: p.id, groupId: groups[gName], sortOrder: gs++ } });
    }
    // Recipes (food engine): the base recipe and one per size; stock comes off through them when the item sells.
    if (food && opts.recipe) {
      await tx.foodRecipe.create({ data: { ...s, productId: p.id, yieldQty: 1, instructions: opts.instructions ?? null, lines: recipeLines(opts.recipe) } });
      stats.recipes += 1;
    }
    if (food) {
      for (const [vName, rows] of Object.entries(opts.variantRecipes || {})) {
        await tx.foodRecipe.create({ data: { ...s, productId: p.id, variantId: variantIds.get(vName), yieldQty: 1, instructions: opts.instructions ?? null, lines: recipeLines(rows) } });
        stats.recipes += 1;
      }
    }
    await logChange(tx, ctx, 'product', p.id, 'insert', p);
    if (it.trackStock && it.stock > 0) {
      await applyStockMovement(tx, ctx, { productId: p.id, quantity: it.stock, type: 'OPENING', reason: 'Opening stock (sample data)', unitCostCents: Number(it.costCents), refType: 'catalog-seed', refId: p.id });
      stats.stockedProducts += 1;
    }
    haveSku.add(it.sku); byName.set(key, p.id);
    stats.products += 1;
  }

  // Kegs on tap (pub & bar): only for kegs created now, and only when nothing is tapped for that product yet.
  if (food) {
    for (const name of data.kegs || []) {
      if (!newIngredients.has(name)) continue;
      const productId = ing.get(name);
      if (await tx.foodKeg.findFirst({ where: { businessId: ctx.businessId, productId, status: 'TAPPED' } })) continue;
      const sizeMl = data.ingredients.find((x) => x.name === name)?.attrs?.bar?.sizeMl;
      await tx.foodKeg.create({ data: { ...s, productId, sizeMl, note: 'Sample keg on tap' } });
      stats.kegs += 1;
    }
    for (const h of data.happyHours || []) {
      if (await tx.foodHappyHour.findFirst({ where: { businessId: ctx.businessId, name: h.name } })) continue;
      const value = h.kind === 'PERCENT' ? h.value : Number(money.price(h.value));
      await tx.foodHappyHour.create({ data: {
        ...s, name: h.name, days: h.days, startTime: h.start, endTime: h.end, kind: h.kind, value,
        categoryIds: (h.categories || []).map((n) => catIds.get(n.toLowerCase())).filter(Boolean),
        productIds: (h.products || []).map((n) => byName.get(n.toLowerCase())).filter(Boolean),
      } });
      stats.happyHours += 1;
    }
  }

  if (stats.products || stats.categories || stats.modifierGroups || stats.ingredients) {
    await writeAudit(tx, ctx, 'catalog.seeded', { entity: 'business', entityId: ctx.businessId, after: { platform: data.slug, currency, ...stats } });
  }
  log(`  ${business.name} (${business.id}): +${stats.products} products, +${stats.ingredients} ingredients, +${stats.recipes} recipes, +${stats.categories} categories, +${stats.modifierGroups} modifier groups, ${stats.skipped} already there`);
  return stats;
}
