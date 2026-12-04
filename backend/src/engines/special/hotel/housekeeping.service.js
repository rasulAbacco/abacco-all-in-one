import { withTenant } from '../../../shared/db/transaction.js';
import { BusinessRuleError, NotFoundError } from '../../../shared/errors/index.js';
import { getRoom } from './rooms.service.js';

const FLOW = { pending: ['in_progress', 'cancelled'], in_progress: ['done', 'pending'], done: [], cancelled: [] };

export async function createHousekeepingTask(tx, ctx, { roomId, kind = 'clean', notes, assignedToId }) {
  const open = await tx.hotelHousekeepingTask.findFirst({ where: { businessId: ctx.businessId, roomId, kind, status: { in: ['pending', 'in_progress'] } } });
  if (open) return open;
  return tx.hotelHousekeepingTask.create({ data: { accountId: ctx.accountId, businessId: ctx.businessId, roomId, kind, notes, assignedToId } });
}

export const housekeepingService = {
  list: (ctx, { status, mine }) => withTenant(ctx, async (tx) => {
    const tasks = await tx.hotelHousekeepingTask.findMany({ where: { businessId: ctx.businessId, ...(status ? { status } : { status: { in: ['pending', 'in_progress'] } }), ...(mine ? { assignedToId: ctx.userId } : {}) }, orderBy: { createdAt: 'asc' }, take: 300 });
    const rooms = new Map((await tx.hotelRoom.findMany({ where: { businessId: ctx.businessId, id: { in: tasks.map((t) => t.roomId) } }, select: { id: true, number: true, status: true } })).map((r) => [r.id, r]));
    return { data: tasks.map((t) => ({ ...t, room: rooms.get(t.roomId) || null })) };
  }),
  create: (ctx, input) => withTenant(ctx, async (tx) => {
    await getRoom(tx, ctx, input.roomId);
    return { data: await createHousekeepingTask(tx, ctx, input) };
  }),
  /** Completing a clean makes a dirty room VACANT_CLEAN; completing an inspection makes it INSPECTED. */
  update: (ctx, id, { status, assignedToId, notes }) => withTenant(ctx, async (tx) => {
    const t = await tx.hotelHousekeepingTask.findFirst({ where: { id, businessId: ctx.businessId } });
    if (!t) throw new NotFoundError('Housekeeping task');
    if (status && status !== t.status && !FLOW[t.status].includes(status)) throw new BusinessRuleError(`Cannot move a ${t.status} task to ${status}.`, 'BAD_TASK_TRANSITION');
    const out = await tx.hotelHousekeepingTask.update({ where: { id }, data: { ...(status ? { status } : {}), ...(assignedToId !== undefined ? { assignedToId } : {}), ...(notes !== undefined ? { notes } : {}), ...(status === 'done' ? { completedAt: new Date() } : {}) } });
    if (status === 'done') {
      const room = await getRoom(tx, ctx, t.roomId, true);
      const next = t.kind === 'inspect' ? 'INSPECTED' : 'VACANT_CLEAN';
      if (['VACANT_DIRTY', 'VACANT_CLEAN', 'OUT_OF_ORDER'].includes(room.status)) await tx.hotelRoom.update({ where: { id: room.id }, data: { status: next } });
    }
    return { data: out };
  }),
};
