import { withTenant } from '../../shared/db/transaction.js';
import { ValidationError } from '../../shared/errors/index.js';
import { parseCsv, toCsv } from '../../shared/utils/csv.js';
import { writeAudit } from '../audit/audit.service.js';
import { applyStockMovement } from '../inventory/inventory.service.js';

const toCents = (v) => {
  if (v === '' || v === undefined) return undefined;
  const s = String(v).replace(/[$€£₹\s]/g, '').replace(/,(?=\d{3}(\D|$))/g, '');
  return /^-?\d+(\.\d+)?$/.test(s) ? Math.round(Number(s) * 100) : NaN;
};
const bool = (v) => ['1', 'true', 'yes', 'y'].includes(String(v).toLowerCase());
export const PRODUCT_COLUMNS = ['name', 'sku', 'barcode', 'category', 'price', 'cost', 'unit', 'soldByWeight', 'stock', 'lowStockThreshold', 'kind'];
const KINDS = ['GOODS', 'MENU_ITEM', 'SERVICE', 'INGREDIENT', 'BUNDLE'];

/** Products CSV import: validates every row first; dryRun reports problems without writing. Upserts by SKU/barcode. */
export const importExportService = {
  importProducts: (ctx, csv, { dryRun }) => withTenant(ctx, async (tx) => {
    const rows = parseCsv(csv);
    if (!rows.length) throw new ValidationError({ file: ['The CSV has no rows.'] });
    if (rows.length > 5000) throw new ValidationError({ file: ['At most 5000 rows per import.'] });
    const errors = []; const valid = [];
    rows.forEach((r, i) => {
      const row = i + 2; const price = toCents(r.price); const cost = toCents(r.cost) ?? 0;
      if (!r.name) errors.push({ row, field: 'name', message: 'Name is required' });
      else if (price === undefined || Number.isNaN(price) || price < 0) errors.push({ row, field: 'price', message: 'Price must be a number' });
      else if (Number.isNaN(cost) || cost < 0) errors.push({ row, field: 'cost', message: 'Cost must be a number' });
      else if (r.kind && !KINDS.includes(r.kind.toUpperCase())) errors.push({ row, field: 'kind', message: `Kind must be one of ${KINDS.join(', ')}` });
      else valid.push({ row, r, price, cost });
    });
    if (dryRun || errors.length) return { data: { dryRun: !!dryRun, total: rows.length, valid: valid.length, errors, imported: 0 } };
    const cats = new Map((await tx.category.findMany({ where: { businessId: ctx.businessId, deletedAt: null } })).map((c) => [c.name.toLowerCase(), c.id]));
    let created = 0; let updated = 0;
    for (const { r, price, cost } of valid) {
      let categoryId = null;
      if (r.category) {
        categoryId = cats.get(r.category.toLowerCase());
        if (!categoryId) { categoryId = (await tx.category.create({ data: { accountId: ctx.accountId, businessId: ctx.businessId, name: r.category } })).id; cats.set(r.category.toLowerCase(), categoryId); }
      }
      const data = { name: r.name, sku: r.sku || null, barcode: r.barcode || null, categoryId, priceCents: price, costCents: cost, unit: r.unit || 'each', soldByWeight: bool(r.soldByWeight), lowStockThreshold: Number(r.lowStockThreshold || 0), kind: (r.kind || 'GOODS').toUpperCase() };
      const existing = (r.sku || r.barcode) ? await tx.product.findFirst({ where: { businessId: ctx.businessId, deletedAt: null, OR: [...(r.sku ? [{ sku: r.sku }] : []), ...(r.barcode ? [{ barcode: r.barcode }] : [])] } }) : null;
      const p = existing ? await tx.product.update({ where: { id: existing.id }, data: { ...data, version: { increment: 1 } } }) : await tx.product.create({ data: { ...data, accountId: ctx.accountId, businessId: ctx.businessId } });
      if (existing) updated += 1; else created += 1;
      if (!existing && r.stock && Number(r.stock) > 0) await applyStockMovement(tx, ctx, { productId: p.id, quantity: Number(r.stock), type: 'opening', reason: 'CSV import', unitCostCents: cost });
    }
    await writeAudit(tx, ctx, 'import.products', { entity: 'product', meta: { created, updated } });
    return { data: { dryRun: false, total: rows.length, valid: valid.length, errors: [], imported: created + updated, created, updated } };
  }),
  exportProducts: (ctx) => withTenant(ctx, async (tx) => {
    const rows = await tx.product.findMany({ where: { businessId: ctx.businessId, deletedAt: null }, include: { category: true }, orderBy: { name: 'asc' } });
    const levels = await tx.stockLevel.groupBy({ by: ['productId'], where: { businessId: ctx.businessId }, _sum: { quantity: true } });
    const stock = new Map(levels.map((l) => [l.productId, Number(l._sum.quantity || 0)]));
    return toCsv(rows.map((p) => ({ name: p.name, sku: p.sku, barcode: p.barcode, category: p.category?.name, price: (p.priceCents / 100).toFixed(2), cost: (p.costCents / 100).toFixed(2), unit: p.unit, soldByWeight: p.soldByWeight, stock: stock.get(p.id) ?? 0, lowStockThreshold: p.lowStockThreshold, kind: p.kind })), PRODUCT_COLUMNS);
  }),
  exportCustomers: (ctx) => withTenant(ctx, async (tx) => {
    const rows = await tx.customer.findMany({ where: { businessId: ctx.businessId, deletedAt: null }, orderBy: { name: 'asc' } });
    return toCsv(rows.map((c) => ({ name: c.name, phone: c.phone, email: c.email, company: c.company, loyaltyPoints: c.loyaltyPoints, houseBalance: (c.houseBalanceCents / 100).toFixed(2), totalSpent: (c.totalSpentCents / 100).toFixed(2), visits: c.visits, tags: c.tags.join('|'), marketingConsent: c.marketingConsent })));
  }),
};
