import { withTenant } from '../../../shared/db/transaction.js';
import { BusinessRuleError, ConflictError, NotFoundError } from '../../../shared/errors/index.js';
import { writeAudit } from '../../../core/audit/audit.service.js';

export const ROOM_STATUSES = ['VACANT_CLEAN', 'VACANT_DIRTY', 'INSPECTED', 'OCCUPIED', 'OUT_OF_ORDER'];
/** Statuses front desk may set by hand. OCCUPIED is only set by check-in, and VACANT_* by check-out/housekeeping. */
const MANUAL = { VACANT_CLEAN: ['OUT_OF_ORDER', 'VACANT_DIRTY', 'INSPECTED'], VACANT_DIRTY: ['OUT_OF_ORDER', 'VACANT_CLEAN'], INSPECTED: ['OUT_OF_ORDER', 'VACANT_DIRTY'], OUT_OF_ORDER: ['VACANT_DIRTY', 'VACANT_CLEAN'], OCCUPIED: [] };

export async function getRoom(tx, ctx, id, lock = false) {
  if (lock) {
    const rows = await tx.$queryRaw`SELECT id FROM special.hotel_rooms WHERE id = ${id}::uuid AND business_id = ${ctx.businessId}::uuid FOR UPDATE`;
    if (!rows.length) throw new NotFoundError('Room');
  }
  const r = await tx.hotelRoom.findFirst({ where: { id, businessId: ctx.businessId }, include: { roomType: true } });
  if (!r) throw new NotFoundError('Room');
  return r;
}

export const roomsService = {
  types: (ctx) => withTenant(ctx, async (tx) => ({ data: await tx.hotelRoomType.findMany({ where: { businessId: ctx.businessId }, orderBy: { baseRateCents: 'asc' }, include: { _count: { select: { rooms: true } } } }) })),
  createType: (ctx, input) => withTenant(ctx, async (tx) => ({ data: await tx.hotelRoomType.create({ data: { ...input, accountId: ctx.accountId, businessId: ctx.businessId } }) })),
  updateType: (ctx, id, input) => withTenant(ctx, async (tx) => {
    if (!(await tx.hotelRoomType.findFirst({ where: { id, businessId: ctx.businessId } }))) throw new NotFoundError('Room type');
    return { data: await tx.hotelRoomType.update({ where: { id }, data: input }) };
  }),
  list: (ctx, { status, roomTypeId }) => withTenant(ctx, async (tx) => ({
    data: await tx.hotelRoom.findMany({ where: { businessId: ctx.businessId, isActive: true, ...(status ? { status } : {}), ...(roomTypeId ? { roomTypeId } : {}) }, include: { roomType: { select: { name: true, baseRateCents: true } } }, orderBy: [{ floor: 'asc' }, { number: 'asc' }] }),
  })),
  create: (ctx, input) => withTenant(ctx, async (tx) => {
    if (!(await tx.hotelRoomType.findFirst({ where: { id: input.roomTypeId, businessId: ctx.businessId } }))) throw new NotFoundError('Room type');
    if (await tx.hotelRoom.findFirst({ where: { businessId: ctx.businessId, number: input.number } })) throw new ConflictError(`Room ${input.number} already exists.`, 'ROOM_EXISTS');
    return { data: await tx.hotelRoom.create({ data: { ...input, accountId: ctx.accountId, businessId: ctx.businessId } }) };
  }),
  update: (ctx, id, input) => withTenant(ctx, async (tx) => {
    const room = await getRoom(tx, ctx, id, true);
    if (input.status && input.status !== room.status && !MANUAL[room.status].includes(input.status)) throw new BusinessRuleError(`Room ${room.number} cannot go from ${room.status} to ${input.status} by hand.`, 'BAD_ROOM_STATUS');
    if (input.isActive === false && room.status === 'OCCUPIED') throw new BusinessRuleError('Check the guest out first.', 'ROOM_OCCUPIED');
    const out = await tx.hotelRoom.update({ where: { id }, data: input });
    if (input.status) await writeAudit(tx, ctx, 'hotel.room.status', { entity: 'hotel_room', entityId: id, before: { status: room.status }, after: { status: input.status } });
    return { data: out };
  }),
  /** Room board: every room with its current status and in-house guest. */
  board: (ctx) => withTenant(ctx, async (tx) => {
    const rooms = await tx.hotelRoom.findMany({ where: { businessId: ctx.businessId, isActive: true }, include: { roomType: { select: { name: true } } }, orderBy: [{ floor: 'asc' }, { number: 'asc' }] });
    const inHouse = await tx.hotelReservation.findMany({ where: { businessId: ctx.businessId, status: 'CHECKED_IN' }, select: { id: true, number: true, roomId: true, guestName: true, departure: true } });
    const byRoom = new Map(inHouse.map((r) => [r.roomId, r]));
    const counts = Object.fromEntries(ROOM_STATUSES.map((s) => [s, rooms.filter((r) => r.status === s).length]));
    return { data: { counts, rooms: rooms.map((r) => ({ ...r, guest: byRoom.get(r.id) || null })) } };
  }),
};
