import { withTenant } from '../../../shared/db/transaction.js';
import { BusinessRuleError, NotFoundError } from '../../../shared/errors/index.js';
import { emitEvent } from '../../../shared/events/outbox.js';
import { dayRange } from '../../../shared/utils/dates.js';
import { notificationsService } from '../../../core/notifications/notifications.service.js';
import { seatPartyTx } from '../tables/tables.service.js';
import { waitlistRepository as repo } from './waitlist.repository.js';

const OPEN = ['WAITING', 'NOTIFIED'];
const decorate = (e, i) => ({ ...e, position: i + 1, waitedMinutes: Math.floor((Date.now() - new Date(e.createdAt).getTime()) / 60000) });

/** Walk-in waitlist: add → notify ("your table is ready") → seat on a table (opens the bill) or mark left. */
export const waitlistService = {
  list: (ctx, { view }) => withTenant(ctx, async (tx) => {
    if (view === 'today') {
      const { start, end } = dayRange(null, null, ctx.timezone);
      return { data: (await repo.list(tx, ctx, { createdAt: { gte: start, lt: end } })).map(decorate) };
    }
    return { data: (await repo.list(tx, ctx, { status: { in: OPEN } })).map(decorate) };
  }),
  add: (ctx, input) => withTenant(ctx, async (tx) => {
    const e = await repo.create(tx, ctx, input);
    await emitEvent(tx, ctx, 'waitlist.updated', { entryId: e.id, status: e.status });
    return { data: e };
  }),
  update: (ctx, id, input) => withTenant(ctx, async (tx) => {
    const e = await repo.get(tx, ctx, id);
    if (!e) throw new NotFoundError('Waitlist entry');
    if (!OPEN.includes(e.status)) throw new BusinessRuleError('This guest is no longer waiting.', 'WAITLIST_CLOSED');
    const out = await repo.update(tx, ctx, id, input);
    await emitEvent(tx, ctx, 'waitlist.updated', { entryId: id, status: out.status });
    return { data: out };
  }),
  /** Notified = the guest was told their table is ready (SMS goes through the notifications adapter when a phone is on file). */
  setStatus: async (ctx, id, { status }) => {
    const out = await withTenant(ctx, async (tx) => {
      const e = await repo.get(tx, ctx, id);
      if (!e) throw new NotFoundError('Waitlist entry');
      if (!OPEN.includes(e.status)) throw new BusinessRuleError('This guest is no longer waiting.', 'WAITLIST_CLOSED');
      const row = await repo.update(tx, ctx, id, { status, ...(status === 'NOTIFIED' ? { notifiedAt: new Date() } : {}) });
      await emitEvent(tx, ctx, 'waitlist.updated', { entryId: id, status });
      return row;
    });
    // Text the guest after the commit (SMS provider failures never undo the status change).
    let sms = null;
    if (status === 'NOTIFIED' && out.phone) sms = await notificationsService.sendSms({ to: out.phone, body: `Hi ${out.guestName}, your table at ${ctx.businessName || 'the restaurant'} is ready. Please see the host.` });
    return { data: { ...out, smsSent: !!sms && !sms.error } };
  },
  seat: (ctx, id, { tableId }) => withTenant(ctx, async (tx) => {
    const e = await repo.get(tx, ctx, id);
    if (!e) throw new NotFoundError('Waitlist entry');
    if (!OPEN.includes(e.status)) throw new BusinessRuleError('This guest is no longer waiting.', 'WAITLIST_CLOSED');
    const t = await repo.table(tx, ctx, tableId);
    if (!t) throw new NotFoundError('Table');
    if (t.capacity < e.partySize) throw new BusinessRuleError(`${t.name} seats ${t.capacity}.`, 'TABLE_TOO_SMALL');
    const order = await seatPartyTx(tx, ctx, tableId, { guests: e.partySize, customerName: e.guestName, customerPhone: e.phone, notes: e.notes, meta: { waitlistId: e.id } });
    const out = await repo.update(tx, ctx, id, { status: 'SEATED', seatedAt: new Date(), tableId, orderId: order.id });
    await emitEvent(tx, ctx, 'waitlist.updated', { entryId: id, status: 'SEATED' });
    return { data: { entry: out, order } };
  }),
};
