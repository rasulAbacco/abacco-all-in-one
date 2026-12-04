import { withTenant } from '../../../shared/db/transaction.js';
import { BusinessRuleError, ConflictError, NotFoundError } from '../../../shared/errors/index.js';
import { dayRange } from '../../../shared/utils/dates.js';
import { nextNumber } from '../../../shared/utils/numbers.js';
import { writeAudit } from '../../../core/audit/audit.service.js';
import { getFoodSettings } from '../settings/settings.service.js';
import { tipsRepository as repo } from './tips.repository.js';

const hoursOf = (e) => Math.max(0, (new Date(e.clockOutAt) - new Date(e.clockInAt)) / 3600000 - (e.breakMinutes || 0) / 60);
const r2 = (n) => Math.round(n * 100) / 100;

/** Splits `total` cents by weights so the parts always add up exactly (largest remainder). */
export function allocate(total, weights) {
  const sum = weights.reduce((s, w) => s + w, 0);
  if (!sum || total <= 0) return weights.map(() => 0);
  const raw = weights.map((w) => (total * w) / sum);
  const out = raw.map(Math.floor);
  let left = total - out.reduce((s, v) => s + v, 0);
  const order = raw.map((v, i) => [v - Math.floor(v), i]).sort((a, b) => b[0] - a[0]);
  for (let k = 0; left > 0; k = (k + 1) % order.length, left -= 1) out[order[k][1]] += 1;
  return out;
}

async function compute(tx, ctx, { from, to, basis, poolPercent, positions }) {
  if (from > to) throw new BusinessRuleError('The start date is after the end date.', 'BAD_RANGE');
  const settings = (await getFoodSettings(tx, ctx)).tipPool;
  const rule = { basis: basis || settings.basis, poolPercent: poolPercent ?? settings.poolPercent, positions: positions ?? settings.positions };
  const { start, end } = dayRange(from, to, ctx.timezone);
  const payments = await repo.tipPayments(tx, ctx, start, end);
  const servers = new Map((await repo.orderServers(tx, ctx, [...new Set(payments.map((p) => p.orderId))])).map((o) => [o.id, o.serverId]));
  const staff = await repo.staff(tx, ctx);
  const staffByUser = new Map(staff.filter((s) => s.userId).map((s) => [s.userId, s]));
  const entries = await repo.timeEntries(tx, ctx, start, end);
  const cardTips = payments.reduce((s, p) => s + Number(p.tipCents), 0);
  const cashDeclared = entries.reduce((s, e) => s + Number(e.tipsDeclaredCents || 0), 0);
  const total = cardTips + cashDeclared;
  const pooled = Math.round((total * rule.poolPercent) / 100);
  // Direct share: the part not pooled goes back to whoever earned it (server on the bill, or the declaring staff).
  const direct = new Map();
  const unpooled = (c) => Number(c) - Math.round((Number(c) * rule.poolPercent) / 100);
  for (const p of payments) {
    const s = staffByUser.get(servers.get(p.orderId) || p.receivedById);
    if (s) direct.set(s.id, (direct.get(s.id) || 0) + unpooled(p.tipCents));
  }
  for (const e of entries) if (Number(e.tipsDeclaredCents)) direct.set(e.staffId, (direct.get(e.staffId) || 0) + unpooled(e.tipsDeclaredCents));
  const hours = new Map();
  for (const e of entries) hours.set(e.staffId, (hours.get(e.staffId) || 0) + hoursOf(e));
  const pos = (rule.positions || []).map((p) => p.toLowerCase());
  const eligible = staff.filter((s) => (hours.get(s.id) || 0) > 0 && (!pos.length || pos.includes((s.position || '').toLowerCase())));
  const shares = allocate(pooled, eligible.map((s) => (rule.basis === 'equal' ? 1 : Math.round((hours.get(s.id) || 0) * 100))));
  const ids = new Set([...eligible.map((s) => s.id), ...direct.keys()]);
  const byId = new Map(staff.map((s) => [s.id, s]));
  const lines = [...ids].map((id) => {
    const i = eligible.findIndex((s) => s.id === id);
    const s = byId.get(id);
    return { staffId: id, staffName: s?.name || 'Staff', position: s?.position || null, hours: r2(hours.get(id) || 0), directTipsCents: direct.get(id) || 0, shareCents: i >= 0 ? shares[i] : 0 };
  }).map((l) => ({ ...l, totalCents: l.directTipsCents + l.shareCents })).sort((a, b) => b.totalCents - a.totalCents);
  const unassigned = total - pooled - lines.reduce((s, l) => s + l.directTipsCents, 0) + (pooled - lines.reduce((s, l) => s + l.shareCents, 0));
  return { start, end, rule, cardTipsCents: cardTips, cashDeclaredCents: cashDeclared, totalTipsCents: total, pooledCents: pooled, unassignedCents: unassigned, lines };
}

/** Tips: per-server summary, pool preview (hours-worked or equal) and finalized, immutable payouts. */
export const tipsService = {
  summary: (ctx, { from, to }) => withTenant(ctx, async (tx) => {
    const { start, end } = dayRange(from, to, ctx.timezone);
    const payments = await repo.tipPayments(tx, ctx, start, end);
    const servers = new Map((await repo.orderServers(tx, ctx, [...new Set(payments.map((p) => p.orderId))])).map((o) => [o.id, o.serverId]));
    const names = new Map((await repo.users(tx, ctx, [...new Set([...servers.values()].filter(Boolean))])).map((u) => [u.id, u.name]));
    const byServer = new Map(); const byMethod = new Map();
    for (const p of payments) {
      const sid = servers.get(p.orderId) || p.receivedById || 'unknown';
      const row = byServer.get(sid) || { serverId: sid, name: names.get(sid) || 'Unassigned', tipsCents: 0, payments: 0 };
      row.tipsCents += Number(p.tipCents); row.payments += 1; byServer.set(sid, row);
      byMethod.set(p.method, (byMethod.get(p.method) || 0) + Number(p.tipCents));
    }
    return { data: { totalCents: payments.reduce((s, p) => s + Number(p.tipCents), 0), byServer: [...byServer.values()].sort((a, b) => b.tipsCents - a.tipsCents), byMethod: [...byMethod].map(([method, tipsCents]) => ({ method, tipsCents })) } };
  }),
  preview: (ctx, q) => withTenant(ctx, async (tx) => {
    const { start, end, ...rest } = await compute(tx, ctx, q);
    const clash = await repo.overlapping(tx, ctx, start, end);
    return { data: { ...rest, from: q.from, to: q.to, alreadyDistributed: clash ? { id: clash.id, number: clash.number } : null } };
  }),
  distribute: (ctx, input) => withTenant(ctx, async (tx) => {
    const c = await compute(tx, ctx, input);
    const clash = await repo.overlapping(tx, ctx, c.start, c.end);
    if (clash) throw new ConflictError(`Tips for part of this period were already paid out (${clash.number}).`, 'TIPS_ALREADY_DISTRIBUTED', { distributionId: clash.id });
    if (!c.lines.length) throw new BusinessRuleError('No staff worked in this period.', 'NO_ELIGIBLE_STAFF');
    const number = await nextNumber(tx, ctx.businessId, 'tip_payout', 'TIP', 5);
    const row = await repo.create(tx, ctx, { number, periodFrom: c.start, periodTo: c.end, basis: c.rule.basis, poolPercent: c.rule.poolPercent, totalTipsCents: c.totalTipsCents, pooledCents: c.pooledCents, note: input.note }, c.lines.map(({ totalCents, ...l }) => l));
    await writeAudit(tx, ctx, 'tips.distributed', { entity: 'tip_distribution', entityId: row.id, after: { number, totalTipsCents: c.totalTipsCents, pooledCents: c.pooledCents, staff: c.lines.length } });
    return { data: row };
  }),
  list: (ctx) => withTenant(ctx, async (tx) => ({ data: await repo.list(tx, ctx) })),
  get: (ctx, id) => withTenant(ctx, async (tx) => {
    const d = await repo.get(tx, ctx, id);
    if (!d) throw new NotFoundError('Tip payout');
    return { data: d };
  }),
};
