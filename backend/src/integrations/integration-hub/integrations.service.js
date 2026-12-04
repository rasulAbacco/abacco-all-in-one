import { env } from '../../shared/config/env.js';
import { withTenant } from '../../shared/db/transaction.js';
import { dayRange, todayIn } from '../../shared/utils/dates.js';
import { stripeBilling } from '../payments/paymentAdapter.js';
import { salesJournal } from '../accounting/salesJournal.js';

const host = (url) => { try { return new URL(url).host; } catch { return null; } };

/**
 * Integration Hub for one business: what is connected and how, never a secret (only "set / not set" and
 * non-secret names such as the bucket or the public picture address).
 */
export const integrationsService = {
  status: (ctx) => withTenant(ctx, async (tx) => {
    const [devices, channels] = await Promise.all([
      tx.device.count({ where: { businessId: ctx.businessId, isActive: true } }),
      tx.$queryRaw`SELECT COUNT(*)::int AS n FROM retail.retail_marketplace_channels WHERE business_id = ${ctx.businessId}::uuid AND is_active`.then((r) => r[0].n),
    ]);
    const r2 = env.STORAGE_DRIVER === 'r2';
    return {
      data: [
        { key: 'card', category: 'Payments', name: 'Card payments', state: 'manual', detail: 'Card sales are taken on your own card machine and recorded at the till (Card tender). An integrated terminal (Stripe Terminal / Square) needs the provider account connected.' },
        { key: 'storage', category: 'Files', name: r2 ? 'Cloudflare R2' : 'Local disk', state: r2 || env.STORAGE_DRIVER === 'local' ? 'connected' : 'off', detail: r2 ? `Bucket ${env.R2_BUCKET}, folder ${env.STORAGE_PREFIX}/. Pictures served from ${host(env.R2_PUBLIC_URL) || 'Abacco (no public address set)'}.` : 'Pictures and uploads are stored on the server disk. Set STORAGE_DRIVER=r2 to use Cloudflare R2.' },
        { key: 'email', category: 'Messages', name: 'Email (SMTP)', state: env.SMTP_HOST ? 'connected' : 'off', detail: env.SMTP_HOST ? `Sending as ${env.MAIL_FROM} through ${env.SMTP_HOST}.` : 'Not set up: receipts and alerts are not emailed. Set SMTP_HOST, SMTP_USER and SMTP_PASS on the server.' },
        { key: 'sms', category: 'Messages', name: 'SMS', state: env.SMS_PROVIDER && env.SMS_PROVIDER !== 'log' ? 'connected' : 'off', detail: env.SMS_PROVIDER && env.SMS_PROVIDER !== 'log' ? `Provider: ${env.SMS_PROVIDER}.` : 'Not set up (messages are only logged).' },
        { key: 'marketplaces', category: 'Online orders', name: 'Delivery marketplaces', state: channels ? 'connected' : 'off', detail: channels ? `${channels} channel${channels === 1 ? '' : 's'} sending orders (Online orders → Channels).` : 'No marketplace connected. Connect one in Online orders → Channels.' },
        { key: 'devices', category: 'Hardware', name: 'Device Bridge', state: devices ? 'connected' : 'off', detail: devices ? `${devices} paired device${devices === 1 ? '' : 's'} (printers, drawer, scale).` : 'No Bridge paired. Settings → Devices.' },
        { key: 'accounting', category: 'Accounting', name: 'Accounting export', state: 'available', detail: 'Daily sales journal (sales, discounts, tax, tips, refunds, each tender, expenses) as CSV for QuickBooks, Xero or your accountant.' },
        { key: 'billing', category: 'Abacco plan', name: 'Online plan payments', state: stripeBilling.isConfigured() ? 'connected' : 'off', detail: stripeBilling.isConfigured() ? 'Owners can upgrade their plan by card.' : 'Plan changes are made by Abacco support.' },
      ],
    };
  }),
  accountingExport: (ctx, { from, to }) => withTenant(ctx, async (tx) => {
    const tz = ctx.timezone || 'UTC';
    const f = from || todayIn(tz); const t = to || f;
    const { start, end } = dayRange(f, t, tz);
    return { ...(await salesJournal(tx, ctx, { start, end, tz, from: f, to: t })), from: f, to: t };
  }),
};
