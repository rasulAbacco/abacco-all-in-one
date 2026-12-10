import { withTenant } from '../../shared/db/transaction.js';
import { BusinessRuleError, ConflictError, NotFoundError } from '../../shared/errors/index.js';
import { emitEvent, logChange } from '../../shared/events/outbox.js';
import { barcodeCandidates, parseScaleLabel } from '../../shared/utils/barcode.js';
import { writeAudit } from '../audit/audit.service.js';
import { applyStockMovement } from '../inventory/inventory.service.js';
import { resolveTaxRates } from '../tax/tax.service.js';
import { catalogRepository as repo } from './catalog.repository.js';

function attachStock(products, levels) {
  const by = new Map();
  for (const l of levels) by.set(l.productId, (by.get(l.productId) || 0) + Number(l.quantity));
  return products.map((p) => ({ ...p, stock: by.get(p.id) ?? 0 }));
}

function shapePosProduct(p, taxRates) {
  return {
    id: p.id, kind: p.kind, name: p.name, kitchenName: p.kitchenName, description: p.description ?? null, categoryId: p.categoryId, sku: p.sku, shortCode: p.shortCode, barcode: p.barcode, plu: p.plu,
    unit: p.unit, soldByWeight: p.soldByWeight, priceCents: p.priceCents, discountPercent: p.discountPercent, isQuickKey: p.isQuickKey, isAvailable: p.isAvailable,
    ageRestricted: p.ageRestricted, stationId: p.stationId, imageUrl: p.imageUrl, attributes: p.attributes, trackStock: p.trackStock, lowStockThreshold: p.lowStockThreshold, stock: p.stock,
    barcodes: (p.barcodes || []).map((b) => ({ code: b.code, variantId: b.variantId, packQty: b.packQty })),
    variants: (p.variants || []).map((v) => ({ id: v.id, name: v.name, sku: v.sku, barcode: v.barcode, priceCents: v.priceCents })),
    modifierGroups: (p.modifierGroups || []).map(({ group }) => ({ id: group.id, name: group.name, minSelect: group.minSelect, maxSelect: group.maxSelect, modifiers: group.modifiers.map((m) => ({ id: m.id, name: m.name, priceCents: m.priceCents })) })),
    taxRates: taxRates.get(p.id) || [],
    // Combo contents (kind BUNDLE): what the combo includes, for menus and self-order screens.
    bundleItems: (p.bundleItems || []).map((b) => ({ productId: b.productId, variantId: b.variantId ?? null, quantity: Number(b.quantity) })),
  };
}

async function writeVariants(tx, ctx, productId, variants) {
  for (const v of variants) await repo.createVariant(tx, ctx, productId, v);
}

/**
 * Public API: create a product inside an existing transaction (validated input, same as POST /catalog/products).
 * Used by engines that set up items together with their own records (e.g. Pub & bar pours with their recipes).
 */
export async function createProductTx(tx, ctx, input) {
  const { variants, modifierGroupIds, bundleItems, openingStock, ...data } = input;
  const p = await repo.createProduct(tx, ctx, { ...data, kind: bundleItems?.length ? 'BUNDLE' : data.kind, createdById: ctx.userId });
  if (variants?.length) await writeVariants(tx, ctx, p.id, variants);
  if (modifierGroupIds?.length) await repo.setProductModifierGroups(tx, ctx, p.id, modifierGroupIds);
  if (bundleItems?.length) await repo.setBundleItems(tx, ctx, p.id, bundleItems);
  if (openingStock) await applyStockMovement(tx, ctx, { productId: p.id, quantity: openingStock, type: 'OPENING', reason: 'Opening stock', unitCostCents: data.costCents, refType: 'product' });
  await logChange(tx, ctx, 'product', p.id, 'insert', p);
  await writeAudit(tx, ctx, 'catalog.product.created', { entity: 'product', entityId: p.id, after: { name: p.name, priceCents: p.priceCents } });
  return repo.product(tx, ctx, p.id);
}

/** Public API: update a product inside an existing transaction (same rules as PATCH /catalog/products/:id). */
export async function updateProductTx(tx, ctx, id, input) {
  const { variants, modifierGroupIds, bundleItems, version, ...data } = input;
  const before = await repo.product(tx, ctx, id);
  if (!before) throw new NotFoundError('Product');
  if (version !== undefined && version !== before.version) throw new ConflictError('This product was changed by someone else. Reload and try again.', 'VERSION_CONFLICT');
  const p = await repo.updateProduct(tx, ctx, id, { ...data, version: { increment: 1 } });
  if (data.priceCents !== undefined && data.priceCents !== before.priceCents) {
    await repo.addPriceHistory(tx, ctx, { productId: id, oldPriceCents: before.priceCents, newPriceCents: data.priceCents, changedById: ctx.userId });
  }
  if (variants) await writeVariants(tx, ctx, id, variants);
  if (modifierGroupIds) await repo.setProductModifierGroups(tx, ctx, id, modifierGroupIds);
  if (bundleItems) await repo.setBundleItems(tx, ctx, id, bundleItems);
  await logChange(tx, ctx, 'product', id, 'update', p, p.version);
  await emitEvent(tx, ctx, 'catalog.updated', { productId: id });
  await writeAudit(tx, ctx, 'catalog.product.updated', { entity: 'product', entityId: id, before: { name: before.name, priceCents: before.priceCents }, after: data });
  return repo.product(tx, ctx, id);
}

/**
 * Public API: create (id null) or update a modifier group with its options inside an existing transaction
 * (e.g. Juice center combo choices built together with the combo item).
 */
export async function saveModifierGroupTx(tx, ctx, id, { modifiers, ...input }) {
  if (input.minSelect > input.maxSelect) throw new BusinessRuleError('Minimum cannot be above maximum.', 'MODIFIER_RANGE');
  const g = id ? await repo.updateModifierGroup(tx, ctx, id, input) : await repo.createModifierGroup(tx, ctx, input);
  let i = 0;
  for (const m of modifiers) await repo.upsertModifier(tx, ctx, g.id, m, i++);
  return repo.modifierGroup(tx, ctx, g.id);
}

/** Tax-group usage for Settings → Tax (public to the tax feature; it never reads catalog tables itself). */
export const catalogTaxGroups = {
  /** Map<groupId, { products, categories }> */
  usage: async (tx, ctx) => {
    const [p, c] = await Promise.all([
      tx.product.groupBy({ by: ['taxGroupId'], where: { businessId: ctx.businessId, deletedAt: null, taxGroupId: { not: null } }, _count: true }),
      tx.category.groupBy({ by: ['taxGroupId'], where: { businessId: ctx.businessId, deletedAt: null, taxGroupId: { not: null } }, _count: true }),
    ]);
    const out = new Map();
    for (const r of p) out.set(r.taxGroupId, { products: r._count, categories: 0 });
    for (const r of c) out.set(r.taxGroupId, { ...(out.get(r.taxGroupId) || { products: 0 }), categories: r._count });
    return out;
  },
  /** Items and categories on `groupId` go back to the business default group. */
  release: async (tx, ctx, groupId) => {
    const products = await tx.product.updateMany({ where: { businessId: ctx.businessId, taxGroupId: groupId }, data: { taxGroupId: null } });
    const categories = await tx.category.updateMany({ where: { businessId: ctx.businessId, taxGroupId: groupId }, data: { taxGroupId: null } });
    return { products: products.count, categories: categories.count };
  },
};

export const catalogService = {
  // ── categories ──
  categories: (ctx) => withTenant(ctx, async (tx) => ({ data: (await repo.categories(tx, ctx)).map(({ _count, ...c }) => ({ ...c, productCount: _count.products, childCount: _count.children })) })),
  createCategory: (ctx, input) => withTenant(ctx, async (tx) => {
    if (input.parentId && !(await repo.category(tx, ctx, input.parentId))) throw new NotFoundError('Parent category');
    const c = await repo.createCategory(tx, ctx, input);
    await logChange(tx, ctx, 'category', c.id, 'insert', c);
    return { data: c };
  }),
  updateCategory: (ctx, id, input) => withTenant(ctx, async (tx) => {
    if (input.parentId === id) throw new BusinessRuleError('A category cannot be its own parent.', 'CATEGORY_CYCLE');
    const c = await repo.updateCategory(tx, ctx, id, input);
    await logChange(tx, ctx, 'category', id, 'update', c);
    return { data: c };
  }),
  /** Categories that hold products or sub-categories are kept (deactivated), so old bills and reports stay correct. */
  removeCategory: (ctx, id) => withTenant(ctx, async (tx) => {
    const c = await repo.category(tx, ctx, id);
    if (!c) throw new NotFoundError('Category');
    const inUse = c._count.products > 0 || c._count.children > 0;
    const data = await repo.updateCategory(tx, ctx, id, inUse ? { isActive: false } : { deletedAt: new Date(), isActive: false });
    await logChange(tx, ctx, 'category', id, inUse ? 'update' : 'delete', data);
    return { data: { id, kept: inUse } };
  }),

  units: (ctx) => withTenant(ctx, async (tx) => ({ data: await repo.units(tx, ctx) })),
  createUnit: (ctx, input) => withTenant(ctx, async (tx) => ({ data: await repo.createUnit(tx, ctx, input) })),

  // ── products ──
  list: (ctx, q) => withTenant(ctx, async (tx) => {
    const page = await repo.listProducts(tx, ctx, q);
    const levels = await repo.stockFor(tx, ctx, page.data.map((p) => p.id));
    return { ...page, data: attachStock(page.data, levels) };
  }),

  /** Everything the POS needs in one call (cached offline in Dexie): products, variants, modifiers, tax, stock. */
  posCatalog: (ctx) => withTenant(ctx, async (tx) => {
    const [products, categories] = await Promise.all([repo.posProducts(tx, ctx), repo.categories(tx, ctx)]);
    const levels = await repo.stockFor(tx, ctx, products.map((p) => p.id));
    const taxes = await resolveTaxRates(tx, ctx, products);
    return { data: { products: attachStock(products, levels).map((p) => shapePosProduct(p, taxes)), categories: categories.filter((c) => c.isActive).map(({ _count, ...c }) => c), generatedAt: new Date().toISOString() } };
  }),

  get: (ctx, id) => withTenant(ctx, async (tx) => {
    const p = await repo.product(tx, ctx, id);
    if (!p) throw new NotFoundError('Product');
    const levels = await repo.stockFor(tx, ctx, [id]);
    return { data: attachStock([p], levels)[0] };
  }),

  create: (ctx, input) => withTenant(ctx, async (tx) => ({ data: await createProductTx(tx, ctx, input) })),

  update: (ctx, id, input) => withTenant(ctx, async (tx) => ({ data: await updateProductTx(tx, ctx, id, input) })),

  remove: (ctx, id) => withTenant(ctx, async (tx) => {
    await repo.updateProduct(tx, ctx, id, { deletedAt: new Date(), isActive: false });
    await logChange(tx, ctx, 'product', id, 'delete', { id });
    await writeAudit(tx, ctx, 'catalog.product.deleted', { entity: 'product', entityId: id });
    return { data: { id } };
  }),

  setAvailability: (ctx, id, isAvailable) => withTenant(ctx, async (tx) => {
    const p = await repo.updateProduct(tx, ctx, id, { isAvailable });
    await emitEvent(tx, ctx, 'catalog.availability', { productId: id, isAvailable });
    await logChange(tx, ctx, 'product', id, 'update', { isAvailable });
    return { data: { id: p.id, isAvailable: p.isAvailable } };
  }),

  /** Scan / code lookup: barcode (UPC⇄EAN), extra pack barcodes, variant codes, SKU, short code, PLU, scale labels. */
  lookup: (ctx, code) => withTenant(ctx, async (tx) => {
    const candidates = barcodeCandidates(code);
    const taxesFor = async (p) => (await resolveTaxRates(tx, ctx, [p])).get(p.id);
    let p = await repo.findByCode(tx, ctx, candidates);
    if (p) return { data: { product: shapePosProduct({ ...p, stock: 0 }, new Map([[p.id, await taxesFor(p)]])), variantId: null, quantity: 1 } };
    const extra = await repo.findExtraBarcode(tx, ctx, candidates);
    if (extra) {
      p = await repo.product(tx, ctx, extra.productId);
      if (p) return { data: { product: shapePosProduct({ ...p, stock: 0 }, new Map([[p.id, await taxesFor(p)]])), variantId: extra.variantId, quantity: Number(extra.packQty) } };
    }
    const v = await repo.findVariantByCode(tx, ctx, candidates);
    if (v) {
      p = await repo.product(tx, ctx, v.productId);
      if (p) return { data: { product: shapePosProduct({ ...p, stock: 0 }, new Map([[p.id, await taxesFor(p)]])), variantId: v.id, quantity: 1 } };
    }
    const label = parseScaleLabel(code);
    if (label) {
      p = await repo.findByCode(tx, ctx, [label.plu, String(Number(label.plu))]);
      if (p && p.priceCents > 0) {
        const qty = Math.round((label.priceCents / p.priceCents) * 1000) / 1000;
        return { data: { product: shapePosProduct({ ...p, stock: 0 }, new Map([[p.id, await taxesFor(p)]])), variantId: null, quantity: qty, embeddedPriceCents: label.priceCents } };
      }
    }
    throw new NotFoundError(`Product for code ${code}`);
  }),

  createVariant: (ctx, productId, input) => withTenant(ctx, async (tx) => {
    if (!(await repo.product(tx, ctx, productId))) throw new NotFoundError('Product');
    return { data: await repo.createVariant(tx, ctx, productId, input) };
  }),
  updateVariant: (ctx, id, input) => withTenant(ctx, async (tx) => {
    const v = await repo.variant(tx, ctx, id);
    if (!v) throw new NotFoundError('Variant');
    if (input.priceCents !== undefined && input.priceCents !== v.priceCents) await repo.addPriceHistory(tx, ctx, { productId: v.productId, variantId: id, oldPriceCents: v.priceCents, newPriceCents: input.priceCents, changedById: ctx.userId });
    return { data: await repo.updateVariant(tx, ctx, id, input) };
  }),
  priceHistory: (ctx, id) => withTenant(ctx, async (tx) => ({ data: await repo.priceHistory(tx, ctx, id) })),

  modifierGroups: (ctx) => withTenant(ctx, async (tx) => ({ data: await repo.modifierGroups(tx, ctx) })),
  saveModifierGroup: (ctx, id, input) => withTenant(ctx, async (tx) => ({ data: await saveModifierGroupTx(tx, ctx, id, input) })),
};
