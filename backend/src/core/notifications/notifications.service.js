import { withTenant } from '../../shared/db/transaction.js';
import { logger } from '../../shared/logger/index.js';
import { notificationsRepository as repo } from './notifications.repository.js';
import { sendMailRaw, sendSmsRaw } from './adapters.js';

export const notificationsService = {
  /** In-app notification inside an existing tenant transaction (e.g. stock.low). */
  notify: (tx, ctx, { userId = null, type, title, body, data = {} }) => repo.create(tx, { accountId: ctx.accountId, businessId: ctx.businessId, userId, type, title, body, data, channel: 'in_app', status: 'sent' }),
  async sendEmail(msg) {
    try { return await sendMailRaw(msg); } catch (err) { logger.warn({ err: err.message }, 'email send failed'); return { error: true }; }
  },
  async sendSms(msg) {
    try { return await sendSmsRaw(msg); } catch (err) { logger.warn({ err: err.message }, 'sms send failed'); return { error: true }; }
  },
  list: (ctx, q) => withTenant(ctx, (tx) => repo.listForUser(tx, ctx, q)),
  unreadCount: async (ctx) => ({ data: { count: await withTenant(ctx, (tx) => repo.unreadCount(tx, ctx)) } }),
  markRead: async (ctx, ids) => { await withTenant(ctx, (tx) => (ids?.length ? repo.markRead(tx, ctx, ids) : repo.markAllRead(tx, ctx))); return { data: { ok: true } }; },
};
