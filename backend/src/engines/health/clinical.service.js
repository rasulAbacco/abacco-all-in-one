import { BusinessRuleError, ForbiddenError, NotFoundError } from '../../shared/errors/index.js';
import { clinicalAccess, getPatient, logPhi, withHealth } from './health.db.js';

/** Record kinds are gated by the business's modules (config-driven per platform). */
export const RECORD_KINDS = { tooth_chart: 'toothChart', injectable: 'injectables', photo: 'injectables', lab_result: 'labResults', vitals: 'encounters', allergy: 'patients', immunization: 'encounters' };
const UNIVERSAL_TEETH = new Set([...Array.from({ length: 32 }, (_, i) => String(i + 1)), ...'ABCDEFGHIJKLMNOPQRST'.split('')]);

function validateRecord(ctx, kind, data) {
  const mod = RECORD_KINDS[kind];
  if (!mod || !ctx.modules.includes(mod)) throw new BusinessRuleError(`${kind} records are not enabled for this business.`, 'RECORD_KIND_DISABLED');
  if (kind === 'tooth_chart' && !UNIVERSAL_TEETH.has(String(data.tooth))) throw new BusinessRuleError('Tooth must use the Universal numbering system (1–32, A–T).', 'BAD_TOOTH');
  if (kind === 'injectable' && (!data.product || !(Number(data.units) > 0) || !data.site)) throw new BusinessRuleError('Injectables need product, units and site.', 'BAD_INJECTABLE');
  if (kind === 'lab_result' && (!data.test || data.value === undefined)) throw new BusinessRuleError('Lab results need test and value.', 'BAD_LAB_RESULT');
}

async function getEncounter(tx, ctx, id) {
  const e = await tx.encounter.findFirst({ where: { id, businessId: ctx.businessId } });
  if (!e) throw new NotFoundError('Encounter');
  return e;
}

async function getNote(tx, ctx, id) {
  const n = await tx.clinicalNote.findFirst({ where: { id, businessId: ctx.businessId } });
  if (!n) throw new NotFoundError('Note');
  return n;
}

export const clinicalService = {
  /** Patient chart: encounters, notes (latest version of each), records, plans, consents. */
  chart: (ctx, patientId) => withHealth(ctx, async (tx) => {
    const access = clinicalAccess(ctx);
    const patient = await getPatient(tx, ctx, patientId);
    const [encounters, notes, records, plans, consents] = await Promise.all([
      tx.encounter.findMany({ where: { businessId: ctx.businessId, patientId }, orderBy: { startedAt: 'desc' }, take: 100 }),
      tx.clinicalNote.findMany({ where: { businessId: ctx.businessId, patientId }, orderBy: { createdAt: 'asc' } }),
      tx.clinicalRecord.findMany({ where: { businessId: ctx.businessId, patientId }, orderBy: { createdAt: 'asc' } }),
      tx.treatmentPlan.findMany({ where: { businessId: ctx.businessId, patientId }, orderBy: { createdAt: 'desc' } }),
      tx.consent.findMany({ where: { businessId: ctx.businessId, patientId }, orderBy: { createdAt: 'desc' } }),
    ]);
    await logPhi(tx, ctx, { patientId, action: 'view', section: 'chart', ...access });
    const { insuranceEnc, ...demo } = patient;
    void insuranceEnc;
    return { data: { patient: demo, encounters, notes, records, plans, consents, breakGlass: access.breakGlass } };
  }),

  startEncounter: (ctx, input) => withHealth(ctx, async (tx) => {
    clinicalAccess(ctx, true);
    await getPatient(tx, ctx, input.patientId);
    const e = await tx.encounter.create({ data: { ...input, accountId: ctx.accountId, businessId: ctx.businessId } });
    await logPhi(tx, ctx, { patientId: input.patientId, action: 'create', section: 'encounter' });
    return { data: e };
  }),
  updateEncounter: (ctx, id, { vitals }) => withHealth(ctx, async (tx) => {
    clinicalAccess(ctx, true);
    const e = await getEncounter(tx, ctx, id);
    if (e.status !== 'open') throw new BusinessRuleError('This encounter is closed.', 'ENCOUNTER_CLOSED');
    const out = await tx.encounter.update({ where: { id }, data: { vitals: { ...e.vitals, ...vitals } } });
    await logPhi(tx, ctx, { patientId: e.patientId, action: 'update', section: 'vitals' });
    return { data: out };
  }),
  /** Closing needs every note signed, so no unsigned documentation is left behind. */
  closeEncounter: (ctx, id) => withHealth(ctx, async (tx) => {
    clinicalAccess(ctx, true);
    const e = await getEncounter(tx, ctx, id);
    if (e.status !== 'open') throw new BusinessRuleError('Already closed.', 'ENCOUNTER_CLOSED');
    if (await tx.clinicalNote.count({ where: { encounterId: id, status: 'draft' } })) throw new BusinessRuleError('Sign or discard the draft notes first.', 'UNSIGNED_NOTES');
    const out = await tx.encounter.update({ where: { id }, data: { status: 'closed', closedAt: new Date() } });
    if (e.appointmentId) await tx.appointment.updateMany({ where: { id: e.appointmentId, businessId: ctx.businessId, status: 'IN_PROGRESS' }, data: { status: 'COMPLETED' } });
    await logPhi(tx, ctx, { patientId: e.patientId, action: 'close', section: 'encounter' });
    return { data: out };
  }),

  createNote: (ctx, encounterId, { kind, content }) => withHealth(ctx, async (tx) => {
    clinicalAccess(ctx, true);
    const e = await getEncounter(tx, ctx, encounterId);
    if (e.status !== 'open') throw new BusinessRuleError('This encounter is closed. Add an addendum to a signed note instead.', 'ENCOUNTER_CLOSED');
    const n = await tx.clinicalNote.create({ data: { accountId: ctx.accountId, businessId: ctx.businessId, encounterId, patientId: e.patientId, authorId: ctx.userId, kind, content } });
    await logPhi(tx, ctx, { patientId: e.patientId, action: 'create', section: 'note' });
    return { data: n };
  }),
  /** Drafts can be edited by their author only. Signed notes are immutable. */
  updateNote: (ctx, id, { content }) => withHealth(ctx, async (tx) => {
    clinicalAccess(ctx, true);
    const n = await getNote(tx, ctx, id);
    if (n.status !== 'draft') throw new BusinessRuleError('Signed notes cannot be edited. Add an addendum.', 'NOTE_SIGNED');
    if (n.authorId !== ctx.userId) throw new ForbiddenError('Only the author can edit a draft note.');
    const out = await tx.clinicalNote.update({ where: { id }, data: { content } });
    await logPhi(tx, ctx, { patientId: n.patientId, action: 'update', section: 'note' });
    return { data: out };
  }),
  signNote: (ctx, id) => withHealth(ctx, async (tx) => {
    clinicalAccess(ctx, true);
    const n = await getNote(tx, ctx, id);
    if (n.status !== 'draft') throw new BusinessRuleError('Already signed.', 'NOTE_SIGNED');
    if (n.authorId !== ctx.userId) throw new ForbiddenError('Only the author can sign a note.');
    const out = await tx.clinicalNote.update({ where: { id }, data: { status: 'signed', signedAt: new Date() } });
    await logPhi(tx, ctx, { patientId: n.patientId, action: 'sign', section: 'note' });
    return { data: out };
  }),
  /** Corrections: a new signed version linked to the original; the original is kept unchanged. */
  addendum: (ctx, id, { content }) => withHealth(ctx, async (tx) => {
    clinicalAccess(ctx, true);
    const n = await getNote(tx, ctx, id);
    if (n.status !== 'signed') throw new BusinessRuleError('Edit the draft instead.', 'NOTE_DRAFT');
    const latest = await tx.clinicalNote.findFirst({ where: { businessId: ctx.businessId, OR: [{ id: n.parentNoteId || n.id }, { parentNoteId: n.parentNoteId || n.id }] }, orderBy: { version: 'desc' } });
    const out = await tx.clinicalNote.create({ data: { accountId: ctx.accountId, businessId: ctx.businessId, encounterId: n.encounterId, patientId: n.patientId, authorId: ctx.userId, kind: 'ADDENDUM', content, status: 'signed', signedAt: new Date(), version: latest.version + 1, parentNoteId: n.parentNoteId || n.id } });
    await logPhi(tx, ctx, { patientId: n.patientId, action: 'addendum', section: 'note' });
    return { data: out };
  }),

  addRecord: (ctx, patientId, { kind, data, encounterId }) => withHealth(ctx, async (tx) => {
    clinicalAccess(ctx, true);
    await getPatient(tx, ctx, patientId);
    validateRecord(ctx, kind, data);
    if (encounterId) {
      const e = await getEncounter(tx, ctx, encounterId);
      if (e.patientId !== patientId) throw new BusinessRuleError('That encounter belongs to another patient.', 'WRONG_PATIENT');
    }
    const r = await tx.clinicalRecord.create({ data: { accountId: ctx.accountId, businessId: ctx.businessId, patientId, encounterId, kind, data, recordedById: ctx.userId } });
    await logPhi(tx, ctx, { patientId, action: 'create', section: `record:${kind}` });
    return { data: r };
  }),
  records: (ctx, patientId, { kind }) => withHealth(ctx, async (tx) => {
    const access = clinicalAccess(ctx);
    await getPatient(tx, ctx, patientId);
    const rows = await tx.clinicalRecord.findMany({ where: { businessId: ctx.businessId, patientId, ...(kind ? { kind } : {}) }, orderBy: { createdAt: 'asc' } });
    await logPhi(tx, ctx, { patientId, action: 'view', section: `record:${kind || 'all'}`, ...access });
    // Tooth chart: current state per tooth = latest entry for that tooth.
    const teeth = kind === 'tooth_chart' ? Object.values(Object.fromEntries(rows.map((r) => [String(r.data.tooth), r]))) : undefined;
    return { data: rows, ...(teeth ? { teeth } : {}) };
  }),
};
