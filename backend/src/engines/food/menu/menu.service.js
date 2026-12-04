import { withSystem, withTenant } from '../../../shared/db/transaction.js';
import { BusinessRuleError, ConflictError, NotFoundError } from '../../../shared/errors/index.js';
import { emitEvent } from '../../../shared/events/outbox.js';
import { writeAudit } from '../../../core/audit/audit.service.js';
import { menuRepository as repo } from './menu.repository.js';

const r3 = (n) => Math.round(Number(n) * 1000) / 1000;
const DAY = { Sun: 0, Mon: 1, Tue: 2, Wed: 3, Thu: 4, Fri: 5, Sat: 6 };

/** Local weekday (0 = Sunday) and minute of day in the business timezone. */
export function localClock(date, tz = 'UTC') {
  const parts = new Intl.DateTimeFormat('en-US', { timeZone: tz, hourCycle: 'h23', weekday: 'short', hour: '2-digit', minute: '2-digit' }).formatToParts(date);
  const get = (t) => parts.find((p) => p.type === t).value;
  return { day: DAY[get('weekday')], minute: Number(get('hour')) * 60 + Number(get('minute')) };
}

/** A menu window can wrap past midnight (e.g. 22:00 → 02:00); the day is the day the window starts. */
export function isMenuOpen(menu, { day, minute }) {
  if (!menu.isActive) return false;
  if (menu.startMinute < menu.endMinute) return menu.days.includes(day) && minute >= menu.startMinute && minute < menu.endMinute;
  if (minute >= menu.startMinute) return menu.days.includes(day);
  return menu.days.includes((day + 6) % 7) && minute < menu.endMinute;
}

/**
 * Categories that can be ordered now. Categories not listed on any menu are always available (e.g. drinks).
 * Returns null when no daypart menus are configured (everything available).
 */
export function orderableCategories(menus, clock) {
  const active = menus.filter((m) => m.isActive);
  if (!active.length) return null;
  const scheduled = new Set(active.flatMap((m) => m.categoryIds));
  const open = new Set(active.filter((m) => isMenuOpen(m, clock)).flatMap((m) => m.categoryIds));
  return { scheduled, open, openMenus: active.filter((m) => isMenuOpen(m, clock)).map((m) => m.name) };
}

/** Order hook (afterLinesAdded): daypart menus + limited quantities. Runs inside the order transaction. */
export async function enforceMenuAvailability(tx, ctx, _order, lines) {
  const withProduct = lines.filter((l) => l.productId && l.status === 'ACTIVE');
  if (!withProduct.length) return;
  const menus = await repo.menus(tx, ctx, { activeOnly: true });
  const cats = orderableCategories(menus, localClock(new Date(), ctx.timezone || 'UTC'));
  if (cats) {
    for (const l of withProduct) {
      if (l.categoryId && cats.scheduled.has(l.categoryId) && !cats.open.has(l.categoryId)) {
        throw new BusinessRuleError(`${l.name} is not on the menu right now.`, 'ITEM_NOT_ON_MENU', { productId: l.productId, openMenus: cats.openMenus });
      }
    }
  }
  const byProduct = new Map();
  for (const l of withProduct) byProduct.set(l.productId, (byProduct.get(l.productId) || 0) + Number(l.quantity));
  for (const [productId, qty] of byProduct) {
    const limit = await repo.limitForUpdate(tx, ctx, productId);
    if (!limit) continue;
    const left = r3(Number(limit.remaining) - qty);
    if (left < 0) throw new BusinessRuleError(`Only ${Number(limit.remaining)} left of ${withProduct.find((l) => l.productId === productId).name}.`, 'ITEM_SOLD_OUT', { productId, remaining: Number(limit.remaining) });
    await repo.updateLimit(tx, ctx, limit.id, { remaining: left });
    if (left === 0) {
      await repo.setAvailable(tx, ctx, productId, false);
      await emitEvent(tx, ctx, 'menu.item.86', { productId, reason: 'sold_out' });
    }
    await emitEvent(tx, ctx, 'menu.limit.updated', { productId, remaining: left });
  }
}

/** Order hooks (afterLineVoid / afterVoid): voided items go back into the limited count. */
export async function restoreLimits(tx, ctx, lines) {
  for (const l of lines) {
    if (!l.productId) continue;
    const limit = await repo.limitForUpdate(tx, ctx, l.productId);
    if (!limit) continue;
    const next = r3(Number(limit.remaining) + Number(l.quantity));
    await repo.updateLimit(tx, ctx, limit.id, { remaining: next });
    if (Number(limit.remaining) === 0 && next > 0) await repo.setAvailable(tx, ctx, l.productId, true);
    await emitEvent(tx, ctx, 'menu.limit.updated', { productId: l.productId, remaining: next });
  }
}

async function assertCategories(tx, ctx, ids) {
  if (ids && (await repo.categoriesCount(tx, ctx, ids)) !== new Set(ids).size) throw new NotFoundError('Category');
}

export const menuService = {
  /** POS view: open menus, orderable categories, 86'd items and remaining counts. */
  availability: (ctx, { at }) => withTenant(ctx, async (tx) => {
    const menus = await repo.menus(tx, ctx, { activeOnly: true });
    const cats = orderableCategories(menus, localClock(at ? new Date(at) : new Date(), ctx.timezone || 'UTC'));
    const limits = await repo.limits(tx, ctx);
    return {
      data: {
        menusConfigured: !!cats, openMenus: cats?.openMenus ?? [],
        hiddenCategoryIds: cats ? [...cats.scheduled].filter((c) => !cats.open.has(c)) : [],
        unavailable: await repo.unavailable(tx, ctx),
        limits: limits.map((l) => ({ productId: l.productId, remaining: Number(l.remaining), dailyQty: l.dailyQty === null ? null : Number(l.dailyQty) })),
      },
    };
  }),

  menus: (ctx) => withTenant(ctx, async (tx) => ({ data: await repo.menus(tx, ctx) })),
  createMenu: (ctx, input) => withTenant(ctx, async (tx) => {
    if (await repo.menuByName(tx, ctx, input.name)) throw new ConflictError('A menu with that name exists.', 'MENU_EXISTS');
    await assertCategories(tx, ctx, input.categoryIds);
    const m = await repo.createMenu(tx, ctx, input);
    await writeAudit(tx, ctx, 'menu.created', { entity: 'food_menu', entityId: m.id, after: input });
    return { data: m };
  }),
  updateMenu: (ctx, id, input) => withTenant(ctx, async (tx) => {
    const m = await repo.menu(tx, ctx, id);
    if (!m) throw new NotFoundError('Menu');
    if (input.name && input.name !== m.name && (await repo.menuByName(tx, ctx, input.name))) throw new ConflictError('A menu with that name exists.', 'MENU_EXISTS');
    const start = input.startMinute ?? m.startMinute; const end = input.endMinute ?? m.endMinute;
    if (start === end) throw new BusinessRuleError('Start and end time must differ.', 'MENU_EMPTY_WINDOW');
    await assertCategories(tx, ctx, input.categoryIds);
    const out = await repo.updateMenu(tx, ctx, id, input);
    await writeAudit(tx, ctx, 'menu.updated', { entity: 'food_menu', entityId: id, before: m, after: input });
    return { data: out };
  }),
  deleteMenu: (ctx, id) => withTenant(ctx, async (tx) => {
    const m = await repo.menu(tx, ctx, id);
    if (!m) throw new NotFoundError('Menu');
    await repo.deleteMenu(tx, ctx, id);
    await writeAudit(tx, ctx, 'menu.deleted', { entity: 'food_menu', entityId: id, before: m });
    return { data: { id } };
  }),

  limits: (ctx) => withTenant(ctx, async (tx) => {
    const limits = await repo.limits(tx, ctx);
    const names = new Map((await repo.products(tx, ctx, limits.map((l) => l.productId))).map((p) => [p.id, p]));
    return { data: limits.map((l) => ({ ...l, remaining: Number(l.remaining), dailyQty: l.dailyQty === null ? null : Number(l.dailyQty), productName: names.get(l.productId)?.name, isAvailable: names.get(l.productId)?.isAvailable })) };
  }),
  /** Set "only N left" for an item. A positive count brings an 86'd item back. */
  setLimit: (ctx, productId, { remaining, dailyQty }) => withTenant(ctx, async (tx) => {
    const p = await repo.product(tx, ctx, productId);
    if (!p) throw new NotFoundError('Product');
    const row = await repo.upsertLimit(tx, ctx, productId, { remaining, ...(dailyQty !== undefined ? { dailyQty } : {}) });
    if (remaining > 0 && !p.isAvailable) await repo.setAvailable(tx, ctx, productId, true);
    if (remaining === 0 && p.isAvailable) await repo.setAvailable(tx, ctx, productId, false);
    await writeAudit(tx, ctx, 'menu.limit.set', { entity: 'product', entityId: productId, after: { remaining, dailyQty } });
    await emitEvent(tx, ctx, 'menu.limit.updated', { productId, remaining });
    return { data: { ...row, remaining: Number(row.remaining), dailyQty: row.dailyQty === null ? null : Number(row.dailyQty) } };
  }),
  clearLimit: (ctx, productId) => withTenant(ctx, async (tx) => {
    await repo.deleteLimit(tx, ctx, productId);
    await writeAudit(tx, ctx, 'menu.limit.cleared', { entity: 'product', entityId: productId });
    await emitEvent(tx, ctx, 'menu.limit.updated', { productId, remaining: null });
    return { data: { productId } };
  }),
  /** 86 an item (or bring it back) from the kitchen or POS. Clears a zero limit when bringing it back. */
  set86: (ctx, productId, { isAvailable }) => withTenant(ctx, async (tx) => {
    const p = await repo.product(tx, ctx, productId);
    if (!p) throw new NotFoundError('Product');
    await repo.setAvailable(tx, ctx, productId, isAvailable);
    const limit = await repo.limitForUpdate(tx, ctx, productId);
    if (isAvailable && limit && Number(limit.remaining) === 0) await repo.deleteLimit(tx, ctx, productId);
    await writeAudit(tx, ctx, isAvailable ? 'menu.item.restored' : 'menu.item.86', { entity: 'product', entityId: productId, meta: { name: p.name } });
    await emitEvent(tx, ctx, 'menu.item.86', { productId, isAvailable });
    return { data: { productId, isAvailable } };
  }),
};

/** Scheduled (hourly): at 04:00 business time, items with a daily quantity are reset and brought back. */
export async function resetDailyLimits({ now = new Date() } = {}) {
  return withSystem(async (tx) => {
    const limits = await tx.foodItemLimit.findMany({ where: { dailyQty: { not: null } } });
    if (!limits.length) return { reset: 0 };
    const businesses = new Map((await tx.business.findMany({ where: { id: { in: [...new Set(limits.map((l) => l.businessId))] } }, select: { id: true, timezone: true } })).map((b) => [b.id, b.timezone || 'UTC']));
    let reset = 0;
    for (const l of limits) {
      const tz = businesses.get(l.businessId) || 'UTC';
      const { minute } = localClock(now, tz);
      if (minute < 4 * 60 || minute >= 5 * 60) continue;
      if (now.getTime() - new Date(l.updatedAt).getTime() < 2 * 3600000) continue; // already reset this morning
      await tx.foodItemLimit.update({ where: { id: l.id }, data: { remaining: l.dailyQty } });
      if (Number(l.dailyQty) > 0) await tx.product.updateMany({ where: { id: l.productId, businessId: l.businessId }, data: { isAvailable: true } });
      reset += 1;
    }
    return { reset };
  });
}
