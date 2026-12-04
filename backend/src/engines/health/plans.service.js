import { BusinessRuleError, NotFoundError } from '../../shared/errors/index.js';
import { clinicalAccess, getPatient, logPhi, withHealth } from './health.db.js';

const PLAN_FLOW = { proposed: ['accepted', 'declined'], accepted: ['in_progress', 'completed', 'declined'], in_progress: ['completed'], completed: [], declined: [] };

export async function priceItems(tx, ctx, items) {
  const services = new Map((await tx.healthService.findMany({ where: { businessId: ctx.businessId, id: { in: items.filter((i) => i.serviceId).map((i) => i.serviceId) } } })).map((s) => [s.id, s]));
  return items.map((i) => {
    const s = services.get(i.serviceId);
    if (!s || !s.isActive) throw new NotFoundError('Service');
    const quantity = i.quantity ?? 1;
    return { serviceId: s.id, code: s.code, name: s.name, feeCents: Number(s.feeCents), quantity, toothNumber: i.toothNumber ?? null, totalCents: Math.round(Number(s.feeCents) * quantity), status: 'planned' };
  });
}

export const plansService = {
  create: (ctx, { patientId, title, items }) => withHealth(ctx, async (tx) => {
    clinicalAccess(ctx, true);
    await getPatient(tx, ctx, patientId);
    const priced = await priceItems(tx, ctx, items);
    const plan = await tx.treatmentPlan.create({ data: { accountId: ctx.accountId, businessId: ctx.businessId, patientId, title, items: priced, totalCents: priced.reduce((a, i) => a + i.totalCents, 0), createdById: ctx.userId } });
    await logPhi(tx, ctx, { patientId, action: 'create', section: 'treatment_plan' });
    return { data: plan };
  }),
  /** Accepting a plan needs a signed, unrevoked treatment consent when the consent module is on. */
  setStatus: (ctx, id, { status }) => withHealth(ctx, async (tx) => {
    clinicalAccess(ctx, true);
    const plan = await tx.treatmentPlan.findFirst({ where: { id, businessId: ctx.businessId } });
    if (!plan) throw new NotFoundError('Treatment plan');
    if (!PLAN_FLOW[plan.status].includes(status)) throw new BusinessRuleError(`Cannot move a ${plan.status} plan to ${status}.`, 'BAD_PLAN_TRANSITION');
    if (status === 'accepted' && ctx.modules.includes('consent')) {
      const consent = await tx.consent.findFirst({ where: { businessId: ctx.businessId, patientId: plan.patientId, kind: 'treatment', signedAt: { not: null }, revokedAt: null } });
      if (!consent) throw new BusinessRuleError('The patient must sign the treatment consent first.', 'CONSENT_REQUIRED');
    }
    const out = await tx.treatmentPlan.update({ where: { id }, data: { status } });
    await logPhi(tx, ctx, { patientId: plan.patientId, action: 'update', section: 'treatment_plan' });
    return { data: out };
  }),
};

export const consentService = {
  create: (ctx, { patientId, kind, version }) => withHealth(ctx, async (tx) => {
    await getPatient(tx, ctx, patientId);
    const c = await tx.consent.create({ data: { accountId: ctx.accountId, businessId: ctx.businessId, patientId, kind, version } });
    await logPhi(tx, ctx, { patientId, action: 'create', section: 'consent' });
    return { data: c };
  }),
  sign: (ctx, id, { signatureRef }) => withHealth(ctx, async (tx) => {
    const c = await tx.consent.findFirst({ where: { id, businessId: ctx.businessId } });
    if (!c) throw new NotFoundError('Consent');
    if (c.signedAt) throw new BusinessRuleError('Already signed.', 'CONSENT_SIGNED');
    const out = await tx.consent.update({ where: { id }, data: { signedAt: new Date(), signatureRef } });
    await logPhi(tx, ctx, { patientId: c.patientId, action: 'sign', section: 'consent' });
    return { data: out };
  }),
  revoke: (ctx, id) => withHealth(ctx, async (tx) => {
    const c = await tx.consent.findFirst({ where: { id, businessId: ctx.businessId } });
    if (!c) throw new NotFoundError('Consent');
    if (c.revokedAt) throw new BusinessRuleError('Already revoked.', 'CONSENT_REVOKED');
    const out = await tx.consent.update({ where: { id }, data: { revokedAt: new Date() } });
    await logPhi(tx, ctx, { patientId: c.patientId, action: 'revoke', section: 'consent' });
    return { data: out };
  }),
};
