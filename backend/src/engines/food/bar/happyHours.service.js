import { withTenant } from '../../../shared/db/transaction.js';
import { BusinessRuleError, NotFoundError } from '../../../shared/errors/index.js';
import { emitEvent } from '../../../shared/events/outbox.js';
import { dayRange, todayIn } from '../../../shared/utils/dates.js';
import { writeAudit } from '../../../core/audit/audit.service.js';
import { describeHappyHour, isHappyHourLive, toMinutes } from './bar.rules.js';
import { barRepository as repo } from './bar.repository.js';

const view = (r, ctx, now = new Date()) => ({
  id: r.id, name: r.name, days: r.days, startTime: r.startTime, endTime: r.endTime, kind: r.kind, value: Number(r.value),
  productIds: r.productIds, categoryIds: r.categoryIds, isActive: r.isActive, live: isHappyHourLive(r, now, ctx.timezone || 'UTC'), label: describeHappyHour(r), updatedAt: r.updatedAt,
});

async function check(tx, ctx, body) {
  if (body.startTime !== undefined && toMinutes(body.startTime) === null) throw new BusinessRuleError('Start time must be HH:MM (24-hour).', 'HAPPY_HOUR_TIME');
  if (body.endTime !== undefined && toMinutes(body.endTime) === null) throw new BusinessRuleError('End time must be HH:MM (24-hour).', 'HAPPY_HOUR_TIME');
  if (body.kind === 'PERCENT' && Number(body.value) > 100) throw new BusinessRuleError('A percentage cannot be more than 100.', 'HAPPY_HOUR_VALUE');
  const productIds = body.productIds || []; const categoryIds = body.categoryIds || [];
  const found = await repo.countTargets(tx, ctx, productIds, categoryIds);
  if (found.products !== productIds.length || found.categories !== categoryIds.length) throw new NotFoundError('Item or category');
}

export const happyHoursService = {
  list: (ctx) => withTenant(ctx, async (tx) => ({ data: (await repo.happyHours(tx, ctx)).map((r) => view(r, ctx)) })),
  /** What the till shows right now: live happy hours (prices are still set by the server when a drink is ordered). */
  now: (ctx) => withTenant(ctx, async (tx) => {
    const now = new Date();
    const rules = (await repo.happyHours(tx, ctx, { activeOnly: true })).map((r) => view(r, ctx, now));
    return { data: { live: rules.filter((r) => r.live), rules, timezone: ctx.timezone || 'UTC', serverTime: now.toISOString() } };
  }),
  create: (ctx, body) => withTenant(ctx, async (tx) => {
    if (!(body.productIds?.length || body.categoryIds?.length)) throw new BusinessRuleError('Pick the drinks or categories this happy hour is for.', 'HAPPY_HOUR_EMPTY');
    await check(tx, ctx, body);
    const r = await repo.createHappyHour(tx, ctx, body);
    await writeAudit(tx, ctx, 'bar.happy_hour.created', { entity: 'happy_hour', entityId: r.id, after: { name: r.name, label: describeHappyHour(r) } });
    await emitEvent(tx, ctx, 'bar.happy_hours.changed', { id: r.id });
    return { data: view(r, ctx) };
  }),
  update: (ctx, id, body) => withTenant(ctx, async (tx) => {
    const before = await repo.happyHour(tx, ctx, id);
    if (!before) throw new NotFoundError('Happy hour');
    await check(tx, ctx, { ...body, kind: body.kind || before.kind, value: body.value ?? before.value });
    const r = await repo.updateHappyHour(tx, ctx, id, body);
    if (!((r.productIds || []).length || (r.categoryIds || []).length)) throw new BusinessRuleError('Pick the drinks or categories this happy hour is for.', 'HAPPY_HOUR_EMPTY');
    await writeAudit(tx, ctx, 'bar.happy_hour.updated', { entity: 'happy_hour', entityId: id, before: { label: describeHappyHour(before), isActive: before.isActive }, after: { label: describeHappyHour(r), isActive: r.isActive } });
    await emitEvent(tx, ctx, 'bar.happy_hours.changed', { id });
    return { data: view(r, ctx) };
  }),
  /** Deleting a rule never changes past bills: their lines keep the price and the "Happy hour: …" note. */
  remove: (ctx, id) => withTenant(ctx, async (tx) => {
    const before = await repo.happyHour(tx, ctx, id);
    if (!before) throw new NotFoundError('Happy hour');
    await repo.deleteHappyHour(tx, ctx, id);
    await writeAudit(tx, ctx, 'bar.happy_hour.deleted', { entity: 'happy_hour', entityId: id, before: { name: before.name, label: describeHappyHour(before) } });
    await emitEvent(tx, ctx, 'bar.happy_hours.changed', { id });
    return { data: { id } };
  }),
  /** Happy-hour sales in a period (paid bills): drinks, takings and the discount given away. */
  report: (ctx, { from, to }) => withTenant(ctx, async (tx) => {
    const day = todayIn(ctx.timezone || 'UTC');
    const { start, end } = dayRange(from || day, to || from || day, ctx.timezone || 'UTC');
    const rows = await repo.happyLines(tx, ctx, start, end);
    const byRule = new Map(); const byItem = new Map();
    for (const l of rows) {
      const qty = Number(l.quantity); const given = Math.round(qty * (Number(l.regularPriceCents || l.unitPriceCents) - Number(l.unitPriceCents)));
      const rule = l.priceNote.replace(/^Happy hour:\s*/, '');
      const r = byRule.get(rule) || { name: rule, items: 0, salesCents: 0, discountCents: 0 };
      r.items += qty; r.salesCents += Number(l.netCents); r.discountCents += given; byRule.set(rule, r);
      const i = byItem.get(l.name) || { name: l.name, items: 0, salesCents: 0, discountCents: 0 };
      i.items += qty; i.salesCents += Number(l.netCents); i.discountCents += given; byItem.set(l.name, i);
    }
    const sum = (k) => [...byRule.values()].reduce((s, r) => s + r[k], 0);
    return { data: { from: from || day, to: to || from || day, items: sum('items'), salesCents: sum('salesCents'), discountCents: sum('discountCents'), byRule: [...byRule.values()].sort((a, b) => b.salesCents - a.salesCents), byItem: [...byItem.values()].sort((a, b) => b.items - a.items).slice(0, 20) } };
  }),
};
