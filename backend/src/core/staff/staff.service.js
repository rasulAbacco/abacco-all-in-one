import { withTenant } from '../../shared/db/transaction.js';
import { BusinessRuleError, ConflictError, ForbiddenError, NotFoundError } from '../../shared/errors/index.js';
import { dayRange } from '../../shared/utils/dates.js';
import { can } from '../../shared/middleware/authorize.js';
import { writeAudit } from '../audit/audit.service.js';
import { staffRepository as repo } from './staff.repository.js';
import { STAFF_PERMISSIONS as P } from './staff.permissions.js';

const minutesBetween = (a, b) => Math.max(0, Math.round((b - a) / 60000));

/** Which staff profile an action is for: the caller's own unless a manager names someone. */
async function targetStaff(tx, ctx, staffId, managerPermission) {
  if (staffId) {
    const s = await repo.findById(tx, ctx, staffId);
    if (!s) throw new NotFoundError('Staff member');
    if (s.userId !== ctx.userId && !can(ctx, managerPermission)) throw new ForbiddenError('You can only do this for yourself.', 'NOT_SELF');
    return s;
  }
  let s = await repo.byUser(tx, ctx, ctx.userId);
  if (!s) s = await repo.create(tx, ctx, { userId: ctx.userId, name: ctx.userName || 'Staff' });
  return s;
}

function worked(e, now = new Date()) {
  const end = e.clockOutAt || now;
  return Math.max(0, minutesBetween(e.clockInAt, end) - e.breakMinutes);
}

export const staffService = {
  list: (ctx, { status, ...q }) => withTenant(ctx, (tx) => repo.list(tx, ctx, { ...q, filters: status ? { status } : {} })),
  get: (ctx, id) => withTenant(ctx, async (tx) => {
    const s = await repo.findById(tx, ctx, id);
    if (!s) throw new NotFoundError('Staff member');
    return { data: { ...s, openEntry: await repo.openEntry(tx, ctx, id) } };
  }),
  create: (ctx, input) => withTenant(ctx, async (tx) => {
    const s = await repo.create(tx, ctx, { ...input, hiredAt: input.hiredAt ? new Date(input.hiredAt) : null });
    await writeAudit(tx, ctx, 'staff.created', { entity: 'staff', entityId: s.id, after: { name: s.name, position: s.position } });
    return { data: s };
  }),
  update: (ctx, id, input) => withTenant(ctx, async (tx) => {
    const s = await repo.findById(tx, ctx, id);
    if (!s) throw new NotFoundError('Staff member');
    const out = await repo.update(tx, ctx, id, { ...input, ...(input.hiredAt ? { hiredAt: new Date(input.hiredAt) } : {}) });
    await writeAudit(tx, ctx, 'staff.updated', { entity: 'staff', entityId: id, before: { hourlyRateCents: s.hourlyRateCents, status: s.status }, after: input });
    return { data: out };
  }),

  // ── time clock ──
  status: (ctx) => withTenant(ctx, async (tx) => {
    const s = await repo.byUser(tx, ctx, ctx.userId);
    return { data: { staff: s, openEntry: s ? await repo.openEntry(tx, ctx, s.id) : null } };
  }),
  clockIn: (ctx, { staffId, note }) => withTenant(ctx, async (tx) => {
    const s = await targetStaff(tx, ctx, staffId, P.time);
    if (s.status !== 'active') throw new BusinessRuleError('This staff member is inactive.', 'STAFF_INACTIVE');
    if (await repo.openEntry(tx, ctx, s.id)) throw new ConflictError('Already clocked in.', 'ALREADY_CLOCKED_IN');
    return { data: await repo.createEntry(tx, ctx, { staffId: s.id, clockInAt: new Date(), note }) };
  }),
  clockOut: (ctx, { staffId, note, tipsDeclaredCents }) => withTenant(ctx, async (tx) => {
    const s = await targetStaff(tx, ctx, staffId, P.time);
    const e = await repo.openEntry(tx, ctx, s.id);
    if (!e) throw new BusinessRuleError('Not clocked in.', 'NOT_CLOCKED_IN');
    const now = new Date();
    const extraBreak = e.breakStartedAt ? minutesBetween(e.breakStartedAt, now) : 0;
    const out = await repo.updateEntry(tx, ctx, e.id, { clockOutAt: now, breakStartedAt: null, breakMinutes: e.breakMinutes + extraBreak, note: note ?? e.note, tipsDeclaredCents: tipsDeclaredCents ?? e.tipsDeclaredCents });
    return { data: { ...out, workedMinutes: worked(out) } };
  }),
  breakToggle: (ctx, { staffId }) => withTenant(ctx, async (tx) => {
    const s = await targetStaff(tx, ctx, staffId, P.time);
    const e = await repo.openEntry(tx, ctx, s.id);
    if (!e) throw new BusinessRuleError('Not clocked in.', 'NOT_CLOCKED_IN');
    const data = e.breakStartedAt ? { breakStartedAt: null, breakMinutes: e.breakMinutes + minutesBetween(e.breakStartedAt, new Date()) } : { breakStartedAt: new Date() };
    return { data: await repo.updateEntry(tx, ctx, e.id, data) };
  }),
  entries: (ctx, { from, to, staffId }) => withTenant(ctx, async (tx) => {
    const { start, end } = dayRange(from, to, ctx.timezone);
    return { data: (await repo.entries(tx, ctx, start, end, staffId)).map((e) => ({ ...e, workedMinutes: worked(e) })) };
  }),
  updateEntry: (ctx, id, { reason, ...input }) => withTenant(ctx, async (tx) => {
    const e = await repo.entry(tx, ctx, id);
    if (!e) throw new NotFoundError('Time entry');
    const data = { ...input, ...(input.clockInAt ? { clockInAt: new Date(input.clockInAt) } : {}), ...(input.clockOutAt ? { clockOutAt: new Date(input.clockOutAt) } : {}) };
    if ((data.clockOutAt || e.clockOutAt) && (data.clockOutAt || e.clockOutAt) <= (data.clockInAt || e.clockInAt)) throw new BusinessRuleError('Clock-out must be after clock-in.', 'BAD_TIMES');
    const out = await repo.updateEntry(tx, ctx, id, data);
    await writeAudit(tx, ctx, 'time.entry.edited', { entity: 'time_entry', entityId: id, before: { clockInAt: e.clockInAt, clockOutAt: e.clockOutAt, breakMinutes: e.breakMinutes }, after: input, meta: { reason } });
    return { data: out };
  }),
  /** Timesheet: hours, labor cost and sales per staff member for the range. */
  timesheet: (ctx, { from, to }) => withTenant(ctx, async (tx) => {
    const { start, end } = dayRange(from, to, ctx.timezone);
    const staff = await repo.findAll(tx, ctx);
    const entries = await repo.entries(tx, ctx, start, end);
    const sales = new Map((await repo.serverSales(tx, ctx, start, end)).map((r) => [r.userId, r]));
    const rows = staff.map((s) => {
      const mine = entries.filter((e) => e.staffId === s.id);
      const minutes = mine.reduce((t, e) => t + worked(e), 0);
      const sale = s.userId ? sales.get(s.userId) : null;
      return { staffId: s.id, name: s.name, position: s.position, entries: mine.length, minutes, hours: Math.round((minutes / 60) * 100) / 100, laborCostCents: Math.round((minutes / 60) * s.hourlyRateCents), tipsDeclaredCents: mine.reduce((t, e) => t + e.tipsDeclaredCents, 0), orders: sale?.orders ?? 0, salesCents: Number(sale?.salesCents ?? 0) };
    });
    return { data: { rows, totals: { minutes: rows.reduce((t, r) => t + r.minutes, 0), laborCostCents: rows.reduce((t, r) => t + r.laborCostCents, 0) } } };
  }),

  // ── shifts ──
  shifts: (ctx, { from, to, staffId }) => withTenant(ctx, async (tx) => {
    const { start, end } = dayRange(from, to, ctx.timezone);
    return { data: await repo.shifts(tx, ctx, start, end, staffId) };
  }),
  createShift: (ctx, input) => withTenant(ctx, async (tx) => {
    if (!(await repo.findById(tx, ctx, input.staffId))) throw new NotFoundError('Staff member');
    const startsAt = new Date(input.startsAt); const endsAt = new Date(input.endsAt);
    if (await repo.overlapping(tx, ctx, input.staffId, startsAt, endsAt)) throw new ConflictError('This overlaps another shift for the same person.', 'SHIFT_OVERLAP');
    return { data: await repo.createShift(tx, ctx, { ...input, startsAt, endsAt }) };
  }),
  updateShift: (ctx, id, input) => withTenant(ctx, async (tx) => {
    const s = await repo.shift(tx, ctx, id);
    if (!s) throw new NotFoundError('Shift');
    const startsAt = input.startsAt ? new Date(input.startsAt) : s.startsAt; const endsAt = input.endsAt ? new Date(input.endsAt) : s.endsAt;
    if (endsAt <= startsAt) throw new BusinessRuleError('Shift must end after it starts.', 'BAD_TIMES');
    if (input.status !== 'cancelled' && await repo.overlapping(tx, ctx, s.staffId, startsAt, endsAt, id)) throw new ConflictError('This overlaps another shift for the same person.', 'SHIFT_OVERLAP');
    return { data: await repo.updateShift(tx, ctx, id, { ...input, startsAt, endsAt }) };
  }),

  // ── leave ──
  leaves: (ctx, q) => withTenant(ctx, async (tx) => {
    if (!can(ctx, P.leaveApprove)) { const me = await repo.byUser(tx, ctx, ctx.userId); return { data: me ? await repo.leaves(tx, ctx, { ...q, staffId: me.id }) : [] }; }
    return { data: await repo.leaves(tx, ctx, q) };
  }),
  requestLeave: (ctx, { staffId, ...input }) => withTenant(ctx, async (tx) => {
    const s = await targetStaff(tx, ctx, staffId, P.leaveApprove);
    return { data: await repo.createLeave(tx, ctx, { ...input, staffId: s.id, startsOn: new Date(input.startsOn), endsOn: new Date(input.endsOn) }) };
  }),
  decideLeave: (ctx, id, { decision }) => withTenant(ctx, async (tx) => {
    const l = await repo.leave(tx, ctx, id);
    if (!l) throw new NotFoundError('Leave request');
    if (l.status !== 'pending') throw new BusinessRuleError('Already decided.', 'LEAVE_DECIDED');
    const me = await repo.byUser(tx, ctx, ctx.userId);
    if (me && me.id === l.staffId) throw new ForbiddenError('You cannot approve your own leave.', 'SELF_APPROVAL');
    const out = await repo.updateLeave(tx, ctx, id, { status: decision, decidedById: ctx.userId, decidedAt: new Date() });
    await writeAudit(tx, ctx, `leave.${decision}`, { entity: 'leave_request', entityId: id });
    return { data: out };
  }),
};
