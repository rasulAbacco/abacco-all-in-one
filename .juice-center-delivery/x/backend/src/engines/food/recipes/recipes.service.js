import { withTenant } from '../../../shared/db/transaction.js';
import { BusinessRuleError, NotFoundError } from '../../../shared/errors/index.js';
import { writeAudit } from '../../../core/audit/audit.service.js';
import { recipesRepository as repo } from './recipes.repository.js';

const r3 = (n) => Math.round(n * 1000) / 1000;
const MAX_DEPTH = 5;

const pick = (recipes, productId, variantId) => {
  const mine = recipes.filter((r) => r.productId === productId);
  return mine.find((r) => r.variantId && r.variantId === variantId) || mine.find((r) => !r.variantId) || null;
};

/**
 * Sold menu item → ingredient quantities from its recipe (variant recipe first). Sub-recipes: an ingredient that
 * has its own recipe and is made to order (trackStock = false, e.g. a sauce made per plate) is exploded further;
 * a prep item kept in stock (made in batches) is deducted itself.
 */
export async function explodeRecipe(tx, ctx, line, depth = 0, seen = new Set()) {
  if (!line.productId || depth > MAX_DEPTH || seen.has(line.productId)) return null;
  const recipe = pick(await repo.forProducts(tx, ctx, [line.productId]), line.productId, line.variantId);
  if (!recipe || !recipe.lines.length) return null;
  const qty = Number(line.quantity) / Number(recipe.yieldQty || 1);
  const ingredients = new Map((await repo.products(tx, ctx, recipe.lines.map((l) => l.ingredientProductId))).map((p) => [p.id, p]));
  const out = [];
  for (const l of recipe.lines) {
    const q = r3(qty * Number(l.quantity) * (1 + Number(l.wastePercent) / 100));
    const ing = ingredients.get(l.ingredientProductId);
    const sub = ing && !ing.trackStock ? await explodeRecipe(tx, ctx, { productId: ing.id, quantity: q }, depth + 1, new Set([...seen, line.productId])) : null;
    if (sub) out.push(...sub); else out.push({ productId: l.ingredientProductId, quantity: q, viaRecipe: true });
  }
  return out;
}

/**
 * Order hook (stockLines) and waste: what selling / wasting `line` takes out of stock. A menu item (fresh juice,
 * latte, pour, plate) comes off as its recipe. Stocked goods made in production runs (a cold-pressed bottle with a
 * recipe, kind GOODS / INGREDIENT and tracked) come off as themselves: their fruit came off when the run was made.
 */
export async function saleComponents(tx, ctx, line) {
  if (!line.productId) return null;
  const [p] = await repo.products(tx, ctx, [line.productId]);
  if (!p || (p.trackStock && ['GOODS', 'INGREDIENT'].includes(p.kind))) return null;
  return explodeRecipe(tx, ctx, line);
}

/**
 * Public helper (KDS "recipe on screen"): build cards for the items being made, e.g. a Large latte → 18 g beans,
 * 300 ml milk + the method. Variant recipe first, then the item's base recipe; items without a recipe are left out.
 * items: [{ key, productId, variantId }] → Map<key, { ingredients: [{ name, quantity, unit }], instructions }>.
 */
export async function recipeCards(tx, ctx, items) {
  const ids = [...new Set(items.map((i) => i.productId).filter(Boolean))];
  if (!ids.length) return new Map();
  const recipes = await repo.forProducts(tx, ctx, ids);
  const ingredientIds = [...new Set(recipes.flatMap((r) => r.lines.map((l) => l.ingredientProductId)))];
  const names = new Map((await repo.products(tx, ctx, ingredientIds)).map((p) => [p.id, p]));
  const out = new Map();
  for (const i of items) {
    const r = i.productId ? pick(recipes, i.productId, i.variantId) : null;
    if (!r || (!r.lines.length && !r.instructions)) continue;
    const per = 1 / Number(r.yieldQty || 1);
    out.set(i.key, {
      sizeSpecific: !!r.variantId,
      ingredients: r.lines.map((l) => ({ name: names.get(l.ingredientProductId)?.name || 'Ingredient', quantity: r3(Number(l.quantity) * per), unit: l.unit || names.get(l.ingredientProductId)?.unit || 'each' })),
      instructions: r.instructions || null,
    });
  }
  return out;
}

/** Recipe cost: ingredient lines at average stock cost (or product cost); sub-recipes at their portion cost. */
async function costOf(tx, ctx, recipe) {
  const ids = recipe.lines.map((l) => l.ingredientProductId);
  const products = new Map((await repo.products(tx, ctx, ids)).map((p) => [p.id, p]));
  const levels = new Map((await repo.levels(tx, ctx, ids)).map((l) => [l.productId, l]));
  const subs = new Set((await repo.forProducts(tx, ctx, ids)).filter((r) => !r.variantId).map((r) => r.productId));
  const lines = recipe.lines.map((l) => {
    const p = products.get(l.ingredientProductId);
    const unitCost = Number(levels.get(l.ingredientProductId)?.avgCostCents || 0) || Number(p?.costCents || 0);
    const q = Number(l.quantity) * (1 + Number(l.wastePercent) / 100);
    return { ...l, ingredientName: p?.name, ingredientUnit: p?.unit, isSubRecipe: subs.has(l.ingredientProductId), unitCostCents: unitCost, costCents: Math.round(q * unitCost) };
  });
  const total = lines.reduce((s, l) => s + l.costCents, 0);
  return { lines, batchCostCents: total, portionCostCents: Math.round(total / Number(recipe.yieldQty || 1)) };
}

/** True if `target` is reachable from the ingredient list through existing recipes (would create a loop). */
async function createsCycle(tx, ctx, target, ingredientIds) {
  const all = await repo.all(tx, ctx);
  const byProduct = new Map();
  for (const r of all) byProduct.set(r.productId, [...(byProduct.get(r.productId) || []), ...r.lines.map((l) => l.ingredientProductId)]);
  const stack = [...ingredientIds]; const seen = new Set();
  while (stack.length) {
    const id = stack.pop();
    if (id === target) return true;
    if (seen.has(id)) continue;
    seen.add(id);
    stack.push(...(byProduct.get(id) || []));
  }
  return false;
}

/** Public helper: create or replace a recipe inside an existing transaction (Pub & bar pour set-up). */
export async function saveRecipeTx(tx, ctx, productId, { variantId, yieldQty, instructions, lines }) {
  const product = await repo.product(tx, ctx, productId);
  if (!product) throw new NotFoundError('Product');
  const ids = lines.map((l) => l.ingredientProductId);
  if (ids.includes(productId)) throw new BusinessRuleError('A recipe cannot contain itself.', 'RECIPE_SELF');
  if (new Set(ids).size !== ids.length) throw new BusinessRuleError('Each ingredient can appear once. Combine the quantities.', 'RECIPE_DUPLICATE_INGREDIENT');
  if ((await repo.countProducts(tx, ctx, ids)) !== ids.length) throw new NotFoundError('Ingredient');
  if (await createsCycle(tx, ctx, productId, ids)) throw new BusinessRuleError('One of these ingredients already uses this item in its own recipe.', 'RECIPE_CYCLE');
  const existing = await repo.find(tx, ctx, productId, variantId);
  const recipe = existing
    ? await repo.replace(tx, ctx, existing.id, { yieldQty, instructions }, lines)
    : await repo.create(tx, ctx, { productId, variantId: variantId || null, yieldQty, instructions }, lines);
  const cost = await costOf(tx, ctx, recipe);
  if (!variantId) await repo.setProductCost(tx, ctx, productId, cost.portionCostCents);
  await writeAudit(tx, ctx, 'recipe.saved', { entity: 'product', entityId: productId, after: { ingredients: lines.length, portionCostCents: cost.portionCostCents } });
  return { ...recipe, ...cost };
}

export const recipesService = {
  list: (ctx) => withTenant(ctx, async (tx) => {
    const recipes = await repo.all(tx, ctx);
    const products = new Map((await repo.products(tx, ctx, recipes.map((r) => r.productId))).map((p) => [p.id, p]));
    const out = [];
    for (const r of recipes) {
      const c = await costOf(tx, ctx, r);
      const p = products.get(r.productId);
      const price = Number(p?.priceCents || 0);
      out.push({ id: r.id, productId: r.productId, variantId: r.variantId, productName: p?.name, kind: p?.kind, priceCents: price, portionCostCents: c.portionCostCents, foodCostPercent: price ? Math.round((c.portionCostCents / price) * 10000) / 100 : null, marginCents: price - c.portionCostCents, ingredients: r.lines.length, yieldQty: Number(r.yieldQty), updatedAt: r.updatedAt });
    }
    return { data: out.sort((a, b) => (a.productName || '').localeCompare(b.productName || '')) };
  }),
  get: (ctx, productId, variantId) => withTenant(ctx, async (tx) => {
    const r = await repo.find(tx, ctx, productId, variantId);
    if (!r) throw new NotFoundError('Recipe');
    const p = await repo.product(tx, ctx, productId);
    const cost = await costOf(tx, ctx, r);
    const price = Number(p?.priceCents || 0);
    return { data: { ...r, ...cost, productName: p?.name, priceCents: price, foodCostPercent: price ? Math.round((cost.portionCostCents / price) * 10000) / 100 : null } };
  }),
  /** Create or replace the recipe of a menu item; also writes the portion cost back to the product. */
  save: (ctx, productId, input) => withTenant(ctx, async (tx) => ({ data: await saveRecipeTx(tx, ctx, productId, input) })),
  /**
   * Prep list: for planned sales (e.g. tonight's covers × mix), the prep items to make (sub-recipes kept in
   * stock) and the raw ingredients needed, compared with stock on hand.
   */
  prepList: (ctx, { items }) => withTenant(ctx, async (tx) => {
    const need = new Map(); const prep = new Map();
    const walk = async (productId, quantity, depth, seen) => {
      const recipe = depth <= MAX_DEPTH && !seen.has(productId) ? pick(await repo.forProducts(tx, ctx, [productId]), productId, null) : null;
      if (!recipe) { need.set(productId, r3((need.get(productId) || 0) + quantity)); return; }
      if (depth > 0) prep.set(productId, r3((prep.get(productId) || 0) + quantity));
      const q = quantity / Number(recipe.yieldQty || 1);
      for (const l of recipe.lines) await walk(l.ingredientProductId, r3(q * Number(l.quantity) * (1 + Number(l.wastePercent) / 100)), depth + 1, new Set([...seen, productId]));
    };
    for (const it of items) await walk(it.productId, it.quantity, 0, new Set());
    const ids = [...new Set([...need.keys(), ...prep.keys()])];
    const products = new Map((await repo.products(tx, ctx, ids)).map((p) => [p.id, p]));
    const levels = new Map((await repo.levels(tx, ctx, ids)).map((l) => [l.productId, Number(l.quantity)]));
    const row = ([id, qty]) => { const onHand = levels.get(id) ?? 0; return { productId: id, name: products.get(id)?.name, unit: products.get(id)?.unit, required: qty, onHand, shortfall: r3(Math.max(0, qty - onHand)) }; };
    return { data: { prepItems: [...prep].map(row), ingredients: [...need].map(row).sort((a, b) => b.shortfall - a.shortfall) } };
  }),
};
