import { switchTenant, withTenant } from '../../shared/db/transaction.js';
import { hasPermission } from '../../shared/config/permissions.js';
import { BusinessRuleError, ForbiddenError, NotFoundError } from '../../shared/errors/index.js';
import { writeAudit } from '../audit/audit.service.js';
import { catalogService } from '../catalog/catalog.service.js';
import { productBody } from '../catalog/catalog.validation.js';
import { applyStockMovement, inventoryService } from '../inventory/inventory.service.js';
import { salesSummary } from '../reports/reports.service.js';
import { dayRange, todayIn } from '../../shared/utils/dates.js';
import { loadTenantContext } from './tenantContext.service.js';
import { businessesRepository as repo } from './businesses.repository.js';
import { mainDb } from '../../shared/db/mainClient.js';

/** The other stores this user can open in the same account and engine, with their tenant context. */
async function branches(ctx) {
  const rows = await repo.accessibleBusinesses(mainDb, ctx.userId);
  const out = [];
  for (const b of rows) {
    if (b.engine !== ctx.engine) continue;
    const loaded = b.id === ctx.businessId ? ctx : await loadTenantContext(ctx.userId, b.id);
    if (!loaded || loaded.accountId !== ctx.accountId || loaded.platformDisabled) continue;
    const c = loaded === ctx ? ctx : { ...loaded, userId: ctx.userId, userName: ctx.userName, requestId: ctx.requestId, ip: ctx.ip, deviceId: null, impersonatedBy: ctx.impersonatedBy };
    out.push({ business: b, ctx: c });
  }
  return out;
}
async function branch(ctx, businessId, permission) {
  if (businessId === ctx.businessId) throw new BusinessRuleError('Choose another store.', 'SAME_BRANCH');
  const target = (await branches(ctx)).find((x) => x.business.id === businessId);
  if (!target) throw new NotFoundError('Store');
  if (permission && ['LIMITED', 'SUSPENDED', 'CANCELLED'].includes(target.ctx.plan?.state)) throw new BusinessRuleError(`${target.business.name}'s plan is not active, so it can't receive changes.`, 'PLAN_INACTIVE');
  if (permission && !hasPermission(target.ctx.permissions || [], permission)) throw new ForbiddenError(`You don't have permission for this in ${target.business.name}.`, 'PERMISSION_DENIED', { permission });
  return target;
}
/** Every product of a store (the list endpoint pages at 200). */
async function allProducts(ctx, active = 'all') {
  const out = []; let cursor;
  do { const page = await catalogService.list(ctx, { limit: 200, cursor, active }); out.push(...page.data); cursor = page.nextCursor; } while (cursor);
  return out;
}
const norm = (n) => String(n || '').trim().toLowerCase().replace(/\s+/g, ' ');
function matcher(products) {
  const by = { bc: new Map(), sku: new Map(), name: new Map() };
  for (const p of products) {
    if (p.barcode && !by.bc.has(p.barcode)) by.bc.set(p.barcode, p);
    if (p.sku && !by.sku.has(p.sku.toLowerCase())) by.sku.set(p.sku.toLowerCase(), p);
    if (!by.name.has(norm(p.name))) by.name.set(norm(p.name), p);
  }
  return by;
}
/**
 * The same item in the other store: barcode or SKU when the names agree too, else the same name. Stores often
 * number SKUs on their own (SKU0001 can be bananas in one store and a hammer in another), so a code that points at
 * a differently named item, with no same-name item there, is a clash: reported, never guessed.
 */
function find(by, p) {
  const codes = [p.barcode && by.bc.get(p.barcode), p.sku && by.sku.get(p.sku.toLowerCase())].filter(Boolean);
  const same = codes.find((h) => norm(h.name) === norm(p.name)) || by.name.get(norm(p.name));
  if (same) return { match: same };
  return codes.length ? { clash: codes[0] } : { match: null };
}
function remember(by, p) { if (p.barcode) by.bc.set(p.barcode, p); if (p.sku) by.sku.set(p.sku.toLowerCase(), p); by.name.set(norm(p.name), p); }

/**
 * Multi-branch (module `multiBranch`): stores of the same account side by side, copy items and prices from this
 * store to another (matched by SKU, then barcode, then name), and move stock between stores in one transaction.
 */
export const branchesService = {
  async overview(ctx, { from, to }) {
    const tz = ctx.timezone || 'UTC';
    const f = from || todayIn(tz); const t = to || f;
    const list = await branches(ctx);
    const rows = [];
    for (const { business, ctx: c } of list) {
      const canSee = hasPermission(c.permissions || [], 'reports.sales.view');
      const row = { id: business.id, name: business.name, type: business.type, current: business.id === ctx.businessId, multiBranch: c.modules.includes('multiBranch'), canSee };
      if (canSee) {
        const r = { ...dayRange(f, t, c.timezone || tz), tz: c.timezone || tz, from: f, to: t };
        const s = await withTenant(c, (tx) => salesSummary(tx, c, r, { limit: 3 }));
        const inv = c.modules.includes('inventory') ? (await inventoryService.levels(c)).summary : null;
        Object.assign(row, { bills: s.totals.orders, netCents: s.totals.netCents, avgBillCents: s.totals.averageTicketCents, grossProfitCents: s.totals.grossProfitCents, topProducts: s.topProducts.slice(0, 3).map((p) => p.name), stockValueCents: inv?.valueCents ?? null, low: inv?.low ?? null, out: inv?.out ?? null });
      }
      rows.push(row);
    }
    const seen = rows.filter((r) => r.canSee);
    return { data: rows, totals: { stores: rows.length, bills: seen.reduce((s, r) => s + r.bills, 0), netCents: seen.reduce((s, r) => s + r.netCents, 0), stockValueCents: seen.reduce((s, r) => s + (r.stockValueCents || 0), 0) }, range: { from: f, to: t } };
  },

  /** Copies items (and optionally prices) to another store; existing matches get the new price, others are created. */
  async copyCatalog(ctx, { targetBusinessId, productIds, updatePrices = true }) {
    const target = await branch(ctx, targetBusinessId, 'catalog.product.manage');
    const [src, dst, srcCats, dstCats] = await Promise.all([
      allProducts(ctx, 'true'), allProducts(target.ctx),
      catalogService.categories(ctx), catalogService.categories(target.ctx),
    ]);
    const chosen = src.filter((p) => (!productIds?.length || productIds.includes(p.id)) && p.kind !== 'INGREDIENT' && !p.attributes?.role);
    const existing = matcher(dst);
    const catByName = new Map(dstCats.data.map((c) => [c.name.toLowerCase(), c.id]));
    const srcCatName = new Map(srcCats.data.map((c) => [c.id, c.name]));
    let created = 0; let updated = 0; let unchanged = 0; const clashes = [];
    for (const p of chosen) {
      let categoryId = null;
      const cname = srcCatName.get(p.categoryId);
      if (cname) {
        categoryId = catByName.get(cname.toLowerCase());
        if (!categoryId) { categoryId = (await catalogService.createCategory(target.ctx, { name: cname, sortOrder: 0, isActive: true })).data.id; catByName.set(cname.toLowerCase(), categoryId); }
      }
      const { match, clash } = find(existing, p);
      if (clash) { clashes.push({ name: p.name, code: p.barcode && clash.barcode === p.barcode ? p.barcode : p.sku, there: clash.name }); continue; }
      if (match) {
        if (updatePrices && (Number(match.priceCents) !== Number(p.priceCents) || Number(match.costCents) !== Number(p.costCents))) { await catalogService.update(target.ctx, match.id, { priceCents: Number(p.priceCents), costCents: Number(p.costCents) }); updated += 1; } else unchanged += 1;
        continue;
      }
      const body = productBody.parse({ kind: p.kind, name: p.name, sku: p.sku || null, barcode: p.barcode || null, plu: p.plu || null, unit: p.unit, priceCents: Number(p.priceCents), costCents: Number(p.costCents || 0), soldByWeight: !!p.soldByWeight, trackStock: !!p.trackStock, lowStockThreshold: Number(p.lowStockThreshold || 0), categoryId, imageUrl: p.imageUrl || null, attributes: p.attributes || {}, ageRestricted: p.ageRestricted ?? undefined, isQuickKey: !!p.isQuickKey });
      const made = (await catalogService.create(target.ctx, body)).data;
      remember(existing, made); created += 1;
    }
    await withTenant(ctx, (tx) => writeAudit(tx, ctx, 'branches.catalog.copied', { entity: 'business', entityId: targetBusinessId, meta: { created, updated, unchanged, clashes: clashes.length } }));
    return { data: { target: target.business.name, created, updated, unchanged, skipped: clashes.length, clashes: clashes.slice(0, 50) } };
  },

  /** Sends stock from this store to another: out here, in there, in one transaction (all or nothing). */
  async transfer(ctx, { targetBusinessId, lines, note }) {
    if (!hasPermission(ctx.permissions || [], 'inventory.stock.adjust')) throw new ForbiddenError("You don't have permission to move stock.", 'PERMISSION_DENIED');
    const target = await branch(ctx, targetBusinessId, 'inventory.stock.adjust');
    const dst = matcher(await allProducts(target.ctx));
    const src = new Map((await allProducts(ctx)).map((p) => [p.id, p]));
    const plan = lines.map((l) => {
      const p = src.get(l.productId);
      if (!p) throw new NotFoundError('Product');
      const { match: there, clash } = find(dst, p);
      if (clash) throw new BusinessRuleError(`${p.name}: code ${p.barcode && clash.barcode === p.barcode ? p.barcode : p.sku} is "${clash.name}" in ${target.business.name}. Fix the item code in one store first.`, 'ITEM_CODE_CLASH', { productId: p.id });
      if (!there) throw new BusinessRuleError(`${p.name} is not in ${target.business.name} yet. Copy items there first.`, 'NOT_IN_BRANCH', { productId: p.id });
      return { from: p, to: there, quantity: l.quantity };
    });
    const ref = `TR-${Date.now().toString(36).toUpperCase()}`;
    return withTenant(ctx, async (tx) => {
      const out = [];
      for (const x of plan) {
        const r = await applyStockMovement(tx, ctx, { productId: x.from.id, quantity: -x.quantity, type: 'TRANSFER_OUT', reason: `To ${target.business.name}${note ? `: ${note}` : ''}`, refType: 'transfer', refId: ref, allowNegative: false });
        out.push({ name: x.from.name, quantity: x.quantity, unitCostCents: r?.avgCostCents ?? Number(x.from.costCents || 0), leftHere: r?.balance });
      }
      await writeAudit(tx, ctx, 'branches.stock.sent', { entity: 'business', entityId: targetBusinessId, meta: { ref, lines: out.length } });
      await switchTenant(tx, target.ctx);
      for (const [i, x] of plan.entries()) {
        await applyStockMovement(tx, target.ctx, { productId: x.to.id, quantity: x.quantity, type: 'TRANSFER_IN', reason: `From ${ctx.businessName || 'branch'}${note ? `: ${note}` : ''}`, refType: 'transfer', refId: ref, unitCostCents: out[i].unitCostCents });
      }
      await writeAudit(tx, target.ctx, 'branches.stock.received', { entity: 'business', entityId: ctx.businessId, meta: { ref, lines: out.length } });
      return { data: { ref, target: target.business.name, lines: out } };
    });
  },
};
