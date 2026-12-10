import { withTenant } from '../../../shared/db/transaction.js';
import { BusinessRuleError, ForbiddenError, NotFoundError } from '../../../shared/errors/index.js';
import { BUSINESS_TYPES } from '../../../shared/config/businessTypes.js';
import { dayRange, todayIn } from '../../../shared/utils/dates.js';
import { writeAudit } from '../../../core/audit/audit.service.js';
import { applyStockMovement } from '../../../core/inventory/inventory.service.js';
import { createProductTx, updateProductTx } from '../../../core/catalog/catalog.service.js';
import { productBody } from '../../../core/catalog/catalog.validation.js';
import { logWasteTx } from '../waste/waste.service.js';
import { WASTE_KINDS, costOf, daysLeft, freshness, produceOf, useByFrom, wastePercent } from './juice.rules.js';
import { juiceRepository as repo } from './juice.repository.js';

const r3 = (n) => Math.round(Number(n || 0) * 1000) / 1000;
/** Movement types that are use: sales through recipes (and their reversals, returns) and production runs. */
const USE_TYPES = ['sale', 'sale_reversal', 'return', 'production_use'];
const WASTE_TYPES = ['waste', 'WASTE', 'WASTAGE'];
const tzOf = (ctx) => ctx.timezone || 'UTC';

/** Juice-service features of this business's platform (config), or null. */
export function juiceConfig(ctx) {
  return BUSINESS_TYPES[ctx.businessType]?.juiceService || null;
}

/** Route guard: combo / meal deals exist only for platforms whose config has comboDeals (Juice center, Fast food). */
export function requireCombos() {
  return (req, _res, next) => {
    const t = BUSINESS_TYPES[req.ctx.businessType];
    if (!t?.comboDeals && !t?.juiceService?.combos) return next(new ForbiddenError('Combo deals are not part of this business type.', 'FEATURE_OFF'));
    return next();
  };
}

/** Route guard: juice screens exist only for platforms whose config switches juice service on. */
export function requireJuice(feature) {
  return (req, _res, next) => {
    const cfg = juiceConfig(req.ctx);
    if (!cfg || (feature && !cfg[feature])) return next(new ForbiddenError('Juice service is not part of this business type.', 'FEATURE_OFF'));
    return next();
  };
}

async function produceProduct(tx, ctx, id) {
  const p = await repo.product(tx, ctx, id);
  if (!p) throw new NotFoundError('Produce item');
  const cfg = produceOf(p);
  if (!cfg) throw new BusinessRuleError(`${p.name} is not set up as fresh produce (shelf life in days).`, 'NOT_PRODUCE', { productId: id });
  return { product: p, ...cfg };
}

const batchView = (b, today, names) => {
  const days = b.expiresAt ? daysLeft(b.expiresAt, today) : null;
  return {
    id: b.id, productId: b.productId, productName: names?.get(b.productId)?.name, lotNumber: b.lotNumber, receivedAt: b.createdAt,
    useBy: b.expiresAt ? b.expiresAt.toISOString().slice(0, 10) : null, daysLeft: days, status: freshness(days),
    receivedQty: Number(b.receivedQty), remainingQty: Number(b.remainingQty), unitCostCents: Number(b.costCents), valueCents: costOf(b.remainingQty, b.costCents), origin: b.origin,
  };
};

export const juiceService = {
  /**
   * Fruit stock on one screen: each produce item with stock (kg or each), value, par, the batches left with their
   * use-by dates (first-expiring first), used and wasted today, and the juices it goes into; plus the "use first"
   * list (past use-by, use today, use soon), value at risk, and cold-pressed bottles with their own use-by dates.
   */
  overview: (ctx) => withTenant(ctx, async (tx) => {
    const tz = tzOf(ctx); const today = todayIn(tz);
    const products = await repo.produceProducts(tx, ctx);
    const ids = products.map((p) => p.id);
    const levels = new Map((await repo.levels(tx, ctx, ids)).map((l) => [l.productId, l]));
    const batches = await repo.openBatches(tx, ctx, ids);
    const { start, end } = dayRange(today, today, tz);
    const moves = await repo.movementsBetween(tx, ctx, ids, start, end);
    const lines = await repo.recipeLinesFor(tx, ctx, ids);
    const drinks = new Map((await repo.names(tx, ctx, [...new Set(lines.map((l) => l.recipe.productId))])).map((p) => [p.id, p]));
    const sizes = new Map((await repo.variants(tx, ctx, [...new Set(lines.map((l) => l.recipe.variantId).filter(Boolean))])).map((v) => [v.id, v]));
    const names = new Map(products.map((p) => [p.id, p]));
    const rows = products.map((p) => {
      const lvl = levels.get(p.id);
      const qty = r3(lvl?.quantity);
      const perUnit = Number(lvl?.avgCostCents || 0) || Number(p.costCents || 0);
      const mine = moves.filter((m) => m.productId === p.id);
      const usedToday = r3(-mine.filter((m) => USE_TYPES.includes(m.type)).reduce((s, m) => s + Number(m.quantity), 0));
      const wastedToday = r3(-mine.filter((m) => WASTE_TYPES.includes(m.type)).reduce((s, m) => s + Number(m.quantity), 0));
      const lots = batches.filter((b) => b.productId === p.id).map((b) => batchView(b, today, names));
      const par = Number(p.lowStockThreshold || 0);
      const usedIn = lines.filter((l) => l.ingredientProductId === p.id).map((l) => {
        const d = drinks.get(l.recipe.productId); const v = l.recipe.variantId ? sizes.get(l.recipe.variantId) : null;
        return d ? { productId: d.id, name: v ? `${d.name} (${v.name})` : d.name, quantity: r3(Number(l.quantity) / Number(l.recipe.yieldQty || 1)) } : null;
      }).filter(Boolean).sort((a, b) => a.name.localeCompare(b.name));
      return {
        id: p.id, name: p.name, unit: p.unit, shelfLifeDays: produceOf(p).shelfLifeDays, isActive: p.isActive,
        onHand: qty, costPerUnitCents: perUnit, valueCents: costOf(Math.max(qty, 0), perUnit), parQty: par, reorderQty: Number(p.reorderQty || 0),
        status: qty <= 0 ? 'OUT' : par > 0 && qty <= par ? 'LOW' : 'OK',
        usedToday, wastedToday, nextUseBy: lots.find((b) => b.useBy)?.useBy || null, batches: lots, usedIn,
      };
    });
    const allLots = rows.flatMap((r) => r.batches);
    const useFirst = allLots.filter((b) => ['EXPIRED', 'TODAY', 'SOON'].includes(b.status));
    const bottleLots = await repo.productionBatches(tx, ctx);
    const bottleNames = new Map((await repo.names(tx, ctx, [...new Set(bottleLots.map((b) => b.productId))])).map((p) => [p.id, p]));
    return {
      data: {
        today, produce: rows, useFirst,
        bottles: bottleLots.map((b) => batchView(b, today, bottleNames)),
        summary: {
          items: rows.length, valueCents: rows.reduce((s, r) => s + r.valueCents, 0), low: rows.filter((r) => r.status !== 'OK').length,
          expired: useFirst.filter((b) => b.status === 'EXPIRED').length, expiredValueCents: useFirst.filter((b) => b.status === 'EXPIRED').reduce((s, b) => s + b.valueCents, 0),
          atRiskValueCents: useFirst.reduce((s, b) => s + b.valueCents, 0),
        },
      },
    };
  }),

  /** New produce item: an ingredient stocked in kg (or each) with a shelf life; optional opening stock as a first batch. */
  createProduce: (ctx, { name, unit, costPerUnitCents, shelfLifeDays, parQty, reorderQty, categoryId, openingQty }) => withTenant(ctx, async (tx) => {
    const input = productBody.parse({ kind: 'INGREDIENT', name, unit, costCents: costPerUnitCents, priceCents: 0, trackStock: true, soldByWeight: unit === 'kg', categoryId: categoryId ?? null, lowStockThreshold: parQty ?? 0, reorderQty: reorderQty ?? 0, attributes: { produce: { shelfLifeDays } } });
    const p = await createProductTx(tx, ctx, input);
    if (openingQty) await receiveLine(tx, ctx, { productId: p.id, quantity: openingQty, unitCostCents: costPerUnitCents }, { note: 'Opening stock' });
    return { data: { id: p.id, name: p.name, unit: p.unit, shelfLifeDays } };
  }),

  /** Shelf life, par and reorder of a produce item; also turns an existing ingredient into produce. */
  setProduce: (ctx, id, { shelfLifeDays, parQty, reorderQty }) => withTenant(ctx, async (tx) => {
    const p = await repo.product(tx, ctx, id);
    if (!p) throw new NotFoundError('Produce item');
    if (!['INGREDIENT', 'GOODS'].includes(p.kind)) throw new BusinessRuleError('Only ingredients and stocked goods can be produce.', 'NOT_PRODUCE');
    const attrs = { ...(p.attributes || {}), produce: { ...(p.attributes?.produce || {}), shelfLifeDays } };
    await updateProductTx(tx, ctx, id, { attributes: attrs, trackStock: true, ...(parQty !== undefined ? { lowStockThreshold: parQty } : {}), ...(reorderQty !== undefined ? { reorderQty } : {}) });
    return { data: { id, shelfLifeDays } };
  }),

  /** Produce delivery: each line becomes a stock batch with its use-by date (typed, or today + shelf life). */
  receive: (ctx, { lines, supplierName, note }) => withTenant(ctx, async (tx) => {
    const out = [];
    for (const l of lines) out.push(await receiveLine(tx, ctx, l, { supplierName, note }));
    const total = out.reduce((s, b) => s + b.valueCents, 0);
    await writeAudit(tx, ctx, 'juice.produce.received', { entity: 'batch', entityId: out[0]?.id, after: { lines: out.length, valueCents: total, supplierName: supplierName || null } });
    return { data: { batches: out, totalCents: total } };
  }),

  /** Waste with a reason code (spoiled, past use-by, dropped, made too much …), optionally against one batch. */
  logWaste: (ctx, input) => withTenant(ctx, async (tx) => {
    const row = await logWasteTx(tx, ctx, input);
    return { data: { ...row, label: WASTE_KINDS[row.kind] || row.reason } };
  }),

  /**
   * End-of-day write-off: every batch past its use-by date with stock left (fruit and cold-pressed bottles) is
   * logged as waste "Past use-by" against that batch, at average cost. Returns what was written off.
   */
  writeOffExpired: (ctx, { productIds } = {}) => withTenant(ctx, async (tx) => {
    const today = todayIn(tzOf(ctx));
    const lots = await repo.expiredBatches(tx, ctx, today, productIds?.length ? productIds : undefined);
    const names = new Map((await repo.names(tx, ctx, [...new Set(lots.map((b) => b.productId))])).map((p) => [p.id, p]));
    const done = [];
    for (const b of lots) {
      const qty = r3(b.remainingQty);
      if (qty <= 0) continue;
      const row = await logWasteTx(tx, ctx, { productId: b.productId, quantity: qty, kind: 'EXPIRED', reason: `Past use-by ${b.expiresAt.toISOString().slice(0, 10)} (${b.lotNumber})`, batchId: b.id });
      done.push({ batchId: b.id, productId: b.productId, productName: names.get(b.productId)?.name, unit: names.get(b.productId)?.unit, quantity: qty, costCents: Number(row.costCents), useBy: b.expiresAt.toISOString().slice(0, 10) });
    }
    if (done.length) await writeAudit(tx, ctx, 'juice.produce.expired_written_off', { entity: 'batch', entityId: done[0].batchId, after: { batches: done.length, costCents: done.reduce((s, d) => s + d.costCents, 0) } });
    return { data: { writtenOff: done, totalCostCents: done.reduce((s, d) => s + d.costCents, 0) } };
  }),

  /**
   * Juice report for a period: fruit used through recipes vs wasted per produce item (waste %), waste by reason,
   * sales by size, top juices, and combos (sold, revenue, what customers picked, saving given).
   */
  report: (ctx, { from, to }) => withTenant(ctx, async (tx) => {
    const { start, end } = dayRange(from, to, tzOf(ctx));
    const products = await repo.produceProducts(tx, ctx);
    const ids = products.map((p) => p.id);
    const moves = await repo.movementsBetween(tx, ctx, ids, start, end);
    const fruit = products.map((p) => {
      const mine = moves.filter((m) => m.productId === p.id);
      const sum = (types) => r3(mine.filter((m) => types.includes(m.type)).reduce((s, m) => s + Number(m.quantity), 0));
      const cost = (types) => Math.round(mine.filter((m) => types.includes(m.type)).reduce((s, m) => s - Number(m.quantity) * Number(m.unitCostCents || 0), 0));
      const used = -sum(USE_TYPES); const wasted = -sum(WASTE_TYPES);
      return { productId: p.id, name: p.name, unit: p.unit, receivedQty: sum(['receipt', 'PURCHASE', 'OPENING']), usedQty: used, usedCostCents: cost(USE_TYPES), wastedQty: wasted, wastedCostCents: cost(WASTE_TYPES), wastePercent: wastePercent(wasted, used) };
    }).filter((r) => r.receivedQty || r.usedQty || r.wastedQty).sort((a, b) => b.wastedCostCents - a.wastedCostCents);

    const waste = await repo.wasteLogs(tx, ctx, start, end);
    const byKind = {};
    for (const w of waste) {
      const k = w.kind || 'OTHER';
      byKind[k] ||= { kind: k, label: WASTE_KINDS[k] || k, entries: 0, costCents: 0 };
      byKind[k].entries += 1; byKind[k].costCents += Number(w.costCents);
    }

    const lines = await repo.paidLines(tx, ctx, start, end);
    const variantIds = [...new Set(lines.map((l) => l.variantId).filter(Boolean))];
    const variants = new Map((await repo.variants(tx, ctx, variantIds)).map((v) => [v.id, v]));
    const sizes = {};
    const items = {};
    for (const l of lines) {
      const q = Number(l.quantity);
      if (l.variantId) {
        const size = variants.get(l.variantId)?.name || 'Other';
        sizes[size] ||= { size, quantity: 0, netCents: 0 };
        sizes[size].quantity += q; sizes[size].netCents += Number(l.netCents);
      }
      if (l.productId) {
        items[l.name] ||= { name: l.name, quantity: 0, netCents: 0 };
        items[l.name].quantity += q; items[l.name].netCents += Number(l.netCents);
      }
    }

    const comboProducts = (await repo.bundleProducts(tx, ctx)).filter((p) => p.attributes?.combo);
    const comboIds = new Set(comboProducts.map((p) => p.id));
    const comboLines = lines.filter((l) => comboIds.has(l.productId));
    const picked = [...new Set(comboLines.flatMap((l) => (l.modifiers || []).map((m) => m.ingredientProductId).filter(Boolean)))];
    const pickedVariants = [...new Set(comboLines.flatMap((l) => (l.modifiers || []).map((m) => m.ingredientVariantId).filter(Boolean)))];
    const priceOf = new Map((await repo.names(tx, ctx, picked)).map((p) => [p.id, Number(p.priceCents)]));
    const vPrice = new Map((await repo.variants(tx, ctx, pickedVariants)).map((v) => [v.id, Number(v.priceCents)]));
    const combos = comboProducts.map((p) => {
      const mine = comboLines.filter((l) => l.productId === p.id);
      const choices = {};
      let saving = 0;
      for (const l of mine) {
        const q = Number(l.quantity);
        let regular = 0;
        for (const m of l.modifiers || []) {
          if (!m.ingredientProductId) continue;
          choices[m.name] = (choices[m.name] || 0) + q;
          regular += (m.ingredientVariantId ? vPrice.get(m.ingredientVariantId) : priceOf.get(m.ingredientProductId)) || 0;
        }
        const paid = Number(l.unitPriceCents) + (l.modifiers || []).reduce((s, m) => s + Number(m.priceCents || 0), 0);
        saving += Math.max(0, regular - paid) * q;
      }
      return {
        productId: p.id, name: p.name, sold: mine.reduce((s, l) => s + Number(l.quantity), 0), netCents: mine.reduce((s, l) => s + Number(l.netCents), 0), savingCents: Math.round(saving),
        choices: Object.entries(choices).map(([name, quantity]) => ({ name, quantity })).sort((a, b) => b.quantity - a.quantity),
      };
    }).sort((a, b) => b.sold - a.sold);

    return {
      data: {
        from: from || todayIn(tzOf(ctx)), to: to || from || todayIn(tzOf(ctx)),
        fruit, wasteByKind: Object.values(byKind).sort((a, b) => b.costCents - a.costCents),
        totals: { usedCostCents: fruit.reduce((s, r) => s + r.usedCostCents, 0), wastedCostCents: fruit.reduce((s, r) => s + r.wastedCostCents, 0), wasteLogCostCents: waste.reduce((s, w) => s + Number(w.costCents), 0) },
        sizes: Object.values(sizes).sort((a, b) => b.quantity - a.quantity),
        topItems: Object.values(items).sort((a, b) => b.quantity - a.quantity).slice(0, 10),
        combos,
      },
    };
  }),
};

/** One delivery line: a batch with use-by date (typed, or today + shelf life), then stock in at its cost. */
async function receiveLine(tx, ctx, { productId, quantity, unitCostCents, useBy }, { supplierName, note } = {}) {
  const { product, shelfLifeDays } = await produceProduct(tx, ctx, productId);
  const today = todayIn(tzOf(ctx));
  const expires = useBy || useByFrom(today, shelfLifeDays);
  if (expires < today) throw new BusinessRuleError(`${product.name}: the use-by date is already past.`, 'USE_BY_PAST', { productId });
  const cost = unitCostCents ?? Number(product.costCents || 0);
  const batch = await tx.batch.create({ data: { accountId: ctx.accountId, businessId: ctx.businessId, productId, lotNumber: `${today}-${product.name.slice(0, 12).replace(/\s+/g, '')}`, expiresAt: new Date(`${expires}T00:00:00Z`), receivedQty: quantity, remainingQty: quantity, costCents: cost, origin: 'juice_receive' } });
  await applyStockMovement(tx, ctx, { productId, quantity, type: 'receipt', reason: [`Produce in${supplierName ? ` from ${supplierName}` : ''}`, note].filter(Boolean).join(' · '), refType: 'produce', refId: batch.id, unitCostCents: cost, batchId: batch.id });
  return batchView(batch, today, new Map([[productId, product]]));
}
