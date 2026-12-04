import { healthDb } from '../../shared/db/healthClient.js';

/** Demo patients and appointments for health platforms (development / staging only — fictitious people). */
const PATIENTS = [['Alex', 'Rivera', '1985-04-12', 'female'], ['Jordan', 'Lee', '1972-11-03', 'male'], ['Sam', 'Patel', '1994-07-21', 'other'], ['Casey', 'Morgan', '2001-02-14', 'female']];

async function seed(c) {
  await healthDb.$transaction(async (h) => {
    await h.$executeRaw`SELECT set_config('app.business_id', ${c.businessId}, true)`;
    const s = { accountId: c.accountId, businessId: c.businessId };
    const provider = await h.provider.findFirst({ where: { businessId: c.businessId } });
    const service = await h.healthService.findFirst({ where: { businessId: c.businessId }, orderBy: { code: 'asc' } });
    let i = 0;
    for (const [firstName, lastName, dob, sex] of PATIENTS) {
      i += 1;
      const p = await h.patient.create({ data: { ...s, mrn: `MRN-DEMO${i}`, firstName, lastName, dateOfBirth: new Date(`${dob}T00:00:00Z`), sex, phone: `+1555010${i}00` } });
      const startsAt = new Date(); startsAt.setUTCHours(14 + i, 0, 0, 0); startsAt.setUTCDate(startsAt.getUTCDate() + 1);
      await h.appointment.create({ data: { ...s, patientId: p.id, providerId: provider?.id, serviceId: service?.id, startsAt, endsAt: new Date(startsAt.getTime() + 30 * 60000), reason: 'Demo appointment' } });
    }
  });
}

export const HEALTH_DEMO = { DENTAL_CLINIC: (_tx, c) => seed(c), SKIN_CLINIC: (_tx, c) => seed(c), GENERAL_CLINIC: (_tx, c) => seed(c), HOSPITAL: (_tx, c) => seed(c) };
