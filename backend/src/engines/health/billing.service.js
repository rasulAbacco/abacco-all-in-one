import { BusinessRuleError, NotFoundError } from '../../shared/errors/index.js';
import { withTenant } from '../../shared/db/transaction.js';
import { dayRange, todayIn } from '../../shared/utils/dates.js';
import { writeAudit } from '../../core/audit/audit.service.js';
import { emitEvent } from '../../shared/events/outbox.js';
import { getPatient, logPhi, nextHealthNumber, withHealth } from './health.db.js';
import { priceItems } from './plans.service.js';

export const HEALTH_PAY_METHODS = ['CASH', 'CARD', 'CHECK', 'INSURANCE', 'HSA_FSA', 'BANK_TRANSFER', 'OTHER'];

async function lockInvoice(tx, ctx, id) {
  const rows = await tx.$queryRaw`SELECT id FROM health.health_invoices WHERE id = ${id}::uuid AND business_id = ${ctx.businessId}::uuid FOR UPDATE`;
  if (!rows.length) throw new NotFoundError('Invoice');
  return tx.healthInvoice.findUnique({ where: { id }, include: { lines: true, payments: true } });
}

/**
 * Revenue reaches the Main DB as an amount + method + opaque payment id only (no patient, no service names),
 * so business-wide reports and platform GMV work without PHI leaving the Health DB.
 * Upsert on (source, sourceRef) makes it safe to retry; reconcileRevenue() repairs any gap after a crash.
 */
function postRevenue(ctx, payment, signedAmount = Number(payment.amountCents), source = 'health_payment') {
  const date = new Date(`${todayIn(ctx.timezone || 'UTC')}T00:00:00.000Z`);
  return withTenant(ctx, async (tx) => {
    await tx.revenueEntry.upsert({ where: { source_sourceRef: { source, sourceRef: payment.id } }, update: {}, create: { accountId: ctx.accountId, businessId: ctx.businessId, date, amountCents: signedAmount, method: payment.method, source, sourceRef: payment.id } });
    await emitEvent(tx, ctx, 'health.payment.recorded', { paymentId: payment.id, amountCents: signedAmount, method: payment.method });
  });
}

function totals(lines, discountCents, insuranceCents) {
  const subtotal = lines.reduce((a, l) => a + l.totalCents, 0);
  if (discountCents > subtotal) throw new BusinessRuleError('Discount cannot exceed the subtotal.', 'BAD_DISCOUNT');
  const total = subtotal - discountCents;
  if (insuranceCents > total) throw new BusinessRuleError('Insurance portion cannot exceed the total.', 'BAD_INSURANCE');
  return { subtotalCents: subtotal, discountCents, taxCents: 0, totalCents: total, insuranceCents };
}

export const billingService = {
  list: (ctx, { patientId, status }) => withHealth(ctx, async (tx) => {
    const rows = await tx.healthInvoice.findMany({ where: { businessId: ctx.businessId, ...(patientId ? { patientId } : {}), ...(status ? { status } : {}) }, orderBy: { createdAt: 'desc' }, take: 300 });
    await logPhi(tx, ctx, { patientId: patientId || null, action: 'list', section: 'billing' });
    return { data: rows };
  }),
  get: (ctx, id) => withHealth(ctx, async (tx) => {
    const inv = await tx.healthInvoice.findFirst({ where: { id, businessId: ctx.businessId }, include: { lines: true, payments: { orderBy: { createdAt: 'asc' } } } });
    if (!inv) throw new NotFoundError('Invoice');
    await logPhi(tx, ctx, { patientId: inv.patientId, action: 'view', section: 'billing' });
    return { data: { ...inv, balanceCents: inv.totalCents - inv.paidCents } };
  }),
  /** Lines from the fee schedule (serviceId) or custom lines (description + unitCents). Medical services are not taxed by default. */
  create: async (ctx, { patientId, encounterId, planId, lines = [], discountCents = 0, insuranceCents = 0 }) => {
    const inv = await withHealth(ctx, async (tx) => {
      await getPatient(tx, ctx, patientId);
      let priced = [];
      if (planId) {
        const plan = await tx.treatmentPlan.findFirst({ where: { id: planId, businessId: ctx.businessId, patientId } });
        if (!plan) throw new NotFoundError('Treatment plan');
        if (!['accepted', 'in_progress', 'completed'].includes(plan.status)) throw new BusinessRuleError('Only accepted plans can be billed.', 'PLAN_NOT_ACCEPTED');
        priced = plan.items.map((i) => ({ serviceId: i.serviceId, description: `${i.code} ${i.name}`, quantity: i.quantity, unitCents: i.feeCents, totalCents: i.totalCents, toothNumber: i.toothNumber }));
      }
      const fromSchedule = await priceItems(tx, ctx, lines.filter((l) => l.serviceId));
      priced.push(...fromSchedule.map((i) => ({ serviceId: i.serviceId, description: `${i.code} ${i.name}`, quantity: i.quantity, unitCents: i.feeCents, totalCents: i.totalCents, toothNumber: i.toothNumber })));
      priced.push(...lines.filter((l) => !l.serviceId).map((l) => ({ serviceId: null, description: l.description, quantity: l.quantity ?? 1, unitCents: l.unitCents, totalCents: Math.round(l.unitCents * (l.quantity ?? 1)), toothNumber: l.toothNumber ?? null })));
      if (!priced.length) throw new BusinessRuleError('Add at least one line.', 'EMPTY_INVOICE');
      const number = await nextHealthNumber(tx, ctx.businessId, 'invoice', 'HINV');
      const t = totals(priced, discountCents, insuranceCents);
      const out = await tx.healthInvoice.create({ data: { accountId: ctx.accountId, businessId: ctx.businessId, number, patientId, encounterId, ...t, createdById: ctx.userId, lines: { create: priced.map((l) => ({ ...l, accountId: ctx.accountId, businessId: ctx.businessId })) } }, include: { lines: true } });
      await logPhi(tx, ctx, { patientId, action: 'create', section: 'billing' });
      return out;
    });
    await withTenant(ctx, (tx) => writeAudit(tx, ctx, 'health.invoice.created', { entity: 'health_invoice', entityId: inv.id, after: { number: inv.number, totalCents: inv.totalCents } }));
    return { data: inv };
  },
  /** Idempotent on the Idempotency-Key header (stored in the Health DB, so no PHI lands in the Main DB key store). */
  pay: async (ctx, id, { method, amountCents, payer, reference }, idempotencyKey) => {
    const res = await withHealth(ctx, async (tx) => {
      if (idempotencyKey) {
        const prior = await tx.healthPayment.findFirst({ where: { businessId: ctx.businessId, idempotencyKey } });
        if (prior) {
          if (prior.invoiceId !== id) throw new BusinessRuleError('This idempotency key was used for another invoice.', 'IDEMPOTENCY_KEY_REUSED');
          return { payment: prior, replay: true };
        }
      }
      const inv = await lockInvoice(tx, ctx, id);
      if (['void', 'paid'].includes(inv.status)) throw new BusinessRuleError(`This invoice is ${inv.status}.`, 'INVOICE_CLOSED');
      const balance = inv.totalCents - inv.paidCents;
      if (amountCents > balance) throw new BusinessRuleError('Payment is more than the balance due.', 'OVERPAYMENT', { balanceCents: balance });
      const payment = await tx.healthPayment.create({ data: { accountId: ctx.accountId, businessId: ctx.businessId, invoiceId: id, method, payer: method === 'INSURANCE' ? 'insurance' : payer, amountCents, reference, idempotencyKey, createdById: ctx.userId } });
      const paid = inv.paidCents + amountCents;
      await tx.healthInvoice.update({ where: { id }, data: { paidCents: paid, status: paid >= inv.totalCents ? 'paid' : 'partially_paid' } });
      await logPhi(tx, ctx, { patientId: inv.patientId, action: 'payment', section: 'billing' });
      return { payment, replay: false };
    });
    await postRevenue(ctx, res.payment);
    return { data: { ...res.payment, replay: res.replay } };
  },
  void: async (ctx, id, { reason }) => {
    const inv = await withHealth(ctx, async (tx) => {
      const i = await lockInvoice(tx, ctx, id);
      if (i.payments.length) throw new BusinessRuleError('Invoices with payments cannot be voided. Refund the payments first.', 'INVOICE_HAS_PAYMENTS');
      if (i.status === 'void') throw new BusinessRuleError('Already void.', 'INVOICE_CLOSED');
      await logPhi(tx, ctx, { patientId: i.patientId, action: 'void', section: 'billing' });
      return tx.healthInvoice.update({ where: { id }, data: { status: 'void' } });
    });
    await withTenant(ctx, (tx) => writeAudit(tx, ctx, 'health.invoice.voided', { entity: 'health_invoice', entityId: id, after: { reason } }));
    return { data: inv };
  },
  /** Re-posts any payment missing from Main DB revenue (e.g. after a crash between the two commits). */
  reconcileRevenue: async (ctx, { days = 7 } = {}) => {
    const since = new Date(Date.now() - days * 86400000);
    const payments = await withHealth(ctx, (tx) => tx.healthPayment.findMany({ where: { businessId: ctx.businessId, createdAt: { gte: since } }, select: { id: true, amountCents: true, method: true } }));
    const have = new Set((await withTenant(ctx, (tx) => tx.revenueEntry.findMany({ where: { businessId: ctx.businessId, source: 'health_payment', sourceRef: { in: payments.map((p) => p.id) } }, select: { sourceRef: true } }))).map((r) => r.sourceRef));
    const missing = payments.filter((p) => !have.has(p.id));
    for (const p of missing) await postRevenue(ctx, p);
    return { data: { checked: payments.length, repaired: missing.length } };
  },
  /** Revenue report from the Main DB (no PHI): totals by day and method. */
  revenue: (ctx, { from, to }) => withTenant(ctx, async (tx) => {
    const { start, end } = dayRange(from, to, ctx.timezone || 'UTC');
    const s = new Date(start.toISOString().slice(0, 10)); const e = new Date(end.toISOString().slice(0, 10));
    const rows = await tx.revenueEntry.findMany({ where: { businessId: ctx.businessId, date: { gte: s, lt: e } } });
    const byMethod = {}; const byDay = {};
    for (const r of rows) { byMethod[r.method] = (byMethod[r.method] || 0) + r.amountCents; const d = r.date.toISOString().slice(0, 10); byDay[d] = (byDay[d] || 0) + r.amountCents; }
    return { data: { totalCents: rows.reduce((a, r) => a + r.amountCents, 0), count: rows.length, byMethod, byDay } };
  }),
};
