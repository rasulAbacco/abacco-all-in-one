import { ConflictError } from '../../shared/errors/index.js';
import { decrypt, encrypt } from '../../shared/crypto/index.js';
import { writeAudit } from '../../core/audit/audit.service.js';
import { withTenant } from '../../shared/db/transaction.js';
import { getPatient, logPhi, nextHealthNumber, withHealth } from './health.db.js';

/** Insurance details are encrypted at rest (AES-256-GCM, versioned keys) and never returned in lists. */
function present(p, { withInsurance = false } = {}) {
  const { insuranceEnc, ...rest } = p;
  return withInsurance ? { ...rest, insurance: insuranceEnc ? JSON.parse(decrypt(insuranceEnc)) : null } : rest;
}
const dob = (s) => (s ? new Date(`${s}T00:00:00.000Z`) : undefined);

/** Main-DB audit rows carry ids only, never names or clinical content. */
const auditMain = (ctx, action, patientId) => withTenant(ctx, (tx) => writeAudit(tx, ctx, action, { entity: 'patient', entityId: patientId }));

export const patientsService = {
  search: (ctx, { q, limit }) => withHealth(ctx, async (tx) => {
    const term = q?.trim();
    const where = { businessId: ctx.businessId, status: 'active' };
    if (term) where.OR = [{ mrn: { equals: term, mode: 'insensitive' } }, { phone: { contains: term } }, { lastName: { startsWith: term, mode: 'insensitive' } }, { firstName: { startsWith: term, mode: 'insensitive' } }];
    const rows = await tx.patient.findMany({ where, orderBy: [{ lastName: 'asc' }, { firstName: 'asc' }], take: limit, select: { id: true, mrn: true, firstName: true, lastName: true, dateOfBirth: true, phone: true, alerts: true } });
    await logPhi(tx, ctx, { action: 'search', section: 'demographics', reason: term ? 'search' : 'list' });
    return { data: rows };
  }),
  get: (ctx, id) => withHealth(ctx, async (tx) => {
    const p = await getPatient(tx, ctx, id);
    await logPhi(tx, ctx, { patientId: id, action: 'view', section: 'demographics' });
    return { data: present(p, { withInsurance: true }) };
  }),
  create: async (ctx, input) => {
    const out = await withHealth(ctx, async (tx) => {
      if (input.phone && input.dateOfBirth && await tx.patient.findFirst({ where: { businessId: ctx.businessId, phone: input.phone, dateOfBirth: dob(input.dateOfBirth), lastName: { equals: input.lastName, mode: 'insensitive' } } })) {
        throw new ConflictError('A patient with the same name, date of birth and phone already exists.', 'DUPLICATE_PATIENT');
      }
      const mrn = await nextHealthNumber(tx, ctx.businessId, 'mrn', 'MRN', 7);
      const { insurance, ...rest } = input;
      const p = await tx.patient.create({ data: { ...rest, dateOfBirth: dob(input.dateOfBirth), insuranceEnc: insurance ? encrypt(JSON.stringify(insurance)) : null, mrn, accountId: ctx.accountId, businessId: ctx.businessId, createdById: ctx.userId } });
      await logPhi(tx, ctx, { patientId: p.id, action: 'create', section: 'demographics' });
      return present(p, { withInsurance: true });
    });
    await auditMain(ctx, 'health.patient.created', out.id);
    return { data: out };
  },
  update: async (ctx, id, input) => {
    const out = await withHealth(ctx, async (tx) => {
      await getPatient(tx, ctx, id);
      const { insurance, ...rest } = input;
      const data = { ...rest, ...(input.dateOfBirth ? { dateOfBirth: dob(input.dateOfBirth) } : {}), ...(insurance !== undefined ? { insuranceEnc: insurance ? encrypt(JSON.stringify(insurance)) : null } : {}) };
      const p = await tx.patient.update({ where: { id }, data });
      await logPhi(tx, ctx, { patientId: id, action: 'update', section: insurance !== undefined ? 'demographics+insurance' : 'demographics' });
      return present(p, { withInsurance: true });
    });
    await auditMain(ctx, 'health.patient.updated', id);
    return { data: out };
  },
};
