import { withTenant } from '../../../shared/db/transaction.js';
import { BusinessRuleError, NotFoundError } from '../../../shared/errors/index.js';
import { writeAudit } from '../../../core/audit/audit.service.js';
import { createProductTx, saveModifierGroupTx, updateProductTx } from '../../../core/catalog/catalog.service.js';
import { productBody } from '../../../core/catalog/catalog.validation.js';
import { comboPriceRange, comboProblems, slotGroupNames } from './juice.rules.js';
import { juiceRepository as repo } from './juice.repository.js';

const COMBO_KINDS = ['MENU_ITEM', 'GOODS'];

/** Every option is a live menu item (or packaged good) and its size belongs to it; returns lookups for naming. */
async function checkOptions(tx, ctx, slots) {
  const ids = [...new Set(slots.flatMap((s) => s.options.map((o) => o.productId)))];
  const items = new Map((await repo.sellables(tx, ctx, ids)).map((p) => [p.id, p]));
  for (const s of slots) {
    for (const o of s.options) {
      const p = items.get(o.productId);
      if (!p || !p.isActive) throw new NotFoundError('Combo item');
      if (!COMBO_KINDS.includes(p.kind)) throw new BusinessRuleError(`${p.name} cannot go in a combo (only menu items and packaged goods).`, 'COMBO_ITEM_KIND', { productId: p.id });
      if (o.variantId && !p.variants.some((v) => v.id === o.variantId && v.isActive)) throw new NotFoundError('Size');
      if (!o.variantId && p.variants.some((v) => v.isActive)) throw new BusinessRuleError(`${p.name} comes in sizes: pick the size the combo includes.`, 'COMBO_SIZE_REQUIRED', { productId: p.id });
    }
  }
  return items;
}

const optionName = (items, o) => {
  const p = items.get(o.productId); const v = o.variantId ? p.variants.find((x) => x.id === o.variantId) : null;
  return v ? `${p.name} (${v.name})` : p.name;
};
const optionPrice = (items, o) => {
  const p = items.get(o.productId); const v = o.variantId ? p.variants.find((x) => x.id === o.variantId) : null;
  return Number(v ? v.priceCents : p.priceCents);
};

/** One modifier group per pick: options name the item and size, upcharge as the option price, 1 × its recipe. */
async function buildGroups(tx, ctx, slots, items) {
  const groups = [];
  for (const s of slots) {
    for (const name of slotGroupNames(s)) {
      const g = await saveModifierGroupTx(tx, ctx, null, {
        name, minSelect: s.optional ? 0 : 1, maxSelect: 1, isActive: true,
        modifiers: s.options.map((o) => ({ name: optionName(items, o), priceCents: o.upchargeCents || 0, ingredientProductId: o.productId, ingredientQty: 1, ingredientVariantId: o.variantId || null, isActive: true })),
      });
      groups.push(g.id);
    }
  }
  return groups;
}

/** Old choice groups are switched off (kept: past sales point at them). */
async function retireGroups(tx, ctx, groupIds) {
  for (const g of await repo.modifierGroups(tx, ctx, groupIds || [])) {
    await saveModifierGroupTx(tx, ctx, g.id, { name: g.name, minSelect: g.minSelect, maxSelect: g.maxSelect, isActive: false, modifiers: [] });
  }
}

const cleanSlots = (slots) => slots.map((s) => ({ label: s.label.trim(), count: s.count || 1, optional: !!s.optional, options: s.options.map((o) => ({ productId: o.productId, variantId: o.variantId || null, upchargeCents: o.upchargeCents || 0 })) }));

/** Combo / meal deals (config comboDeals: Juice center, Fast food): a deal price with choice slots, sold through the normal till. */
export const combosService = {
  list: (ctx) => withTenant(ctx, async (tx) => {
    const combos = (await repo.bundleProducts(tx, ctx)).filter((p) => p.attributes?.combo?.slots);
    const ids = [...new Set(combos.flatMap((c) => c.attributes.combo.slots.flatMap((s) => s.options.map((o) => o.productId))))];
    const items = new Map((await repo.sellables(tx, ctx, ids)).map((p) => [p.id, p]));
    return {
      data: combos.map((c) => {
        const slots = c.attributes.combo.slots.map((s) => ({ ...s, options: s.options.filter((o) => items.has(o.productId)).map((o) => ({ ...o, name: optionName(items, o), regularCents: optionPrice(items, o) })) }));
        const range = comboPriceRange(slots, (o) => o.regularCents);
        return { id: c.id, name: c.name, description: c.description, priceCents: Number(c.priceCents), categoryId: c.categoryId, isActive: c.isActive, isAvailable: c.isAvailable, slots, regularLowCents: range.lowCents, regularHighCents: range.highCents, savingFromCents: Math.max(0, range.lowCents - Number(c.priceCents)), version: c.version };
      }),
    };
  }),

  /** New combo: the BUNDLE item at the deal price plus one choice group per pick. */
  create: (ctx, { name, description, priceCents, categoryId, stationId, slots }) => withTenant(ctx, async (tx) => {
    const problems = comboProblems(slots);
    if (problems.length) throw new BusinessRuleError(problems[0], 'COMBO_INVALID', { problems });
    const items = await checkOptions(tx, ctx, slots);
    const groupIds = await buildGroups(tx, ctx, slots, items);
    const input = productBody.parse({ kind: 'BUNDLE', name, description: description ?? null, priceCents, categoryId: categoryId ?? null, stationId: stationId ?? null, trackStock: false, isQuickKey: true, attributes: { combo: { slots: cleanSlots(slots), groupIds } }, modifierGroupIds: groupIds });
    const p = await createProductTx(tx, ctx, input);
    await writeAudit(tx, ctx, 'juice.combo.created', { entity: 'product', entityId: p.id, after: { name, priceCents, picks: groupIds.length } });
    return { data: { id: p.id, name: p.name, priceCents: Number(p.priceCents), groupIds } };
  }),

  /** Change a combo: name / price / choices. New choices replace the old groups (old ones switched off). */
  update: (ctx, id, { name, description, priceCents, categoryId, stationId, slots, isActive }) => withTenant(ctx, async (tx) => {
    const p = await repo.product(tx, ctx, id);
    if (!p || p.kind !== 'BUNDLE' || !p.attributes?.combo) throw new NotFoundError('Combo');
    const patch = {
      ...(name !== undefined ? { name } : {}), ...(description !== undefined ? { description } : {}), ...(priceCents !== undefined ? { priceCents } : {}),
      ...(categoryId !== undefined ? { categoryId } : {}), ...(stationId !== undefined ? { stationId } : {}), ...(isActive !== undefined ? { isActive } : {}),
    };
    if (slots) {
      const problems = comboProblems(slots);
      if (problems.length) throw new BusinessRuleError(problems[0], 'COMBO_INVALID', { problems });
      const items = await checkOptions(tx, ctx, slots);
      await retireGroups(tx, ctx, p.attributes.combo.groupIds);
      const groupIds = await buildGroups(tx, ctx, slots, items);
      patch.attributes = { ...p.attributes, combo: { slots: cleanSlots(slots), groupIds } };
      patch.modifierGroupIds = groupIds;
    }
    const saved = await updateProductTx(tx, ctx, id, patch);
    return { data: { id, name: saved.name, priceCents: Number(saved.priceCents), isActive: saved.isActive } };
  }),
};
