import { withTenant } from '../../../shared/db/transaction.js';
import { BusinessRuleError, ConflictError, NotFoundError } from '../../../shared/errors/index.js';
import { emitEvent } from '../../../shared/events/outbox.js';
import { dayRange } from '../../../shared/utils/dates.js';
import { writeAudit } from '../../../core/audit/audit.service.js';
import { seatPartyTx } from '../tables/tables.service.js';
import { reservationsRepository as repo } from './reservations.repository.js';

const FLOW = { BOOKED: ['CONFIRMED', 'SEATED', 'CANCELLED', 'NO_SHOW'], CONFIRMED: ['SEATED', 'CANCELLED', 'NO_SHOW'], SEATED: ['COMPLETED'], COMPLETED: [], CANCELLED: [], NO_SHOW: [] };
const DEPOSIT_FLOW = { NONE: ['REQUESTED', 'PAID'], REQUESTED: ['PAID', 'NONE'], PAID: ['APPLIED', 'REFUNDED', 'FORFEITED'], APPLIED: [], REFUNDED: [], FORFEITED: [] };
const endOf = (r) => new Date(new Date(r.reservedFor).getTime() + r.durationMin * 60000);

async function clashFor(tx, ctx, { tableId, reservedFor, durationMin }, exceptId) {
  if (!tableId) return null;
  const start = new Date(reservedFor); const end = new Date(start.getTime() + durationMin * 60000);
  const others = await repo.overlapping(tx, ctx, { tableIds: [tableId], start, end, exceptId });
  return others.find((o) => endOf(o) > start) || null;
}

async function assertNoClash(tx, ctx, input, exceptId) {
  const clash = await clashFor(tx, ctx, input, exceptId);
  if (clash) throw new ConflictError(`That table is booked for ${clash.guestName} at that time.`, 'RESERVATION_CLASH', { reservationId: clash.id });
}

async function assertTableFits(tx, ctx, tableId, partySize) {
  if (!tableId) return;
  const t = await repo.table(tx, ctx, tableId);
  if (!t) throw new NotFoundError('Table');
  if (t.capacity < partySize) throw new BusinessRuleError(`${t.name} seats ${t.capacity}.`, 'TABLE_TOO_SMALL');
}

export const reservationsService = {
  list: (ctx, { date, to, status }) => withTenant(ctx, async (tx) => {
    const { start, end } = dayRange(date, to || date, ctx.timezone);
    return { data: await repo.list(tx, ctx, { start, end, statuses: status ? status.split(',') : null }) };
  }),
  get: (ctx, id) => withTenant(ctx, async (tx) => {
    const r = await repo.get(tx, ctx, id);
    if (!r) throw new NotFoundError('Reservation');
    return { data: r };
  }),
  create: (ctx, input) => withTenant(ctx, async (tx) => {
    if (new Date(input.reservedFor) < new Date(Date.now() - 3600000)) throw new BusinessRuleError('That time is in the past.', 'PAST_TIME');
    await assertTableFits(tx, ctx, input.tableId, input.partySize);
    await assertNoClash(tx, ctx, input);
    const r = await repo.create(tx, ctx, { ...input, reservedFor: new Date(input.reservedFor), depositStatus: input.depositCents > 0 ? 'REQUESTED' : 'NONE' });
    await emitEvent(tx, ctx, 'reservation.created', { reservationId: r.id, reservedFor: r.reservedFor });
    return { data: r };
  }),
  update: (ctx, id, input) => withTenant(ctx, async (tx) => {
    const r = await repo.get(tx, ctx, id);
    if (!r) throw new NotFoundError('Reservation');
    if (!['BOOKED', 'CONFIRMED'].includes(r.status)) throw new BusinessRuleError('Only upcoming reservations can be changed.', 'RESERVATION_LOCKED');
    const next = { tableId: input.tableId !== undefined ? input.tableId : r.tableId, reservedFor: input.reservedFor ?? r.reservedFor, durationMin: input.durationMin ?? r.durationMin };
    await assertTableFits(tx, ctx, next.tableId, input.partySize ?? r.partySize);
    await assertNoClash(tx, ctx, next, id);
    const out = await repo.update(tx, ctx, id, { ...input, ...(input.reservedFor ? { reservedFor: new Date(input.reservedFor) } : {}) });
    await emitEvent(tx, ctx, 'reservation.updated', { reservationId: id, status: out.status });
    return { data: out };
  }),
  /** Status changes. SEATED opens a dine-in bill on the assigned (or given) table; a paid deposit is noted on the bill. */
  setStatus: (ctx, id, { status, tableId }) => withTenant(ctx, async (tx) => {
    const r = await repo.get(tx, ctx, id);
    if (!r) throw new NotFoundError('Reservation');
    if (!FLOW[r.status].includes(status)) throw new BusinessRuleError(`Cannot move from ${r.status} to ${status}.`, 'BAD_RESERVATION_TRANSITION');
    let orderId = r.orderId;
    const table = tableId || r.tableId;
    if (status === 'SEATED') {
      if (!table) throw new BusinessRuleError('Assign a table before seating.', 'TABLE_REQUIRED');
      await assertTableFits(tx, ctx, table, r.partySize);
      const order = await seatPartyTx(tx, ctx, table, { guests: r.partySize, customerId: r.customerId, customerName: r.guestName, customerPhone: r.phone, notes: r.notes, meta: { reservationId: r.id, ...(r.depositStatus === 'PAID' ? { reservationDepositCents: Number(r.depositCents) } : {}) } });
      orderId = order.id;
    }
    const out = await repo.update(tx, ctx, id, { status, orderId, ...(table !== r.tableId ? { tableId: table } : {}) });
    if (status === 'NO_SHOW' && r.depositStatus === 'PAID') await writeAudit(tx, ctx, 'reservation.no_show.deposit_held', { entity: 'reservation', entityId: id, meta: { depositCents: Number(r.depositCents) } });
    await emitEvent(tx, ctx, 'reservation.updated', { reservationId: id, status });
    return { data: out };
  }),
  /** Deposit tracking (taken by card/link outside the bill): requested → paid → applied / refunded / forfeited. */
  setDeposit: (ctx, id, { status, amountCents, reference }) => withTenant(ctx, async (tx) => {
    const r = await repo.get(tx, ctx, id);
    if (!r) throw new NotFoundError('Reservation');
    if (!DEPOSIT_FLOW[r.depositStatus]?.includes(status)) throw new BusinessRuleError(`Deposit cannot move from ${r.depositStatus.toLowerCase()} to ${status.toLowerCase()}.`, 'BAD_DEPOSIT_TRANSITION');
    const amount = amountCents ?? Number(r.depositCents);
    if (['PAID', 'REQUESTED'].includes(status) && amount <= 0) throw new BusinessRuleError('Enter the deposit amount.', 'DEPOSIT_AMOUNT_REQUIRED');
    if (status === 'FORFEITED' && r.status !== 'NO_SHOW' && r.status !== 'CANCELLED') throw new BusinessRuleError('A deposit can only be kept for a no-show or late cancellation.', 'DEPOSIT_NOT_FORFEITABLE');
    const out = await repo.update(tx, ctx, id, { depositStatus: status, depositCents: amount, ...(reference ? { depositRef: reference } : {}) });
    await writeAudit(tx, ctx, 'reservation.deposit.updated', { entity: 'reservation', entityId: id, before: { status: r.depositStatus, amountCents: Number(r.depositCents) }, after: { status, amountCents: amount, reference } });
    return { data: out };
  }),
  /** Free tables that fit the party for the requested time (smallest first). */
  suggestTables: (ctx, { reservedFor, partySize, durationMin, excludeId }) => withTenant(ctx, async (tx) => {
    const start = new Date(reservedFor); const end = new Date(start.getTime() + durationMin * 60000);
    const tables = (await repo.tables(tx, ctx)).filter((t) => t.capacity >= partySize);
    const booked = await repo.overlapping(tx, ctx, { tableIds: tables.map((t) => t.id), start, end, exceptId: excludeId });
    const busy = new Set(booked.filter((o) => endOf(o) > start).map((o) => o.tableId));
    const soon = start.getTime() - Date.now() < 2 * 3600000;
    return { data: tables.filter((t) => !busy.has(t.id) && !(soon && t.currentOrderId)).map((t) => ({ ...t, spareSeats: t.capacity - partySize })) };
  }),
};
