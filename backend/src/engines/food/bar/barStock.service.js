import { withTenant } from '../../../shared/db/transaction.js';
import { BusinessRuleError, NotFoundError } from '../../../shared/errors/index.js';
import { nextNumber } from '../../../shared/utils/numbers.js';
import { dayRange, todayIn } from '../../../shared/utils/dates.js';
import { writeAudit } from '../../../core/audit/audit.service.js';
import { applyStockMovement } from '../../../core/inventory/inventory.service.js';
import { createProductTx } from '../../../core/catalog/catalog.service.js';
import { productBody } from '../../../core/catalog/catalog.validation.js';
import { saveRecipeTx } from '../recipes/recipes.service.js';
import { containerOf, countedMl, describeStock, litresToMl, mlToLitres, pourCostPercent, pourMaths, splitContainers } from './bar.rules.js';
import { barRepository as repo } from './bar.repository.js';

/** Stock movement types that are pours (sales through recipes, their reversals and returns). */
const POUR_TYPES = ['sale', 'sale_reversal', 'return'];
const perLitreToContainer = (centsPerLitre, sizeMl) => Math.round((Number(centsPerLitre) * sizeMl) / 1000);

async function containerProduct(tx, ctx, productId) {
  const p = await repo.product(tx, ctx, productId);
  if (!p) throw new NotFoundError('Bottle or keg');
  const c = containerOf(p);
  if (!c || p.unit !== 'l') throw new BusinessRuleError(`${p.name} is not set up as a bottle or keg (stocked in litres with a size).`, 'NOT_A_CONTAINER', { productId });
  return { product: p, ...c };
}

/** Millilitres poured from a product since `from` (positive = poured). */
async function pouredSince(tx, ctx, productId, from) {
  const moves = await repo.movementsSince(tx, ctx, [productId], from, POUR_TYPES);
  return -litresToMl(moves.reduce((s, m) => s + Number(m.quantity), 0));
}

/** Close a tapped keg: what was poured against its size; the rest is written off as keg loss. */
async function closeKeg(tx, ctx, keg, { note } = {}) {
  const size = Number(keg.sizeMl);
  const poured = Math.max(0, await pouredSince(tx, ctx, keg.productId, keg.tappedAt));
  const loss = Math.max(0, Math.round(size - poured));
  if (loss > 0) await applyStockMovement(tx, ctx, { productId: keg.productId, quantity: -mlToLitres(loss), type: 'WASTE', reason: 'Keg loss (foam, line cleaning, unrung pours)', refType: 'keg', refId: keg.id });
  const done = await repo.updateKeg(tx, ctx, keg.id, { status: 'EMPTY', emptiedAt: new Date(), emptiedById: ctx.userId, pouredMl: poured, lossMl: loss, note: note ?? keg.note });
  await writeAudit(tx, ctx, 'bar.keg.emptied', { entity: 'keg', entityId: keg.id, after: { productId: keg.productId, sizeMl: size, pouredMl: poured, lossMl: loss } });
  return done;
}

const kegView = (k, names, extra = {}) => {
  const size = Number(k.sizeMl); const poured = k.pouredMl !== null && k.pouredMl !== undefined ? Number(k.pouredMl) : null;
  return {
    id: k.id, productId: k.productId, productName: names.get(k.productId) || null, sizeMl: size, status: k.status, tappedAt: k.tappedAt, emptiedAt: k.emptiedAt,
    pouredMl: poured, lossMl: k.lossMl !== null && k.lossMl !== undefined ? Number(k.lossMl) : null, yieldPercent: poured !== null && size ? Math.round((Math.min(poured, size) / size) * 1000) / 10 : null, note: k.note, ...extra,
  };
};

export const barStockService = {
  /**
   * Bottles and kegs on one screen: stock as full containers + the open one, value, par level, the keg on tap
   * (poured so far, left) and the drinks that pour from each (ml per pour, price, cost per pour, pour cost %).
   */
  overview: (ctx) => withTenant(ctx, async (tx) => {
    const products = await repo.containerProducts(tx, ctx);
    const ids = products.map((p) => p.id);
    const levels = new Map((await repo.levels(tx, ctx, ids)).map((l) => [l.productId, l]));
    const tapped = new Map((await repo.kegs(tx, ctx, { status: 'TAPPED', take: 500 })).map((k) => [k.productId, k]));
    const day = dayRange(todayIn(ctx.timezone || 'UTC'), todayIn(ctx.timezone || 'UTC'), ctx.timezone || 'UTC');
    const today = await repo.movementsSince(tx, ctx, ids, day.start, POUR_TYPES);
    const recipes = await repo.pourRecipes(tx, ctx, ids);
    const drinks = new Map((await repo.productsWithVariants(tx, ctx, [...new Set(recipes.map((r) => r.recipe.productId))])).map((p) => [p.id, p]));
    const rows = [];
    for (const p of products) {
      const { container, sizeMl } = containerOf(p);
      const level = levels.get(p.id);
      const litres = Number(level?.quantity || 0);
      const perLitre = Number(level?.avgCostCents || 0) || Number(p.costCents || 0);
      const keg = tapped.get(p.id);
      let onTap = null;
      if (keg) {
        const poured = Math.max(0, await pouredSince(tx, ctx, p.id, keg.tappedAt));
        onTap = { id: keg.id, tappedAt: keg.tappedAt, sizeMl: Number(keg.sizeMl), pouredMl: poured, leftMl: Math.max(0, Math.round(Number(keg.sizeMl) - poured)) };
      }
      const pours = recipes.filter((r) => r.ingredientProductId === p.id).map((r) => {
        const d = drinks.get(r.recipe.productId);
        const v = r.recipe.variantId ? d?.variants.find((x) => x.id === r.recipe.variantId) : null;
        if (!d || (r.recipe.variantId && !v)) return null;
        const pourMl = litresToMl(Number(r.quantity) / Number(r.recipe.yieldQty || 1));
        const priceCents = Number(v ? v.priceCents : d.priceCents);
        const costCents = Math.round((pourMl / 1000) * perLitre);
        return { productId: d.id, variantId: v?.id || null, name: v ? `${d.name} (${v.name})` : d.name, pourMl, priceCents, costCents, pourCostPercent: pourCostPercent(costCents, priceCents), poursPerContainer: pourMaths(sizeMl, pourMl, 0).pours };
      }).filter(Boolean).sort((a, b) => a.pourMl - b.pourMl);
      const parMl = litresToMl(p.lowStockThreshold);
      rows.push({
        productId: p.id, name: p.name, container, sizeMl, categoryId: p.categoryId, stockMl: litresToMl(litres), ...splitContainers(litres, sizeMl), stockLabel: describeStock(litres, sizeMl, container),
        costPerContainerCents: perLitreToContainer(perLitre, sizeMl), valueCents: Math.round(Math.max(0, litres) * perLitre), parMl, low: parMl > 0 && litresToMl(litres) <= parMl,
        pouredTodayMl: -litresToMl(today.filter((m) => m.productId === p.id).reduce((s, m) => s + Number(m.quantity), 0)), onTap, pours,
      });
    }
    return { data: { containers: rows, totals: { valueCents: rows.reduce((s, r) => s + r.valueCents, 0), low: rows.filter((r) => r.low).length, kegsOnTap: rows.filter((r) => r.onTap).length } } };
  }),

  /**
   * New bottle or keg (an ingredient stocked in litres): size, cost per container, opening stock and par level in
   * containers. Optional pours create the drink sold from it at the same time (see createPours).
   */
  createContainer: (ctx, { name, container, sizeMl, costPerContainerCents, categoryId, openingContainers, parContainers, sku, barcode, pours }) => withTenant(ctx, async (tx) => {
    const perLitre = Math.round((Number(costPerContainerCents || 0) * 1000) / sizeMl);
    const p = await createProductTx(tx, ctx, productBody.parse({
      kind: 'INGREDIENT', name, unit: 'l', priceCents: 0, costCents: perLitre, categoryId: null, sku, barcode, trackStock: true,
      lowStockThreshold: mlToLitres((parContainers || 0) * sizeMl), reorderQty: mlToLitres(sizeMl), attributes: { bar: { container, sizeMl } },
      openingStock: openingContainers ? mlToLitres(openingContainers * sizeMl) : undefined,
    }));
    let drink = null;
    if (pours?.sizes?.length) drink = await createPoursTx(tx, ctx, { containerProductId: p.id, name: pours.name || name, categoryId, pours: pours.sizes, ageRestricted: pours.ageRestricted, stationId: pours.stationId });
    await writeAudit(tx, ctx, 'bar.container.created', { entity: 'product', entityId: p.id, after: { name, container, sizeMl, costPerContainerCents } });
    return { data: { container: { ...p, ...containerOf(p) }, drink } };
  }),

  /** Mark an existing ingredient stocked in litres as a bottle / keg of a given size. */
  setContainer: (ctx, productId, { container, sizeMl }) => withTenant(ctx, async (tx) => {
    const p = await repo.product(tx, ctx, productId);
    if (!p) throw new NotFoundError('Product');
    if (p.unit !== 'l') throw new BusinessRuleError(`${p.name} is stocked in "${p.unit}". Bottles and kegs are stocked in litres (l).`, 'CONTAINER_UNIT');
    const updated = await repo.updateProductAttributes(tx, ctx, productId, { ...(p.attributes || {}), bar: { container, sizeMl } });
    return { data: { productId, ...containerOf(updated) } };
  }),

  /** Drinks poured from a bottle or keg: one item with a size per pour (Single 25 ml, Double 50 ml …), each with its recipe. */
  createPours: (ctx, input) => withTenant(ctx, async (tx) => ({ data: await createPoursTx(tx, ctx, input) })),

  /** Delivery of full bottles / kegs (counted in containers, stocked in litres at the cost per container). */
  receive: (ctx, { lines, note }) => withTenant(ctx, async (tx) => {
    const out = [];
    for (const l of lines) {
      const { product, sizeMl } = await containerProduct(tx, ctx, l.productId);
      const perLitre = l.costPerContainerCents !== undefined ? Math.round((l.costPerContainerCents * 1000) / sizeMl) : undefined;
      const r = await applyStockMovement(tx, ctx, { productId: product.id, quantity: mlToLitres(l.containers * sizeMl), type: 'PURCHASE', reason: note || `Bar delivery: ${l.containers} × ${sizeMl} ml`, unitCostCents: perLitre, refType: 'bar_delivery' });
      out.push({ productId: product.id, name: product.name, addedMl: l.containers * sizeMl, stockMl: litresToMl(r?.balance || 0) });
    }
    await writeAudit(tx, ctx, 'bar.stock.received', { entity: 'bar', entityId: null, after: { lines: out.map((o) => ({ productId: o.productId, addedMl: o.addedMl })) } });
    return { data: out };
  }),

  kegs: (ctx) => withTenant(ctx, async (tx) => {
    const rows = await repo.kegs(tx, ctx, { take: 100 });
    const names = new Map((await repo.productsWithVariants(tx, ctx, [...new Set(rows.map((k) => k.productId))])).map((p) => [p.id, p.name]));
    const out = [];
    for (const k of rows) {
      if (k.status !== 'TAPPED') { out.push(kegView(k, names)); continue; }
      const poured = Math.max(0, await pouredSince(tx, ctx, k.productId, k.tappedAt));
      out.push(kegView(k, names, { pouredMl: poured, leftMl: Math.max(0, Math.round(Number(k.sizeMl) - poured)), yieldPercent: null }));
    }
    return { data: out };
  }),

  /** Tap a new keg. The keg on that line (if any) is closed first: poured vs size, the rest written off as keg loss. */
  tapKeg: (ctx, { productId, note }) => withTenant(ctx, async (tx) => {
    const { product, sizeMl, container } = await containerProduct(tx, ctx, productId);
    if (container !== 'keg') throw new BusinessRuleError(`${product.name} is a ${container}, not a keg.`, 'NOT_A_KEG');
    const current = await repo.tappedKeg(tx, ctx, productId);
    const closed = current ? await closeKeg(tx, ctx, current) : null;
    const keg = await repo.createKeg(tx, ctx, { productId, sizeMl, note });
    await writeAudit(tx, ctx, 'bar.keg.tapped', { entity: 'keg', entityId: keg.id, after: { productId, sizeMl } });
    const names = new Map([[productId, product.name]]);
    return { data: { tapped: kegView(keg, names, { pouredMl: 0, leftMl: sizeMl }), closed: closed ? kegView(closed, names) : null } };
  }),

  /** The keg ran out (no new one tapped yet). */
  emptyKeg: (ctx, id, { note }) => withTenant(ctx, async (tx) => {
    const keg = await repo.keg(tx, ctx, id);
    if (!keg) throw new NotFoundError('Keg');
    if (keg.status !== 'TAPPED') throw new BusinessRuleError('This keg is already marked empty.', 'KEG_EMPTY');
    const product = await repo.product(tx, ctx, keg.productId);
    return { data: kegView(await closeKeg(tx, ctx, keg, { note }), new Map([[keg.productId, product?.name]])) };
  }),

  counts: (ctx) => withTenant(ctx, async (tx) => ({ data: (await repo.counts(tx, ctx)).map((c) => ({ ...c, varianceMl: Number(c.varianceMl), varianceCents: Number(c.varianceCents) })) })),

  /**
   * Post a bar count: full containers + the open one (ml, or tenths of the bottle) per product. Stock is set to the
   * count and the variance (counted − what sales left) is kept, in ml and at cost. Products not on the count are
   * left alone. Variance below zero = missing (over-pours, unrung drinks, spillage).
   */
  postCount: (ctx, { note, lines }) => withTenant(ctx, async (tx) => {
    const ids = lines.map((l) => l.productId);
    if (new Set(ids).size !== ids.length) throw new BusinessRuleError('Each bottle or keg can be counted once per count.', 'COUNT_DUPLICATE');
    const number = await nextNumber(tx, ctx.businessId, 'bar_count', 'BC', 5);
    const levels = new Map((await repo.levels(tx, ctx, ids)).map((l) => [l.productId, l]));
    const out = [];
    for (const l of lines) {
      const { product, sizeMl, container } = await containerProduct(tx, ctx, l.productId);
      const level = levels.get(product.id);
      const expectedMl = litresToMl(level?.quantity || 0);
      const counted = countedMl(l, sizeMl);
      const varianceMl = counted - expectedMl;
      const perLitre = Number(level?.avgCostCents || 0) || Number(product.costCents || 0);
      if (varianceMl) await applyStockMovement(tx, ctx, { productId: product.id, quantity: mlToLitres(varianceMl), type: 'COUNT', reason: `Bar count ${number}`, refType: 'bar_count', refId: number });
      out.push({ productId: product.id, name: product.name, container, sizeMl, full: Number(l.full || 0), partialMl: counted - Number(l.full || 0) * sizeMl, countedMl: counted, expectedMl, varianceMl, varianceCents: Math.round((varianceMl / 1000) * perLitre) });
    }
    const count = await repo.createCount(tx, ctx, { number, note, lines: out, varianceMl: out.reduce((s, l) => s + l.varianceMl, 0), varianceCents: out.reduce((s, l) => s + l.varianceCents, 0) });
    await writeAudit(tx, ctx, 'bar.count.posted', { entity: 'bar_count', entityId: count.id, after: { number, lines: out.length, varianceCents: Number(count.varianceCents) } });
    return { data: { ...count, varianceMl: Number(count.varianceMl), varianceCents: Number(count.varianceCents) } };
  }),

  /** Bar stock report for a period: poured, received, wasted / keg loss and count variance per bottle and keg, plus kegs emptied. */
  report: (ctx, { from, to }) => withTenant(ctx, async (tx) => {
    const day = todayIn(ctx.timezone || 'UTC');
    const { start, end } = dayRange(from || day, to || from || day, ctx.timezone || 'UTC');
    const products = await repo.containerProducts(tx, ctx);
    const moves = await repo.movementsBetween(tx, ctx, products.map((p) => p.id), start, end);
    const levels = new Map((await repo.levels(tx, ctx, products.map((p) => p.id))).map((l) => [l.productId, l]));
    const rows = products.map((p) => {
      const mine = moves.filter((m) => m.productId === p.id);
      const ml = (types) => litresToMl(mine.filter((m) => types.includes(m.type)).reduce((s, m) => s + Number(m.quantity), 0));
      const perLitre = Number(levels.get(p.id)?.avgCostCents || 0) || Number(p.costCents || 0);
      const pouredMl = -ml(POUR_TYPES); const wasteMl = -ml(['WASTE', 'waste']); const varianceMl = ml(['COUNT']); const receivedMl = ml(['PURCHASE', 'OPENING', 'opening', 'receipt']);
      const atCost = (m) => Math.round((m / 1000) * perLitre);
      return { productId: p.id, name: p.name, ...containerOf(p), pouredMl, pouredCostCents: atCost(pouredMl), receivedMl, wasteMl, wasteCostCents: atCost(wasteMl), varianceMl, varianceCents: atCost(varianceMl) };
    }).filter((r) => r.pouredMl || r.receivedMl || r.wasteMl || r.varianceMl);
    const names = new Map(products.map((p) => [p.id, p.name]));
    const kegs = (await repo.kegs(tx, ctx, { status: 'EMPTY', take: 500 })).filter((k) => k.emptiedAt >= start && k.emptiedAt < end).map((k) => kegView(k, names));
    const total = (k) => rows.reduce((s, r) => s + r[k], 0);
    return { data: { from: from || day, to: to || from || day, rows, kegs, totals: { pouredCostCents: total('pouredCostCents'), wasteCostCents: total('wasteCostCents'), varianceCents: total('varianceCents') } } };
  }),
};

/** Creates the drink sold from a container: one product, a size per pour (or a single price), a recipe per size. */
async function createPoursTx(tx, ctx, { containerProductId, name, categoryId, stationId, ageRestricted, pours }) {
  const { product: base, sizeMl } = await containerProduct(tx, ctx, containerProductId);
  const perLitre = Number((await repo.levels(tx, ctx, [base.id]))[0]?.avgCostCents || 0) || Number(base.costCents || 0);
  const cost = (ml) => Math.round((ml / 1000) * perLitre);
  for (const p of pours) if (p.ml > sizeMl) throw new BusinessRuleError(`A ${p.ml} ml pour is bigger than the ${sizeMl} ml container.`, 'POUR_TOO_BIG');
  const single = pours.length === 1;
  const drink = await createProductTx(tx, ctx, productBody.parse({
    kind: 'MENU_ITEM', name, categoryId: categoryId || null, stationId: stationId || null, ageRestricted: ageRestricted ?? null, trackStock: false,
    priceCents: pours[0].priceCents, costCents: cost(pours[0].ml), attributes: { bar: { pourFrom: base.id } },
    variants: single ? undefined : pours.map((p) => ({ name: p.name, priceCents: p.priceCents, costCents: cost(p.ml) })),
  }));
  const line = (ml) => [{ ingredientProductId: base.id, quantity: mlToLitres(ml), unit: 'l', wastePercent: 0 }];
  if (single) await saveRecipeTx(tx, ctx, drink.id, { yieldQty: 1, instructions: `${pours[0].ml} ml from ${base.name}`, lines: line(pours[0].ml) });
  else {
    for (const p of pours) {
      const v = drink.variants.find((x) => x.name === p.name);
      await saveRecipeTx(tx, ctx, drink.id, { variantId: v.id, yieldQty: 1, instructions: `${p.ml} ml from ${base.name}`, lines: line(p.ml) });
    }
  }
  return { ...drink, pours: pours.map((p) => ({ ...p, costCents: cost(p.ml), pourCostPercent: pourCostPercent(cost(p.ml), p.priceCents), variantId: single ? null : drink.variants.find((x) => x.name === p.name)?.id })) };
}
