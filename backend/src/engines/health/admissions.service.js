import { BusinessRuleError, ConflictError, NotFoundError } from '../../shared/errors/index.js';
import { clinicalAccess, getPatient, logPhi, withHealth } from './health.db.js';

/** Hospital beds and inpatient admissions. A bed holds at most one patient; discharge sends it to cleaning. */
async function lockBed(tx, ctx, id) {
  const rows = await tx.$queryRaw`SELECT id FROM health.beds WHERE id = ${id}::uuid AND business_id = ${ctx.businessId}::uuid FOR UPDATE`;
  if (!rows.length) throw new NotFoundError('Bed');
  return tx.bed.findUnique({ where: { id } });
}

export const admissionsService = {
  beds: (ctx, { ward }) => withHealth(ctx, async (tx) => {
    const beds = await tx.bed.findMany({ where: { businessId: ctx.businessId, ...(ward ? { ward } : {}) }, orderBy: [{ ward: 'asc' }, { code: 'asc' }] });
    const ids = beds.filter((b) => b.patientId).map((b) => b.patientId);
    const patients = new Map((await tx.patient.findMany({ where: { businessId: ctx.businessId, id: { in: ids } }, select: { id: true, mrn: true, firstName: true, lastName: true, alerts: true } })).map((p) => [p.id, p]));
    if (ids.length) await logPhi(tx, ctx, { action: 'list', section: 'bed_board' });
    const counts = beds.reduce((a, b) => ({ ...a, [b.status]: (a[b.status] || 0) + 1 }), {});
    return { data: { counts, beds: beds.map((b) => ({ ...b, patient: b.patientId ? patients.get(b.patientId) || null : null })) } };
  }),
  createBed: (ctx, input) => withHealth(ctx, async (tx) => {
    if (await tx.bed.findFirst({ where: { businessId: ctx.businessId, code: input.code } })) throw new ConflictError(`Bed ${input.code} already exists.`, 'BED_EXISTS');
    return { data: await tx.bed.create({ data: { ...input, accountId: ctx.accountId, businessId: ctx.businessId } }) };
  }),
  setBedStatus: (ctx, id, { status }) => withHealth(ctx, async (tx) => {
    const bed = await lockBed(tx, ctx, id);
    if (bed.status === 'occupied') throw new BusinessRuleError('Discharge or transfer the patient first.', 'BED_OCCUPIED');
    return { data: await tx.bed.update({ where: { id }, data: { status } }) };
  }),
  admit: (ctx, { patientId, bedId, providerId, reason }) => withHealth(ctx, async (tx) => {
    clinicalAccess(ctx, true);
    await getPatient(tx, ctx, patientId);
    if (await tx.bed.findFirst({ where: { businessId: ctx.businessId, patientId } })) throw new BusinessRuleError('The patient already has a bed.', 'ALREADY_ADMITTED');
    const bed = await lockBed(tx, ctx, bedId);
    if (bed.status !== 'available') throw new BusinessRuleError(`Bed ${bed.code} is ${bed.status}.`, 'BED_NOT_AVAILABLE');
    const encounter = await tx.encounter.create({ data: { accountId: ctx.accountId, businessId: ctx.businessId, patientId, providerId, kind: 'inpatient' } });
    await tx.bed.update({ where: { id: bedId }, data: { status: 'occupied', patientId, admittedAt: new Date() } });
    await tx.clinicalRecord.create({ data: { accountId: ctx.accountId, businessId: ctx.businessId, patientId, encounterId: encounter.id, kind: 'admission', data: { bed: bed.code, ward: bed.ward, reason, admittedAt: new Date().toISOString() }, recordedById: ctx.userId } });
    await logPhi(tx, ctx, { patientId, action: 'admit', section: 'admission' });
    return { data: { encounter, bed: { id: bed.id, code: bed.code, ward: bed.ward } } };
  }),
  transfer: (ctx, { patientId, toBedId }) => withHealth(ctx, async (tx) => {
    clinicalAccess(ctx, true);
    const from = await tx.bed.findFirst({ where: { businessId: ctx.businessId, patientId } });
    if (!from) throw new BusinessRuleError('The patient is not admitted.', 'NOT_ADMITTED');
    await lockBed(tx, ctx, from.id);
    const to = await lockBed(tx, ctx, toBedId);
    if (to.status !== 'available') throw new BusinessRuleError(`Bed ${to.code} is ${to.status}.`, 'BED_NOT_AVAILABLE');
    await tx.bed.update({ where: { id: from.id }, data: { status: 'cleaning', patientId: null, admittedAt: null } });
    await tx.bed.update({ where: { id: to.id }, data: { status: 'occupied', patientId, admittedAt: from.admittedAt } });
    await logPhi(tx, ctx, { patientId, action: 'transfer', section: 'admission' });
    return { data: { from: from.code, to: to.code } };
  }),
  /** Discharge: needs a summary (stored as a signed note), closes the inpatient encounter, bed → cleaning. */
  discharge: (ctx, { patientId, summary }) => withHealth(ctx, async (tx) => {
    clinicalAccess(ctx, true);
    const bed = await tx.bed.findFirst({ where: { businessId: ctx.businessId, patientId } });
    if (!bed) throw new BusinessRuleError('The patient is not admitted.', 'NOT_ADMITTED');
    await lockBed(tx, ctx, bed.id);
    const enc = await tx.encounter.findFirst({ where: { businessId: ctx.businessId, patientId, kind: 'inpatient', status: 'open' }, orderBy: { startedAt: 'desc' } });
    if (enc) {
      if (await tx.clinicalNote.count({ where: { encounterId: enc.id, status: 'draft' } })) throw new BusinessRuleError('Sign or discard the draft notes first.', 'UNSIGNED_NOTES');
      await tx.clinicalNote.create({ data: { accountId: ctx.accountId, businessId: ctx.businessId, encounterId: enc.id, patientId, authorId: ctx.userId, kind: 'DISCHARGE', content: { summary }, status: 'signed', signedAt: new Date() } });
      await tx.encounter.update({ where: { id: enc.id }, data: { status: 'closed', closedAt: new Date() } });
    }
    await tx.bed.update({ where: { id: bed.id }, data: { status: 'cleaning', patientId: null, admittedAt: null } });
    await logPhi(tx, ctx, { patientId, action: 'discharge', section: 'admission' });
    return { data: { bed: bed.code, encounterId: enc?.id || null } };
  }),
};
