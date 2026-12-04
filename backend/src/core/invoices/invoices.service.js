import { withTenant } from '../../shared/db/transaction.js';
import { BusinessRuleError, NotFoundError } from '../../shared/errors/index.js';
import { cursorArgs, paginate } from '../../shared/utils/pagination.js';
import { notificationsService } from '../notifications/notifications.service.js';
import { writeAudit } from '../audit/audit.service.js';

const money = (c, cur) => `${cur} ${(c / 100).toFixed(2)}`;

/** Plain-text receipt (also used for e-mailed invoices). Printers get structured data via the Bridge. */
export function renderReceiptText(inv) {
  const s = inv.snapshot; const cur = s.business.currency;
  const rows = [s.business.name, s.business.header, `Invoice ${inv.number}`, `Bill ${s.order.number}`, new Date(inv.issuedAt).toISOString(), '-'.repeat(32)].filter(Boolean);
  for (const l of s.lines) rows.push(`${l.quantity} x ${l.name}  ${money(l.totalCents, cur)}`, ...l.modifiers.map((m) => `   + ${m.name}`));
  rows.push('-'.repeat(32), `Subtotal ${money(s.totals.subtotalCents, cur)}`);
  if (s.totals.discountCents) rows.push(`Discount -${money(s.totals.discountCents, cur)}`);
  if (s.totals.serviceChargeCents) rows.push(`Service ${money(s.totals.serviceChargeCents, cur)}`);
  for (const t of s.totals.taxBreakdown || []) rows.push(`${t.name} ${money(t.taxCents, cur)}`);
  if (s.totals.roundingCents) rows.push(`Rounding ${money(s.totals.roundingCents, cur)}`);
  rows.push(`TOTAL ${money(s.totals.totalCents, cur)}`);
  for (const p of s.payments) rows.push(`${p.method} ${money(p.amountCents, cur)}${p.changeCents ? ` (change ${money(p.changeCents, cur)})` : ''}`);
  if (s.business.footer) rows.push(s.business.footer);
  return rows.join('\n');
}

export const invoicesService = {
  list: (ctx, { limit, cursor, from, to, q }) => withTenant(ctx, async (tx) => {
    const rows = await tx.invoice.findMany({
      where: { businessId: ctx.businessId, ...(q ? { number: { contains: q, mode: 'insensitive' } } : {}), ...(from || to ? { issuedAt: { ...(from ? { gte: new Date(from) } : {}), ...(to ? { lte: new Date(to) } : {}) } } : {}) },
      orderBy: [{ issuedAt: 'desc' }, { id: 'desc' }], select: { id: true, number: true, orderId: true, totalCents: true, taxCents: true, issuedAt: true, sentTo: true }, ...cursorArgs({ limit, cursor }),
    });
    return paginate(rows, limit);
  }),
  get: (ctx, id) => withTenant(ctx, async (tx) => {
    const inv = await tx.invoice.findFirst({ where: { businessId: ctx.businessId, OR: [{ id }, { orderId: id }] } });
    if (!inv) throw new NotFoundError('Invoice');
    return { data: { ...inv, text: renderReceiptText(inv) } };
  }),
  send: (ctx, id, { email }) => withTenant(ctx, async (tx) => {
    const inv = await tx.invoice.findFirst({ where: { businessId: ctx.businessId, id } });
    if (!inv) throw new NotFoundError('Invoice');
    const res = await notificationsService.sendEmail({ to: email, subject: `${ctx.businessName} invoice ${inv.number}`, text: renderReceiptText(inv) });
    if (res?.error) throw new BusinessRuleError('The e-mail could not be sent. Check the e-mail settings.', 'EMAIL_FAILED');
    await tx.invoice.update({ where: { id }, data: { sentTo: email } });
    await writeAudit(tx, ctx, 'invoice.sent', { entity: 'invoice', entityId: id, meta: { number: inv.number } });
    return { data: { sent: true } };
  }),
};
