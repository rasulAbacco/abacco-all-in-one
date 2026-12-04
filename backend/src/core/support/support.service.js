import { withSystem } from '../../shared/db/transaction.js';
import { NotFoundError } from '../../shared/errors/index.js';

/**
 * Customer side of Abacco support and announcements. Platform tables are read without tenant RLS,
 * so every query here is filtered by the caller's own accountId from the auth context.
 */
export const supportService = {
  announcements: (ctx) => withSystem(async (tx) => {
    const now = new Date();
    const rows = await tx.announcement.findMany({ where: { isActive: true, startsAt: { lte: now }, OR: [{ endsAt: null }, { endsAt: { gte: now } }] }, orderBy: { startsAt: 'desc' }, take: 20 });
    return { data: rows.filter((a) => {
      const au = a.audience || {};
      return (!au.engines?.length || au.engines.includes(ctx.engine)) && (!au.businessTypes?.length || au.businessTypes.includes(ctx.businessType)) && (!au.accountIds?.length || au.accountIds.includes(ctx.accountId));
    }).map(({ id, title, body, level, startsAt, endsAt }) => ({ id, title, body, level, startsAt, endsAt })) };
  }),
  tickets: (ctx) => withSystem(async (tx) => ({ data: await tx.supportTicket.findMany({ where: { accountId: ctx.accountId }, orderBy: { updatedAt: 'desc' }, take: 100 }) })),
  ticket: (ctx, id) => withSystem(async (tx) => {
    const t = await tx.supportTicket.findFirst({ where: { id, accountId: ctx.accountId }, include: { messages: { orderBy: { createdAt: 'asc' } } } });
    if (!t) throw new NotFoundError('Ticket');
    return { data: t };
  }),
  open: (ctx, { subject, body, priority }) => withSystem(async (tx) => {
    await tx.$executeRaw`SELECT pg_advisory_xact_lock(424202)`;
    const n = await tx.supportTicket.count();
    const t = await tx.supportTicket.create({ data: { number: `T-${String(n + 1).padStart(6, '0')}`, accountId: ctx.accountId, businessId: ctx.businessId, subject, priority, openedById: ctx.userId, messages: { create: { authorType: 'customer', authorId: ctx.userId, body } } } });
    return { data: t };
  }),
  reply: (ctx, id, { body }) => withSystem(async (tx) => {
    const t = await tx.supportTicket.findFirst({ where: { id, accountId: ctx.accountId } });
    if (!t) throw new NotFoundError('Ticket');
    const m = await tx.supportMessage.create({ data: { ticketId: id, authorType: 'customer', authorId: ctx.userId, body } });
    await tx.supportTicket.update({ where: { id }, data: { status: ['resolved', 'closed'].includes(t.status) ? 'open' : 'pending_abacco' } });
    return { data: m };
  }),
};
