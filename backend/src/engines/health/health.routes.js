import { Router } from 'express';
import { z } from 'zod';
import { queryBool } from '../../shared/utils/zod.js';
import { asyncHandler as h } from '../../shared/middleware/asyncHandler.js';
import { authorize } from '../../shared/middleware/authorize.js';
import { validate } from '../../shared/middleware/validate.js';
import { patientsService as patients } from './patients.service.js';
import { setupService as setup } from './setup.service.js';
import { appointmentsService as appts } from './appointments.service.js';
import { clinicalService as clinical, RECORD_KINDS } from './clinical.service.js';
import { plansService as plans, consentService as consent } from './plans.service.js';
import { admissionsService as admissions } from './admissions.service.js';
import { billingService as billing, HEALTH_PAY_METHODS } from './billing.service.js';
import { complianceService as compliance } from './compliance.service.js';

const uuid = z.string().uuid();
const date = z.string().date();
const cents = z.number().int().min(0).max(1e9);
const idp = validate({ params: z.object({ id: uuid }) });
const j = (fn, status = 200) => h(async (req, res) => res.status(status).json(await fn(req)));
const P = { pView: 'health.patient.view', pManage: 'health.patient.manage', appt: 'health.appointment.manage', rView: 'health.record.view', rWrite: 'health.record.write', bill: 'health.billing.manage', audit: 'health.phi.audit.view', glass: 'health.breakglass' };

/** PHI responses must never be cached by browsers or proxies; break-glass reason is read from a header. */
export function phiHeaders(req, res, next) {
  res.set('Cache-Control', 'no-store');
  res.set('Pragma', 'no-cache');
  const reason = req.get('x-break-glass-reason');
  if (req.ctx && reason) req.ctx.breakGlassReason = String(reason).slice(0, 300);
  next();
}

const address = z.object({ line1: z.string().max(120).optional(), line2: z.string().max(120).optional(), city: z.string().max(80).optional(), state: z.string().max(40).optional(), postalCode: z.string().max(20).optional(), country: z.string().max(2).optional() });
const insurance = z.object({ payer: z.string().max(120), memberId: z.string().max(60), groupNumber: z.string().max(60).optional(), holderName: z.string().max(120).optional() }).nullable();
const patientBody = z.object({
  firstName: z.string().trim().min(1).max(80), lastName: z.string().trim().min(1).max(80), dateOfBirth: date.optional(), sex: z.enum(['female', 'male', 'other', 'unknown']).optional(),
  phone: z.string().max(30).optional(), email: z.string().email().max(160).optional(), address: address.optional(), insurance: insurance.optional(),
  allergies: z.array(z.string().max(80)).max(50).optional(), alerts: z.array(z.string().max(80)).max(20).optional(),
});
export const patientRoutes = Router();
patientRoutes.get('/', authorize(P.pView), validate({ query: z.object({ q: z.string().max(80).optional(), limit: z.coerce.number().int().min(1).max(100).default(30) }) }), j((req) => patients.search(req.ctx, req.valid.query)));
patientRoutes.post('/', authorize(P.pManage), validate({ body: patientBody }), j((req) => patients.create(req.ctx, req.valid.body), 201));
patientRoutes.get('/:id', authorize(P.pView), idp, j((req) => patients.get(req.ctx, req.params.id)));
patientRoutes.patch('/:id', authorize(P.pManage), idp, validate({ body: patientBody.partial().extend({ status: z.enum(['active', 'inactive', 'deceased']).optional() }) }), j((req) => patients.update(req.ctx, req.params.id, req.valid.body)));
patientRoutes.get('/:id/chart', authorize(P.rView, P.glass), idp, j((req) => clinical.chart(req.ctx, req.params.id)));
patientRoutes.get('/:id/records', authorize(P.rView, P.glass), idp, validate({ query: z.object({ kind: z.enum(Object.keys(RECORD_KINDS).concat('admission')).optional() }) }), j((req) => clinical.records(req.ctx, req.params.id, req.valid.query)));
patientRoutes.post('/:id/records', authorize(P.rWrite), idp, validate({ body: z.object({ kind: z.enum(Object.keys(RECORD_KINDS)), data: z.record(z.any()), encounterId: uuid.optional() }) }), j((req) => clinical.addRecord(req.ctx, req.params.id, req.valid.body), 201));

export const setupRoutes = Router();
const providerBody = z.object({ name: z.string().trim().min(2).max(120), userId: uuid.optional(), specialty: z.string().max(80).optional(), licenceNo: z.string().max(40).optional(), color: z.string().max(9).optional(), isActive: z.boolean().optional() });
const serviceBody = z.object({ code: z.string().trim().min(1).max(20), name: z.string().trim().min(2).max(160), category: z.string().max(60).optional(), feeCents: cents, durationMin: z.number().int().min(5).max(600).default(30), isActive: z.boolean().optional() });
setupRoutes.get('/providers', authorize(P.pView, P.appt), j((req) => setup.providers(req.ctx)));
setupRoutes.post('/providers', authorize('users.user.manage'), validate({ body: providerBody }), j((req) => setup.createProvider(req.ctx, req.valid.body), 201));
setupRoutes.patch('/providers/:id', authorize('users.user.manage'), idp, validate({ body: providerBody.partial() }), j((req) => setup.updateProvider(req.ctx, req.params.id, req.valid.body)));
setupRoutes.get('/services', authorize(P.pView, P.bill), validate({ query: z.object({ category: z.string().max(60).optional() }) }), j((req) => setup.services(req.ctx, req.valid.query)));
setupRoutes.post('/services', authorize(P.bill, 'catalog.product.manage'), validate({ body: serviceBody }), j((req) => setup.createService(req.ctx, req.valid.body), 201));
setupRoutes.patch('/services/:id', authorize(P.bill, 'catalog.product.manage'), idp, validate({ body: serviceBody.partial() }), j((req) => setup.updateService(req.ctx, req.params.id, req.valid.body)));

export const appointmentRoutes = Router();
appointmentRoutes.get('/', authorize(P.appt), validate({ query: z.object({ date: date.optional(), providerId: uuid.optional() }) }), j((req) => appts.list(req.ctx, req.valid.query)));
appointmentRoutes.post('/', authorize(P.appt), validate({ body: z.object({ patientId: uuid, providerId: uuid.optional(), serviceId: uuid.optional(), startsAt: z.string().datetime(), endsAt: z.string().datetime().optional(), resource: z.string().max(40).optional(), reason: z.string().max(300).optional() }) }), j((req) => appts.create(req.ctx, req.valid.body), 201));
appointmentRoutes.patch('/:id', authorize(P.appt), idp, validate({ body: z.object({ status: z.enum(['CONFIRMED', 'CHECKED_IN', 'IN_PROGRESS', 'COMPLETED', 'CANCELLED', 'NO_SHOW']).optional(), startsAt: z.string().datetime().optional(), endsAt: z.string().datetime().optional(), providerId: uuid.nullable().optional(), resource: z.string().max(40).nullable().optional(), reason: z.string().max(300).optional() }) }), j((req) => appts.update(req.ctx, req.params.id, req.valid.body)));

export const encounterRoutes = Router();
const noteContent = z.record(z.string().max(20000)).refine((o) => Object.keys(o).length > 0 && Object.keys(o).length <= 20, 'Note content needs 1–20 sections');
encounterRoutes.post('/', authorize(P.rWrite), validate({ body: z.object({ patientId: uuid, appointmentId: uuid.optional(), providerId: uuid.optional(), kind: z.enum(['visit', 'procedure', 'telehealth', 'emergency', 'follow_up']).default('visit') }) }), j((req) => clinical.startEncounter(req.ctx, req.valid.body), 201));
encounterRoutes.patch('/:id', authorize(P.rWrite), idp, validate({ body: z.object({ vitals: z.object({ bpSystolic: z.number().int().min(40).max(300).optional(), bpDiastolic: z.number().int().min(20).max(200).optional(), pulse: z.number().int().min(20).max(250).optional(), tempF: z.number().min(85).max(115).optional(), spo2: z.number().int().min(50).max(100).optional(), weightLb: z.number().min(0).max(1500).optional(), heightIn: z.number().min(0).max(110).optional() }) }) }), j((req) => clinical.updateEncounter(req.ctx, req.params.id, req.valid.body)));
encounterRoutes.post('/:id/close', authorize(P.rWrite), idp, j((req) => clinical.closeEncounter(req.ctx, req.params.id)));
encounterRoutes.post('/:id/notes', authorize(P.rWrite), idp, validate({ body: z.object({ kind: z.enum(['SOAP', 'PROGRESS', 'PROCEDURE', 'CONSULT']).default('SOAP'), content: noteContent }) }), j((req) => clinical.createNote(req.ctx, req.params.id, req.valid.body), 201));

export const noteRoutes = Router();
noteRoutes.patch('/:id', authorize(P.rWrite), idp, validate({ body: z.object({ content: noteContent }) }), j((req) => clinical.updateNote(req.ctx, req.params.id, req.valid.body)));
noteRoutes.post('/:id/sign', authorize(P.rWrite), idp, j((req) => clinical.signNote(req.ctx, req.params.id)));
noteRoutes.post('/:id/addendum', authorize(P.rWrite), idp, validate({ body: z.object({ content: noteContent }) }), j((req) => clinical.addendum(req.ctx, req.params.id, req.valid.body), 201));

export const planRoutes = Router();
planRoutes.post('/', authorize(P.rWrite), validate({ body: z.object({ patientId: uuid, title: z.string().trim().min(2).max(120), items: z.array(z.object({ serviceId: uuid, quantity: z.number().positive().max(100).optional(), toothNumber: z.string().max(3).optional() })).min(1).max(100) }) }), j((req) => plans.create(req.ctx, req.valid.body), 201));
planRoutes.post('/:id/status', authorize(P.rWrite), idp, validate({ body: z.object({ status: z.enum(['accepted', 'declined', 'in_progress', 'completed']) }) }), j((req) => plans.setStatus(req.ctx, req.params.id, req.valid.body)));

export const consentRoutes = Router();
consentRoutes.post('/', authorize(P.pManage, P.rWrite), validate({ body: z.object({ patientId: uuid, kind: z.enum(['treatment', 'privacy_notice', 'photo', 'telehealth', 'anesthesia', 'financial']), version: z.string().max(20).default('1') }) }), j((req) => consent.create(req.ctx, req.valid.body), 201));
consentRoutes.post('/:id/sign', authorize(P.pManage, P.rWrite), idp, validate({ body: z.object({ signatureRef: z.string().max(200) }) }), j((req) => consent.sign(req.ctx, req.params.id, req.valid.body)));
consentRoutes.post('/:id/revoke', authorize(P.pManage, P.rWrite), idp, j((req) => consent.revoke(req.ctx, req.params.id)));

export const admissionRoutes = Router();
admissionRoutes.get('/beds', authorize(P.rView, P.pView), validate({ query: z.object({ ward: z.string().max(40).optional() }) }), j((req) => admissions.beds(req.ctx, req.valid.query)));
admissionRoutes.post('/beds', authorize('users.user.manage'), validate({ body: z.object({ ward: z.string().trim().min(1).max(40), code: z.string().trim().min(1).max(20) }) }), j((req) => admissions.createBed(req.ctx, req.valid.body), 201));
admissionRoutes.patch('/beds/:id', authorize(P.rWrite), idp, validate({ body: z.object({ status: z.enum(['available', 'cleaning', 'maintenance', 'reserved']) }) }), j((req) => admissions.setBedStatus(req.ctx, req.params.id, req.valid.body)));
admissionRoutes.post('/admit', authorize(P.rWrite), validate({ body: z.object({ patientId: uuid, bedId: uuid, providerId: uuid.optional(), reason: z.string().trim().min(2).max(300) }) }), j((req) => admissions.admit(req.ctx, req.valid.body), 201));
admissionRoutes.post('/transfer', authorize(P.rWrite), validate({ body: z.object({ patientId: uuid, toBedId: uuid }) }), j((req) => admissions.transfer(req.ctx, req.valid.body)));
admissionRoutes.post('/discharge', authorize(P.rWrite), validate({ body: z.object({ patientId: uuid, summary: z.string().trim().min(5).max(20000) }) }), j((req) => admissions.discharge(req.ctx, req.valid.body)));

export const billingRoutes = Router();
billingRoutes.get('/invoices', authorize(P.bill), validate({ query: z.object({ patientId: uuid.optional(), status: z.enum(['open', 'partially_paid', 'paid', 'void']).optional() }) }), j((req) => billing.list(req.ctx, req.valid.query)));
billingRoutes.post('/invoices', authorize(P.bill), validate({ body: z.object({ patientId: uuid, encounterId: uuid.optional(), planId: uuid.optional(), discountCents: cents.default(0), insuranceCents: cents.default(0), lines: z.array(z.object({ serviceId: uuid.optional(), description: z.string().trim().min(2).max(160).optional(), unitCents: cents.optional(), quantity: z.number().positive().max(1000).optional(), toothNumber: z.string().max(3).optional() }).refine((l) => l.serviceId || (l.description && l.unitCents !== undefined), 'serviceId or description + unitCents')).max(100).default([]) }) }), j((req) => billing.create(req.ctx, req.valid.body), 201));
billingRoutes.get('/invoices/:id', authorize(P.bill), idp, j((req) => billing.get(req.ctx, req.params.id)));
billingRoutes.post('/invoices/:id/payments', authorize(P.bill), idp, validate({ body: z.object({ method: z.enum(HEALTH_PAY_METHODS), amountCents: z.number().int().positive().max(1e9), payer: z.enum(['patient', 'insurance', 'guarantor']).default('patient'), reference: z.string().max(80).optional() }) }), h(async (req, res) => {
  const key = req.get('idempotency-key');
  if (!key || key.length < 8 || key.length > 100) return res.status(400).json({ error: { code: 'IDEMPOTENCY_KEY_REQUIRED', message: 'Send an Idempotency-Key header.' } });
  const out = await billing.pay(req.ctx, req.params.id, req.valid.body, key);
  return res.status(out.data.replay ? 200 : 201).json(out);
}));
billingRoutes.post('/invoices/:id/void', authorize(P.bill), idp, validate({ body: z.object({ reason: z.string().trim().min(2).max(200) }) }), j((req) => billing.void(req.ctx, req.params.id, req.valid.body)));
billingRoutes.get('/revenue', authorize('reports.finance.view', P.bill), validate({ query: z.object({ from: date.optional(), to: date.optional() }) }), j((req) => billing.revenue(req.ctx, req.valid.query)));
billingRoutes.post('/reconcile', authorize('reports.finance.view'), validate({ body: z.object({ days: z.number().int().min(1).max(90).default(7) }) }), j((req) => billing.reconcileRevenue(req.ctx, req.valid.body)));

export const complianceRoutes = Router();
complianceRoutes.get('/access-log', authorize(P.audit), validate({ query: z.object({ patientId: uuid.optional(), userId: uuid.optional(), from: z.string().datetime().optional(), to: z.string().datetime().optional(), breakGlass: queryBool.optional(), limit: z.coerce.number().int().min(1).max(1000).default(200) }) }), j((req) => compliance.accessLog(req.ctx, req.valid.query)));
complianceRoutes.get('/summary', authorize(P.audit), j((req) => compliance.summary(req.ctx)));
