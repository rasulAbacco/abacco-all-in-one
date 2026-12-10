import { cursorArgs, paginate } from '../../shared/utils/pagination.js';

const productInclude = {
  category: { select: { id: true, name: true, parentId: true, taxGroupId: true } },
  variants: { where: { isActive: true }, orderBy: { sortOrder: 'asc' } },
  barcodes: true,
  modifierGroups: { orderBy: { sortOrder: 'asc' }, include: { group: { include: { modifiers: { where: { isActive: true }, orderBy: { sortOrder: 'asc' } } } } } },
  bundleItems: true,
};

export const catalogRepository = {
  productInclude,
  categories: (tx, ctx) => tx.category.findMany({ where: { businessId: ctx.businessId, deletedAt: null }, orderBy: [{ sortOrder: 'asc' }, { name: 'asc' }], include: { _count: { select: { products: { where: { deletedAt: null } }, children: { where: { deletedAt: null } } } } } }),
  category: (tx, ctx, id) => tx.category.findFirst({ where: { id, businessId: ctx.businessId, deletedAt: null }, include: { _count: { select: { products: { where: { deletedAt: null } }, children: { where: { deletedAt: null } } } } } }),
  createCategory: (tx, ctx, data) => tx.category.create({ data: { ...data, accountId: ctx.accountId, businessId: ctx.businessId } }),
  updateCategory: (tx, ctx, id, data) => tx.category.update({ where: { id, businessId: ctx.businessId }, data }),
  units: (tx, ctx) => tx.unit.findMany({ where: { businessId: ctx.businessId }, orderBy: { code: 'asc' } }),
  createUnit: (tx, ctx, data) => tx.unit.create({ data: { ...data, accountId: ctx.accountId, businessId: ctx.businessId } }),

  async listProducts(tx, ctx, { limit, cursor, q, categoryId, kind, available, active }) {
    const where = {
      businessId: ctx.businessId, deletedAt: null,
      ...(active === 'all' ? {} : { isActive: active === 'true' }),
      ...(categoryId ? { OR: [{ categoryId }, { category: { parentId: categoryId } }] } : {}),
      ...(kind ? { kind } : {}), ...(available !== undefined ? { isAvailable: available } : {}),
      ...(q ? { AND: [{ OR: [{ name: { contains: q, mode: 'insensitive' } }, { sku: { equals: q, mode: 'insensitive' } }, { barcode: q }, { shortCode: { equals: q, mode: 'insensitive' } }, { plu: q }] }] } : {}),
    };
    const rows = await tx.product.findMany({ where, orderBy: [{ sortOrder: 'asc' }, { name: 'asc' }, { id: 'asc' }], include: { category: { select: { id: true, name: true } }, variants: { where: { isActive: true } }, _count: { select: { modifierGroups: true } } }, ...cursorArgs({ limit, cursor }) });
    return paginate(rows, limit);
  },
  posProducts: (tx, ctx) => tx.product.findMany({ where: { businessId: ctx.businessId, deletedAt: null, isActive: true, kind: { not: 'INGREDIENT' } }, orderBy: [{ sortOrder: 'asc' }, { name: 'asc' }], include: productInclude }),
  product: (tx, ctx, id) => tx.product.findFirst({ where: { id, businessId: ctx.businessId, deletedAt: null }, include: productInclude }),
  productsByIds: (tx, ctx, ids) => tx.product.findMany({ where: { id: { in: ids }, businessId: ctx.businessId, deletedAt: null }, include: { category: { select: { taxGroupId: true, id: true } }, variants: true, modifierGroups: { include: { group: { include: { modifiers: true } } } }, bundleItems: true } }),
  createProduct: (tx, ctx, data) => tx.product.create({ data: { ...data, accountId: ctx.accountId, businessId: ctx.businessId } }),
  updateProduct: (tx, ctx, id, data) => tx.product.update({ where: { id, businessId: ctx.businessId }, data }),
  findByCode: (tx, ctx, codes) => tx.product.findFirst({ where: { businessId: ctx.businessId, deletedAt: null, isActive: true, OR: [{ barcode: { in: codes } }, { sku: { in: codes, mode: 'insensitive' } }, { shortCode: { in: codes, mode: 'insensitive' } }, { plu: { in: codes } }] }, include: productInclude }),
  findVariantByCode: (tx, ctx, codes) => tx.productVariant.findFirst({ where: { businessId: ctx.businessId, isActive: true, OR: [{ barcode: { in: codes } }, { sku: { in: codes, mode: 'insensitive' } }] } }),
  findExtraBarcode: (tx, ctx, codes) => tx.productBarcode.findFirst({ where: { businessId: ctx.businessId, code: { in: codes } } }),
  createVariant: (tx, ctx, productId, data) => tx.productVariant.create({ data: { ...data, productId, accountId: ctx.accountId, businessId: ctx.businessId } }),
  variant: (tx, ctx, id) => tx.productVariant.findFirst({ where: { id, businessId: ctx.businessId } }),
  updateVariant: (tx, ctx, id, data) => tx.productVariant.update({ where: { id, businessId: ctx.businessId }, data }),
  modifierGroups: (tx, ctx) => tx.modifierGroup.findMany({ where: { businessId: ctx.businessId }, orderBy: { name: 'asc' }, include: { modifiers: { orderBy: { sortOrder: 'asc' } } } }),
  modifierGroup: (tx, ctx, id) => tx.modifierGroup.findFirst({ where: { id, businessId: ctx.businessId }, include: { modifiers: { orderBy: { sortOrder: 'asc' } } } }),
  createModifierGroup: (tx, ctx, data) => tx.modifierGroup.create({ data: { ...data, accountId: ctx.accountId, businessId: ctx.businessId } }),
  updateModifierGroup: (tx, ctx, id, data) => tx.modifierGroup.update({ where: { id, businessId: ctx.businessId }, data }),
  upsertModifier: (tx, ctx, groupId, m, sortOrder) => (m.id
    ? tx.modifier.update({ where: { id: m.id, businessId: ctx.businessId }, data: { name: m.name, priceCents: m.priceCents, ingredientProductId: m.ingredientProductId, ingredientQty: m.ingredientQty, ingredientVariantId: m.ingredientVariantId ?? null, isActive: m.isActive, sortOrder } })
    : tx.modifier.create({ data: { groupId, name: m.name, priceCents: m.priceCents, ingredientProductId: m.ingredientProductId, ingredientQty: m.ingredientQty, ingredientVariantId: m.ingredientVariantId ?? null, isActive: m.isActive, sortOrder, accountId: ctx.accountId, businessId: ctx.businessId } })),
  setProductModifierGroups: async (tx, ctx, productId, groupIds) => {
    await tx.productModifierGroup.deleteMany({ where: { productId, businessId: ctx.businessId } });
    let i = 0;
    for (const groupId of groupIds) await tx.productModifierGroup.create({ data: { productId, groupId, sortOrder: i++, accountId: ctx.accountId, businessId: ctx.businessId } });
  },
  setBundleItems: async (tx, ctx, bundleProductId, items) => {
    await tx.bundleItem.deleteMany({ where: { bundleProductId, businessId: ctx.businessId } });
    for (const it of items) await tx.bundleItem.create({ data: { ...it, bundleProductId, accountId: ctx.accountId, businessId: ctx.businessId } });
  },
  priceHistory: (tx, ctx, productId) => tx.priceHistory.findMany({ where: { businessId: ctx.businessId, productId }, orderBy: { createdAt: 'desc' }, take: 100 }),
  addPriceHistory: (tx, ctx, data) => tx.priceHistory.create({ data: { ...data, accountId: ctx.accountId, businessId: ctx.businessId } }),
  stockFor: (tx, ctx, productIds) => tx.stockLevel.findMany({ where: { businessId: ctx.businessId, productId: { in: productIds } } }),
};
