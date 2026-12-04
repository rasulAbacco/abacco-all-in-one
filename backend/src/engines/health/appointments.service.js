import { BusinessRuleError, NotFoundError } from '../../shared/errors/index.js';
import { dayRange } from '../../shared/utils/dates.js';
import { getPatient, logPhi, withHealth } from './health.db.js';

const FLOW = { BOOKED: ['CONFIRMED', 'CHECKED_IN', 'CANCELLED', 'NO_SHOW'], CONFIRMED: ['CHECKED_IN', 'CANCELLED', 'NO_SHOW'], CHECKED_IN: ['IN_PROGRESS', 'CANCELLED'], IN_PROGRESS: ['COMPLETED'], COMPLETED: [], CANCELLED: [], NO_SHOW: [] };
const LIVE = ['BOOKED', 'CONFIRMED', 'CHECKED_IN', 'IN_PROGRESS'];

async function assertFree(tx, ctx, { providerId, resource, startsAt, endsAt, excludeId }) {
  const base = { businessId: ctx.businessId, status: { in: LIVE }, startsAt: { lt: endsAt }, endsAt: { gt: startsAt }, ...(excludeId ? { id: { not: excludeId } } : {}) };
  if (providerId && await tx.appointment.findFirst({ where: { ...base, providerId } })) throw new BusinessRuleError('The provider is already booked at that time.', 'PROVIDER_BUSY');
  if (resource && await tx.appointment.findFirst({ where: { ...base, resource } })) throw new BusinessRuleError(`${resource} is already booked at that time.`, 'RESOURCE_BUSY');
}

export const appointmentsService = {
  /** Day schedule. Shows patient names (demographics), so it is logged as a demographics list view. */
  list: (ctx, { date, providerId }) => withHealth(ctx, async (tx) => {
    const { start, end } = dayRange(date, date, ctx.timezone || 'UTC');
    const rows = await tx.appointment.findMany({ where: { businessId: ctx.businessId, startsAt: { gte: start, lt: end }, ...(providerId ? { providerId } : {}) }, include: { patient: { select: { id: true, mrn: true, firstName: true, lastName: true, phone: true, alerts: true } } }, orderBy: { startsAt: 'asc' } });
    await logPhi(tx, ctx, { action: 'list', section: 'schedule', reason: date || 'today' });
    return { data: rows };
  }),
  create: (ctx, input) => withHealth(ctx, async (tx) => {
    await getPatient(tx, ctx, input.patientId);
    const service = input.serviceId ? await tx.healthService.findFirst({ where: { id: input.serviceId, businessId: ctx.businessId, isActive: true } }) : null;
    if (input.serviceId && !service) throw new NotFoundError('Service');
    if (input.providerId && !(await tx.provider.findFirst({ where: { id: input.providerId, businessId: ctx.businessId, isActive: true } }))) throw new NotFoundError('Provider');
    const startsAt = new Date(input.startsAt);
    const endsAt = input.endsAt ? new Date(input.endsAt) : new Date(startsAt.getTime() + (service?.durationMin || 30) * 60000);
    if (endsAt <= startsAt) throw new BusinessRuleError('The appointment must end after it starts.', 'BAD_TIMES');
    if (startsAt < new Date(Date.now() - 15 * 60000)) throw new BusinessRuleError('Appointments cannot be booked in the past.', 'BAD_TIMES');
    await tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtext(${`appt:${ctx.businessId}`}))`;
    await assertFree(tx, ctx, { providerId: input.providerId, resource: input.resource, startsAt, endsAt });
    const a = await tx.appointment.create({ data: { ...input, startsAt, endsAt, accountId: ctx.accountId, businessId: ctx.businessId, createdById: ctx.userId } });
    await logPhi(tx, ctx, { patientId: input.patientId, action: 'create', section: 'appointments' });
    return { data: a };
  }),
  update: (ctx, id, input) => withHealth(ctx, async (tx) => {
    const a = await tx.appointment.findFirst({ where: { id, businessId: ctx.businessId } });
    if (!a) throw new NotFoundError('Appointment');
    const data = {};
    if (input.status && input.status !== a.status) {
      if (!FLOW[a.status].includes(input.status)) throw new BusinessRuleError(`Cannot move a ${a.status} appointment to ${input.status}.`, 'BAD_APPOINTMENT_TRANSITION');
      data.status = input.status;
      if (input.status === 'CHECKED_IN') data.checkedInAt = new Date();
    }
    if (input.startsAt || input.endsAt || input.providerId !== undefined || input.resource !== undefined) {
      if (!['BOOKED', 'CONFIRMED'].includes(a.status)) throw new BusinessRuleError('Only upcoming appointments can be rescheduled.', 'APPOINTMENT_LOCKED');
      const duration = a.endsAt - a.startsAt;
      const startsAt = input.startsAt ? new Date(input.startsAt) : a.startsAt;
      const endsAt = input.endsAt ? new Date(input.endsAt) : new Date(startsAt.getTime() + duration);
      const providerId = input.providerId !== undefined ? input.providerId : a.providerId;
      const resource = input.resource !== undefined ? input.resource : a.resource;
      await tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtext(${`appt:${ctx.businessId}`}))`;
      await assertFree(tx, ctx, { providerId, resource, startsAt, endsAt, excludeId: id });
      Object.assign(data, { startsAt, endsAt, providerId, resource });
    }
    if (input.reason !== undefined) data.reason = input.reason;
    const out = await tx.appointment.update({ where: { id }, data });
    await logPhi(tx, ctx, { patientId: a.patientId, action: 'update', section: 'appointments' });
    if (data.status === 'IN_PROGRESS' && !(await tx.encounter.findFirst({ where: { businessId: ctx.businessId, appointmentId: id } }))) {
      await tx.encounter.create({ data: { accountId: ctx.accountId, businessId: ctx.businessId, patientId: a.patientId, appointmentId: id, providerId: a.providerId } });
    }
    return { data: out };
  }),
};
