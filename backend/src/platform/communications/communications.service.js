import { withSystem } from '../../shared/db/transaction.js';
import { NotFoundError } from '../../shared/errors/index.js';
import { cursorArgs, paginate } from '../../shared/utils/pagination.js';
import { platformAudit } from '../shared/platformAudit.js';

/** Announcements (shown in tenant apps) and support tickets (platform side). */
export const communicationsService = {
  announcements: () => withSystem(async (tx) => ({ data: await tx.announcement.findMany({ orderBy: { createdAt: 'desc' }, take: 200 }) })),
  createAnnouncement: (req, input) => withSystem(async (tx) => {
    const a = await tx.announcement.create({ data: { ...input, startsAt: input.startsAt ? new Date(input.startsAt) : new Date(), endsAt: input.endsAt ? new Date(input.endsAt) : null, createdById: req.admin.id } });
    await platformAudit(tx, req, 'announcement.created', { targetType: 'announcement', targetId: a.id, details: { title: a.title, audience: a.audience } });
    return { data: a };
  }),
  updateAnnouncement: (req, id, input) => withSystem(async (tx) => {
    if (!(await tx.announcement.findUnique({ where: { id } }))) throw new NotFoundError('Announcement');
    const a = await tx.announcement.update({ where: { id }, data: { ...input, ...(input.startsAt ? { startsAt: new Date(input.startsAt) } : {}), ...(input.endsAt ? { endsAt: new Date(input.endsAt) } : {}) } });
    await platformAudit(tx, req, 'announcement.updated', { targetType: 'announcement', targetId: id, details: input });
    return { data: a };
  }),
  tickets: ({ limit, cursor, status, priority, accountId, q }) => withSystem(async (tx) => {
    const rows = await tx.supportTicket.findMany({ where: { ...(status ? { status } : {}), ...(priority ? { priority } : {}), ...(accountId ? { accountId } : {}), ...(q ? { subject: { contains: q, mode: 'insensitive' } } : {}) }, orderBy: [{ updatedAt: 'desc' }, { id: 'desc' }], ...cursorArgs({ limit, cursor }) });
    const page = paginate(rows, limit);
    const accounts = await tx.account.findMany({ where: { id: { in: page.data.map((t) => t.accountId) } }, select: { id: true, name: true } });
    return { ...page, data: page.data.map((t) => ({ ...t, account: accounts.find((a) => a.id === t.accountId) })) };
  }),
  ticket: (id) => withSystem(async (tx) => {
    const t = await tx.supportTicket.findUnique({ where: { id }, include: { messages: { orderBy: { createdAt: 'asc' } } } });
    if (!t) throw new NotFoundError('Ticket');
    return { data: { ...t, account: await tx.account.findUnique({ where: { id: t.accountId }, select: { id: true, name: true, email: true, status: true } }) } };
  }),
  reply: (req, id, { body, status }) => withSystem(async (tx) => {
    const t = await tx.supportTicket.findUnique({ where: { id } });
    if (!t) throw new NotFoundError('Ticket');
    const m = await tx.supportMessage.create({ data: { ticketId: id, authorType: 'platform', authorId: req.admin.id, body } });
    await tx.supportTicket.update({ where: { id }, data: { status: status || (t.status === 'open' ? 'pending_customer' : t.status), assignedToId: t.assignedToId || req.admin.id } });
    if (t.businessId) await tx.notification.create({ data: { accountId: t.accountId, businessId: t.businessId, userId: t.openedById, type: 'support.reply', title: `Abacco support replied: ${t.subject}`, body: body.slice(0, 200), data: { ticketId: id }, channel: 'in_app', status: 'sent' } });
    return { data: m };
  }),
  updateTicket: (req, id, input) => withSystem(async (tx) => {
    if (!(await tx.supportTicket.findUnique({ where: { id } }))) throw new NotFoundError('Ticket');
    const t = await tx.supportTicket.update({ where: { id }, data: input });
    await platformAudit(tx, req, 'ticket.updated', { targetType: 'ticket', targetId: id, accountId: t.accountId, details: input });
    return { data: t };
  }),
};
