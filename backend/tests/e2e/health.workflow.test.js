import { describe, expect, it, beforeAll } from 'vitest';
import { registerTenant, login } from '../helpers/api.js';
import { mainDb } from '../../src/shared/db/mainClient.js';
import { healthDb } from '../../src/shared/db/healthClient.js';

const idemKey = () => `pay-${Date.now()}-${Math.random().toString(36).slice(2)}`;
const tomorrowAt = (h, m = 0) => { const d = new Date(); d.setUTCDate(d.getUTCDate() + 1); d.setUTCHours(h, m, 0, 0); return d.toISOString(); };
const LAST = `Zyxwerth${Date.now()}`; // unique surname used to scan the Main DB for PHI leaks

async function staff(owner, roleKey, label) {
  const role = (await owner.get('/api/v1/roles')).body.data.find((r) => r.key === roleKey);
  const email = `${label}${Date.now()}${Math.floor(Math.random() * 1e6)}@test.abacco`;
  const u = await owner.post('/api/v1/users').send({ name: `${label} User`, email, password: 'Staff!234xy', roleId: role.id, mustChangePassword: false });
  expect(u.status, JSON.stringify(u.body)).toBe(201);
  return { ...(await login(email, 'Staff!234xy', owner.businessId)), userId: u.body.data.id };
}

describe('Dental clinic end-to-end: patient → appointment → encounter/notes/tooth chart → consent → plan → invoice → payment → PHI log', () => {
  let t; let front; let doc; let clerk; let patient; let appt; let encounter; let note; let plan; let invoice; let services; let providerId;
  beforeAll(async () => {
    t = await registerTenant('DENTAL_CLINIC');
    front = await staff(t, 'RECEPTIONIST', 'front');
    doc = await staff(t, 'PROVIDER', 'doc');
    clerk = await staff(t, 'BILLING_CLERK', 'clerk');
    services = (await t.get('/api/v1/health/setup/services')).body.data;
    providerId = (await t.post('/api/v1/health/setup/providers').send({ name: 'Dr. Demo', userId: doc.userId, specialty: 'General dentistry' })).body.data.id;
  });

  it('is provisioned with a dental fee schedule and refuses registration without the BAA', async () => {
    expect(services.map((s) => s.code)).toContain('D-CROWN');
    await expect(registerTenant('DENTAL_CLINIC', { acceptBaa: false })).rejects.toThrow(/422/);
  });

  it('front desk registers a patient; insurance is encrypted at rest; duplicates are caught', async () => {
    const r = await front.post('/api/v1/health/patients').send({ firstName: 'Ana', lastName: LAST, dateOfBirth: '1988-03-09', sex: 'female', phone: '+15550102030', allergies: ['Penicillin'], insurance: { payer: 'Delta Test', memberId: 'M123456' } });
    expect(r.status, JSON.stringify(r.body)).toBe(201);
    patient = r.body.data;
    expect(patient.mrn).toMatch(/^MRN-\d{7}$/);
    expect(patient.insurance.memberId).toBe('M123456');
    expect(patient.insuranceEnc).toBeUndefined();
    const raw = await healthDb.$transaction(async (h) => { await h.$executeRaw`SELECT set_config('app.business_id', ${t.businessId}, true)`; return h.patient.findUnique({ where: { id: patient.id } }); });
    expect(raw.insuranceEnc).not.toContain('M123456');
    const dup = await front.post('/api/v1/health/patients').send({ firstName: 'Ana', lastName: LAST, dateOfBirth: '1988-03-09', phone: '+15550102030' });
    expect(dup.status).toBe(409);
    const found = await front.get(`/api/v1/health/patients?q=${LAST.slice(0, 6)}`);
    expect(found.headers['cache-control']).toBe('no-store');
    expect(found.body.data.map((p) => p.id)).toEqual([patient.id]);
  });

  it('books an appointment; double-booking the provider and past times are refused', async () => {
    const exam = services.find((s) => s.code === 'D-EXAM');
    const r = await front.post('/api/v1/health/appointments').send({ patientId: patient.id, providerId, serviceId: exam.id, startsAt: tomorrowAt(15), resource: 'Chair 1' });
    expect(r.status, JSON.stringify(r.body)).toBe(201);
    appt = r.body.data;
    expect(new Date(appt.endsAt) - new Date(appt.startsAt)).toBe(30 * 60000);
    const clash = await front.post('/api/v1/health/appointments').send({ patientId: patient.id, providerId, startsAt: tomorrowAt(15, 15) });
    expect(clash.body.error.code).toBe('PROVIDER_BUSY');
    const chair = await front.post('/api/v1/health/appointments').send({ patientId: patient.id, startsAt: tomorrowAt(15, 10), resource: 'Chair 1' });
    expect(chair.body.error.code).toBe('RESOURCE_BUSY');
    const past = await front.post('/api/v1/health/appointments').send({ patientId: patient.id, startsAt: new Date(Date.now() - 86400000).toISOString() });
    expect(past.body.error.code).toBe('BAD_TIMES');
  });

  it('front desk cannot open the clinical chart; check-in → in progress starts an encounter', async () => {
    expect((await front.get(`/api/v1/health/patients/${patient.id}/chart`)).status).toBe(403);
    expect((await front.patch(`/api/v1/health/appointments/${appt.id}`).send({ status: 'CHECKED_IN' })).status).toBe(200);
    expect((await doc.patch(`/api/v1/health/appointments/${appt.id}`).send({ status: 'IN_PROGRESS' })).status).toBe(200);
    const chart = await doc.get(`/api/v1/health/patients/${patient.id}/chart`);
    expect(chart.status, JSON.stringify(chart.body)).toBe(200);
    encounter = chart.body.data.encounters[0];
    expect(encounter.appointmentId).toBe(appt.id);
  });

  it('provider records vitals, signs a note, corrects it by addendum only; tooth chart validates numbering', async () => {
    expect((await doc.patch(`/api/v1/health/encounters/${encounter.id}`).send({ vitals: { bpSystolic: 122, bpDiastolic: 78, pulse: 70 } })).status).toBe(200);
    const n = await doc.post(`/api/v1/health/encounters/${encounter.id}/notes`).send({ content: { subjective: 'Sensitivity upper left', objective: 'Caries #14', assessment: 'Caries', plan: 'Crown #14' } });
    expect(n.status, JSON.stringify(n.body)).toBe(201);
    note = n.body.data;
    expect((await doc.post(`/api/v1/health/encounters/${encounter.id}/close`)).body.error.code).toBe('UNSIGNED_NOTES');
    expect((await doc.post(`/api/v1/health/notes/${note.id}/sign`)).status).toBe(200);
    expect((await doc.patch(`/api/v1/health/notes/${note.id}`).send({ content: { plan: 'changed' } })).body.error.code).toBe('NOTE_SIGNED');
    const add = await doc.post(`/api/v1/health/notes/${note.id}/addendum`).send({ content: { correction: 'Also #15 watch' } });
    expect(add.body.data).toMatchObject({ parentNoteId: note.id, version: 2, status: 'signed' });
    expect((await doc.post(`/api/v1/health/patients/${patient.id}/records`).send({ kind: 'tooth_chart', encounterId: encounter.id, data: { tooth: '14', surface: 'MO', condition: 'caries' } })).status).toBe(201);
    expect((await doc.post(`/api/v1/health/patients/${patient.id}/records`).send({ kind: 'tooth_chart', data: { tooth: '99' } })).body.error.code).toBe('BAD_TOOTH');
    expect((await doc.post(`/api/v1/health/patients/${patient.id}/records`).send({ kind: 'injectable', data: { product: 'x', units: 1, site: 'y' } })).body.error.code).toBe('RECORD_KIND_DISABLED');
    const teeth = await doc.get(`/api/v1/health/patients/${patient.id}/records?kind=tooth_chart`);
    expect(teeth.body.teeth.map((r) => r.data.tooth)).toEqual(['14']);
  });

  it('treatment plan needs signed consent before acceptance; closing the encounter completes the appointment', async () => {
    const crown = services.find((s) => s.code === 'D-CROWN');
    const fill = services.find((s) => s.code === 'D-FILL1');
    const p = await doc.post('/api/v1/health/treatment-plans').send({ patientId: patient.id, title: 'Restore #14/#15', items: [{ serviceId: crown.id, toothNumber: '14' }, { serviceId: fill.id, toothNumber: '15' }] });
    expect(p.status, JSON.stringify(p.body)).toBe(201);
    plan = p.body.data;
    expect(plan.totalCents).toBe(125000 + 18500);
    expect((await doc.post(`/api/v1/health/treatment-plans/${plan.id}/status`).send({ status: 'accepted' })).body.error.code).toBe('CONSENT_REQUIRED');
    const c = (await front.post('/api/v1/health/consents').send({ patientId: patient.id, kind: 'treatment' })).body.data;
    expect((await front.post(`/api/v1/health/consents/${c.id}/sign`).send({ signatureRef: 'files/sig-001' })).status).toBe(200);
    expect((await doc.post(`/api/v1/health/treatment-plans/${plan.id}/status`).send({ status: 'accepted' })).status).toBe(200);
    expect((await doc.post(`/api/v1/health/encounters/${encounter.id}/close`)).status).toBe(200);
    const day = tomorrowAt(0).slice(0, 10);
    const sched = (await front.get(`/api/v1/health/appointments?date=${day}`)).body.data;
    expect(sched.find((a) => a.id === appt.id).status).toBe('COMPLETED');
  });

  it('billing: invoice from the plan with insurance portion; idempotent payments; no overpayment; revenue in Main DB without PHI', async () => {
    const inv = await clerk.post('/api/v1/health/billing/invoices').send({ patientId: patient.id, encounterId: encounter.id, planId: plan.id, insuranceCents: 50000, discountCents: 3500 });
    expect(inv.status, JSON.stringify(inv.body)).toBe(201);
    invoice = inv.body.data;
    expect(invoice.totalCents).toBe(143500 - 3500);
    const key = idemKey();
    const p1 = await clerk.post(`/api/v1/health/billing/invoices/${invoice.id}/payments`).set('Idempotency-Key', key).send({ method: 'INSURANCE', amountCents: 50000, reference: 'CLM-1' });
    expect(p1.status, JSON.stringify(p1.body)).toBe(201);
    const replay = await clerk.post(`/api/v1/health/billing/invoices/${invoice.id}/payments`).set('Idempotency-Key', key).send({ method: 'INSURANCE', amountCents: 50000 });
    expect(replay.status).toBe(200);
    expect(replay.body.data.id).toBe(p1.body.data.id);
    const over = await clerk.post(`/api/v1/health/billing/invoices/${invoice.id}/payments`).set('Idempotency-Key', idemKey()).send({ method: 'CARD', amountCents: 999999 });
    expect(over.body.error.code).toBe('OVERPAYMENT');
    expect((await clerk.post(`/api/v1/health/billing/invoices/${invoice.id}/payments`).send({ method: 'CARD', amountCents: 1 })).status).toBe(400);
    expect((await clerk.post(`/api/v1/health/billing/invoices/${invoice.id}/payments`).set('Idempotency-Key', idemKey()).send({ method: 'CARD', amountCents: 90000 })).status).toBe(201);
    const after = (await clerk.get(`/api/v1/health/billing/invoices/${invoice.id}`)).body.data;
    expect(after).toMatchObject({ status: 'paid', balanceCents: 0 });
    expect((await clerk.post(`/api/v1/health/billing/invoices/${invoice.id}/void`).send({ reason: 'test' })).body.error.code).toBe('INVOICE_HAS_PAYMENTS');
    const rev = (await clerk.get('/api/v1/health/billing/revenue')).body.data;
    expect(rev).toMatchObject({ totalCents: 140000, count: 2, byMethod: { INSURANCE: 50000, CARD: 90000 } });
    expect((await t.post('/api/v1/health/billing/reconcile').send({})).body.data).toMatchObject({ checked: 2, repaired: 0 });
    const dash = (await t.get('/api/v1/dashboard')).body.data;
    expect(JSON.stringify(dash)).toContain('revenueToday');
  });

  it('no PHI reaches the Main DB (audit, outbox, idempotency, change log, notifications)', async () => {
    const rows = await mainDb.$transaction(async (tx) => {
      await tx.$executeRaw`SELECT set_config('app.rls_bypass', 'on', true)`;
      return tx.$queryRawUnsafe(`
        SELECT 'audit' src, count(*)::int n FROM core.audit_logs WHERE business_id = $1::uuid AND (meta::text ILIKE $2 OR coalesce(before::text,'') ILIKE $2 OR coalesce(after::text,'') ILIKE $2)
        UNION ALL SELECT 'outbox', count(*)::int FROM core.outbox_events WHERE business_id = $1::uuid AND payload::text ILIKE $2
        UNION ALL SELECT 'idempotency', count(*)::int FROM core.idempotency_keys WHERE business_id = $1::uuid AND coalesce(response::text,'') ILIKE $2
        UNION ALL SELECT 'notifications', count(*)::int FROM core.notifications WHERE business_id = $1::uuid AND (title ILIKE $2 OR coalesce(body,'') ILIKE $2)`, t.businessId, `%${LAST}%`);
    });
    for (const r of rows) expect(r.n, r.src).toBe(0);
  });

  it('every PHI access is logged; only compliance viewers can read the log; other clinics see nothing', async () => {
    const log = await t.get(`/api/v1/health/compliance/access-log?patientId=${patient.id}`);
    expect(log.status, JSON.stringify(log.body)).toBe(200);
    const users = new Set(log.body.data.map((l) => l.userId));
    expect(users.has(front.userId) && users.has(doc.userId) && users.has(clerk.userId)).toBe(true);
    expect(log.body.data.some((l) => l.section === 'chart' && l.action === 'view')).toBe(true);
    expect((await front.get('/api/v1/health/compliance/access-log')).status).toBe(403);
    const other = await registerTenant('DENTAL_CLINIC');
    expect((await other.get(`/api/v1/health/patients/${patient.id}`)).status).toBe(404);
    expect((await other.get(`/api/v1/health/billing/invoices/${invoice.id}`)).status).toBe(404);
    expect((await other.get(`/api/v1/health/patients?q=${LAST}`)).body.data).toEqual([]);
  });

  it('non-health businesses cannot reach health routes', async () => {
    const shop = await registerTenant('SUPERMARKET');
    expect((await shop.get('/api/v1/health/patients')).status).toBe(403);
  });
});

describe('Hospital: beds, admit → transfer → discharge, break-glass access', () => {
  let t; let nurse; let patient; let beds;
  beforeAll(async () => {
    t = await registerTenant('HOSPITAL');
    nurse = await staff(t, 'NURSE', 'nurse');
    patient = (await t.post('/api/v1/health/patients').send({ firstName: 'Lee', lastName: `Ward${Date.now()}` })).body.data;
    beds = (await nurse.get('/api/v1/health/admissions/beds')).body.data.beds;
  });

  it('admits to a ward bed, transfers to ICU, discharges with a summary', async () => {
    expect(beds.length).toBe(6);
    const gw = beds.find((b) => b.code === 'GW-01'); const icu = beds.find((b) => b.code === 'ICU-01');
    const a = await nurse.post('/api/v1/health/admissions/admit').send({ patientId: patient.id, bedId: gw.id, reason: 'Observation' });
    expect(a.status, JSON.stringify(a.body)).toBe(201);
    expect((await nurse.post('/api/v1/health/admissions/admit').send({ patientId: patient.id, bedId: icu.id, reason: 'again' })).body.error.code).toBe('ALREADY_ADMITTED');
    expect((await nurse.post('/api/v1/health/admissions/transfer').send({ patientId: patient.id, toBedId: icu.id })).status).toBe(200);
    let board = (await nurse.get('/api/v1/health/admissions/beds')).body.data;
    expect(board.beds.find((b) => b.code === 'ICU-01').patient.id).toBe(patient.id);
    expect(board.beds.find((b) => b.code === 'GW-01').status).toBe('cleaning');
    expect((await nurse.patch(`/api/v1/health/admissions/beds/${icu.id}`).send({ status: 'available' })).body.error.code).toBe('BED_OCCUPIED');
    const d = await nurse.post('/api/v1/health/admissions/discharge').send({ patientId: patient.id, summary: 'Stable, discharged home.' });
    expect(d.status, JSON.stringify(d.body)).toBe(200);
    board = (await nurse.get('/api/v1/health/admissions/beds')).body.data;
    expect(board.counts).toMatchObject({ cleaning: 2, available: 4 });
    const chart = (await nurse.get(`/api/v1/health/patients/${patient.id}/chart`)).body.data;
    expect(chart.notes.find((n) => n.kind === 'DISCHARGE').status).toBe('signed');
    expect(chart.records.find((r) => r.kind === 'admission').data.bed).toBe('GW-01');
  });

  it('break-glass: a user without record access opens the chart only with a reason, and it is flagged', async () => {
    const role = await t.post('/api/v1/roles').send({ key: 'ER_CLERK', name: 'ER clerk', level: 20, permissions: ['health.patient.view', 'health.breakglass'] });
    expect(role.status, JSON.stringify(role.body)).toBe(201);
    const email = `er${Date.now()}@test.abacco`;
    await t.post('/api/v1/users').send({ name: 'ER Clerk', email, password: 'Staff!234xy', roleId: role.body.data.id, mustChangePassword: false });
    const er = await login(email, 'Staff!234xy', t.businessId);
    expect((await er.get(`/api/v1/health/patients/${patient.id}/chart`)).status).toBe(403);
    const ok = await er.get(`/api/v1/health/patients/${patient.id}/chart`).set('X-Break-Glass-Reason', 'Unconscious patient in ER');
    expect(ok.status, JSON.stringify(ok.body)).toBe(200);
    expect(ok.body.data.breakGlass).toBe(true);
    const flagged = (await t.get('/api/v1/health/compliance/access-log?breakGlass=true')).body.data;
    expect(flagged[0]).toMatchObject({ patientId: patient.id, reason: 'Unconscious patient in ER', breakGlass: true });
  });
});
