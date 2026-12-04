import { withTenant } from '../../../shared/db/transaction.js';
import { BusinessRuleError, NotFoundError } from '../../../shared/errors/index.js';
import { nextNumber } from '../../../shared/utils/numbers.js';
import { writeAudit } from '../../../core/audit/audit.service.js';
import { requirePermissionOrOverride } from '../../../core/roles-permissions/overrides.service.js';
import { createOrderTx } from '../../../core/orders/orders.service.js';
import { emitEvent } from '../../../shared/events/outbox.js';
import { addDays, asDate, businessToday, nightsBetween, ymd } from './hotel.dates.js';
import { getRoom } from './rooms.service.js';
import { folioForReservation, postRoomNights } from './folios.service.js';
import { createHousekeepingTask } from './housekeeping.service.js';

const ACTIVE = ['CONFIRMED', 'CHECKED_IN'];
const READY_ROOM = ['VACANT_CLEAN', 'INSPECTED'];

/** Serialises bookings per room type so two desks cannot sell the last room twice. */
const lockType = (tx, roomTypeId) => tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtext(${`hotel:${roomTypeId}`}))`;

const overlapping = (ctx, arrival, departure, extra = {}) => ({ businessId: ctx.businessId, status: { in: ACTIVE }, arrival: { lt: asDate(departure) }, departure: { gt: asDate(arrival) }, ...extra });

async function availabilityFor(tx, ctx, roomTypeId, arrival, departure, excludeId) {
  const rooms = await tx.hotelRoom.count({ where: { businessId: ctx.businessId, roomTypeId, isActive: true, status: { not: 'OUT_OF_ORDER' } } });
  const booked = await tx.hotelReservation.count({ where: overlapping(ctx, arrival, departure, { roomTypeId, ...(excludeId ? { id: { not: excludeId } } : {}) }) });
  return { rooms, booked, available: Math.max(0, rooms - booked) };
}

async function getReservation(tx, ctx, id) {
  const rows = await tx.$queryRaw`SELECT id FROM special.hotel_reservations WHERE id = ${id}::uuid AND business_id = ${ctx.businessId}::uuid FOR UPDATE`;
  if (!rows.length) throw new NotFoundError('Reservation');
  return tx.hotelReservation.findUnique({ where: { id } });
}

function assertDates(arrival, departure) {
  if (nightsBetween(arrival, departure) < 1) throw new BusinessRuleError('Departure must be after arrival.', 'BAD_DATES');
  if (nightsBetween(arrival, departure) > 90) throw new BusinessRuleError('Stays longer than 90 nights need a long-stay contract.', 'STAY_TOO_LONG');
}

export const reservationsService = {
  availability: (ctx, { arrival, departure }) => withTenant(ctx, async (tx) => {
    assertDates(arrival, departure);
    const types = await tx.hotelRoomType.findMany({ where: { businessId: ctx.businessId, isActive: true }, orderBy: { baseRateCents: 'asc' } });
    const out = [];
    for (const t of types) out.push({ roomTypeId: t.id, name: t.name, rateCents: t.baseRateCents, maxOccupancy: t.maxOccupancy, nights: nightsBetween(arrival, departure), ...(await availabilityFor(tx, ctx, t.id, arrival, departure)) });
    return { data: out };
  }),
  list: (ctx, { date, status }) => withTenant(ctx, async (tx) => {
    const where = { businessId: ctx.businessId, ...(status ? { status } : {}) };
    if (date) Object.assign(where, { arrival: { lte: asDate(date) }, departure: { gte: asDate(date) } });
    return { data: await tx.hotelReservation.findMany({ where, orderBy: [{ arrival: 'asc' }, { createdAt: 'asc' }], take: 300 }) };
  }),
  get: (ctx, id) => withTenant(ctx, async (tx) => {
    const r = await tx.hotelReservation.findFirst({ where: { id, businessId: ctx.businessId }, include: { folio: { include: { lines: { orderBy: { createdAt: 'asc' } } } } } });
    if (!r) throw new NotFoundError('Reservation');
    return { data: r };
  }),
  /** Arrivals, in-house and departures for the front desk. */
  frontDesk: (ctx, { date }) => withTenant(ctx, async (tx) => {
    const day = asDate(date || businessToday(ctx));
    const [arrivals, departures, inHouse] = await Promise.all([
      tx.hotelReservation.findMany({ where: { businessId: ctx.businessId, status: 'CONFIRMED', arrival: day }, orderBy: { guestName: 'asc' } }),
      tx.hotelReservation.findMany({ where: { businessId: ctx.businessId, status: 'CHECKED_IN', departure: { lte: day } }, orderBy: { guestName: 'asc' } }),
      tx.hotelReservation.findMany({ where: { businessId: ctx.businessId, status: 'CHECKED_IN' }, orderBy: { guestName: 'asc' } }),
    ]);
    return { data: { date: ymd(day), arrivals, departures, inHouse } };
  }),
  create: (ctx, input) => withTenant(ctx, async (tx) => {
    const { roomTypeId, arrival, departure } = input;
    assertDates(arrival, departure);
    if (arrival < addDays(businessToday(ctx), -1)) throw new BusinessRuleError('Arrival cannot be in the past.', 'BAD_DATES');
    const type = await tx.hotelRoomType.findFirst({ where: { id: roomTypeId, businessId: ctx.businessId, isActive: true } });
    if (!type) throw new NotFoundError('Room type');
    if ((input.adults || 1) + (input.children || 0) > type.maxOccupancy) throw new BusinessRuleError(`${type.name} sleeps at most ${type.maxOccupancy}.`, 'OVER_OCCUPANCY');
    if (input.customerId && !(await tx.customer.findFirst({ where: { id: input.customerId, businessId: ctx.businessId } }))) throw new NotFoundError('Customer');
    await lockType(tx, roomTypeId);
    const avail = await availabilityFor(tx, ctx, roomTypeId, arrival, departure);
    if (avail.available < 1) throw new BusinessRuleError(`No ${type.name} rooms free for those dates.`, 'NO_AVAILABILITY', avail);
    let rateCents = input.rateCents ?? Number(type.baseRateCents);
    if (rateCents < Number(type.baseRateCents)) requirePermissionOrOverride(ctx, 'orders.price.override', { roomType: type.name, rateCents });
    const number = await nextNumber(tx, ctx.businessId, 'hotel_reservation', 'RSV');
    const r = await tx.hotelReservation.create({ data: { ...input, rateCents, arrival: asDate(arrival), departure: asDate(departure), roomId: null, number, accountId: ctx.accountId, businessId: ctx.businessId, createdById: ctx.userId } });
    await emitEvent(tx, ctx, 'hotel.reservation.created', { id: r.id, number });
    return { data: r };
  }),
  update: (ctx, id, input) => withTenant(ctx, async (tx) => {
    const r = await getReservation(tx, ctx, id);
    if (r.status !== 'CONFIRMED') throw new BusinessRuleError('Only confirmed (not yet arrived) reservations can be changed.', 'RESERVATION_LOCKED');
    const arrival = input.arrival || ymd(r.arrival);
    const departure = input.departure || ymd(r.departure);
    const roomTypeId = input.roomTypeId || r.roomTypeId;
    assertDates(arrival, departure);
    if (input.arrival || input.departure || input.roomTypeId) {
      await lockType(tx, roomTypeId);
      const avail = await availabilityFor(tx, ctx, roomTypeId, arrival, departure, id);
      if (avail.available < 1) throw new BusinessRuleError('No rooms free for the new dates.', 'NO_AVAILABILITY', avail);
    }
    return { data: await tx.hotelReservation.update({ where: { id }, data: { ...input, arrival: asDate(arrival), departure: asDate(departure), roomTypeId } }) };
  }),
  cancel: (ctx, id, { reason, noShow }) => withTenant(ctx, async (tx) => {
    const r = await getReservation(tx, ctx, id);
    if (r.status !== 'CONFIRMED') throw new BusinessRuleError(`A ${r.status} reservation cannot be cancelled.`, 'RESERVATION_LOCKED');
    const status = noShow ? 'NO_SHOW' : 'CANCELLED';
    const out = await tx.hotelReservation.update({ where: { id }, data: { status, notes: [r.notes, reason].filter(Boolean).join(' | ') || null } });
    await writeAudit(tx, ctx, `hotel.reservation.${status.toLowerCase()}`, { entity: 'hotel_reservation', entityId: id, after: { reason } });
    return { data: out };
  }),
  /** Check in: assigns a clean room of the booked type (or the one chosen), marks it occupied and opens the folio. */
  checkIn: (ctx, id, { roomId }) => withTenant(ctx, async (tx) => {
    const r = await getReservation(tx, ctx, id);
    if (r.status !== 'CONFIRMED') throw new BusinessRuleError(`A ${r.status} reservation cannot be checked in.`, 'RESERVATION_LOCKED');
    const today = businessToday(ctx);
    if (ymd(r.arrival) > today) throw new BusinessRuleError('This reservation arrives on a later date.', 'EARLY_ARRIVAL');
    let room;
    if (roomId || r.roomId) {
      room = await getRoom(tx, ctx, roomId || r.roomId, true);
      if (room.roomTypeId !== r.roomTypeId) throw new BusinessRuleError('That room is a different room type.', 'WRONG_ROOM_TYPE');
    } else {
      const free = await tx.hotelRoom.findFirst({ where: { businessId: ctx.businessId, roomTypeId: r.roomTypeId, isActive: true, status: { in: READY_ROOM } }, orderBy: [{ status: 'asc' }, { number: 'asc' }] });
      if (!free) throw new BusinessRuleError('No clean room of this type is ready yet.', 'NO_CLEAN_ROOM');
      room = await getRoom(tx, ctx, free.id, true);
    }
    if (!READY_ROOM.includes(room.status)) throw new BusinessRuleError(`Room ${room.number} is ${room.status}.`, 'ROOM_NOT_READY');
    await tx.hotelRoom.update({ where: { id: room.id }, data: { status: 'OCCUPIED' } });
    const out = await tx.hotelReservation.update({ where: { id }, data: { status: 'CHECKED_IN', roomId: room.id, checkedInAt: new Date() } });
    await tx.hotelFolio.create({ data: { accountId: ctx.accountId, businessId: ctx.businessId, reservationId: id } });
    await writeAudit(tx, ctx, 'hotel.checkin', { entity: 'hotel_reservation', entityId: id, after: { room: room.number } });
    await emitEvent(tx, ctx, 'hotel.checked_in', { id, room: room.number });
    return { data: { ...out, room: { id: room.id, number: room.number } } };
  }),
  /**
   * Check out: posts any unposted room nights (early check-out charges nights stayed, minimum one),
   * turns the folio into a core sale (one line per folio line) for payment at the till, frees the room
   * for housekeeping. The sale is then paid with the normal /orders/:id/payments endpoint.
   */
  checkOut: (ctx, id, { registerId }) => withTenant(ctx, async (tx) => {
    const r = await getReservation(tx, ctx, id);
    if (r.status !== 'CHECKED_IN') throw new BusinessRuleError('Only in-house guests can be checked out.', 'RESERVATION_LOCKED');
    let folio = await folioForReservation(tx, ctx, id);
    const today = businessToday(ctx);
    const end = [addDays(ymd(r.arrival), 1), today].sort().pop();
    await postRoomNights(tx, ctx, r, folio, ymd(r.arrival), end);
    folio = await folioForReservation(tx, ctx, id);
    const lines = folio.lines.filter((l) => Number(l.amountCents) !== 0).map((l) => ({ name: `${l.description}`.slice(0, 160), quantity: 1, priceOverrideCents: Number(l.amountCents), modifierIds: [] }));
    const positive = lines.filter((l) => l.priceOverrideCents > 0);
    const credits = lines.filter((l) => l.priceOverrideCents < 0).reduce((a, l) => a + l.priceOverrideCents, 0);
    // Folio amounts were authorised when posted (hotel.folio.post / .adjust), so the sale carries them as-is.
    // Credits (negative adjustments) become a bill discount; those were approved when posted too.
    const approved = ['orders.price.override', 'orders.discount.apply', 'orders.discount.override'].map((permission) => ({ permission, approverId: ctx.userId }));
    const saleCtx = { ...ctx, overrides: [...(ctx.overrides || []), ...approved] };
    const billDiscount = credits < 0 ? { type: 'amount', value: -credits, reason: 'Folio adjustments' } : null;
    const { order } = await createOrderTx(tx, saleCtx, { orderType: 'COUNTER', channel: 'pos', registerId, customerId: r.customerId, customerName: r.guestName, lines: positive, billDiscount, extraChargesCents: 0, meta: { hotelReservationId: id, reservationNumber: r.number, folioId: folio.id } });
    await tx.hotelFolio.update({ where: { id: folio.id }, data: { status: 'billed', orderId: order.id } });
    const out = await tx.hotelReservation.update({ where: { id }, data: { status: 'CHECKED_OUT', checkedOutAt: new Date() } });
    if (r.roomId) {
      await tx.hotelRoom.update({ where: { id: r.roomId }, data: { status: 'VACANT_DIRTY' } });
      await createHousekeepingTask(tx, ctx, { roomId: r.roomId, kind: 'clean', notes: `Check-out ${r.number}` });
    }
    await writeAudit(tx, ctx, 'hotel.checkout', { entity: 'hotel_reservation', entityId: id, after: { orderId: order.id, totalCents: order.totalCents } });
    await emitEvent(tx, ctx, 'hotel.checked_out', { id, orderId: order.id });
    return { data: { reservation: out, order } };
  }),
};
