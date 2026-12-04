import { mount } from '../../api/v1/mount.js';
import { env } from '../../shared/config/env.js';
import { registerProvisioningHook } from '../../core/businesses/provisioning.service.js';
import { registerDashboardWidget } from '../../core/dashboard/dashboard.service.js';
import { dayRange, todayIn } from '../../shared/utils/dates.js';
import { withHealth } from './health.db.js';
import { phiHeaders, patientRoutes, setupRoutes, appointmentRoutes, encounterRoutes, noteRoutes, planRoutes, consentRoutes, admissionRoutes, billingRoutes, complianceRoutes } from './health.routes.js';
import { provisionHealth } from './health.provisioning.js';
import { HEALTH_DEMO } from './health.demo.js';
import { reconcileHealthRevenue } from './health.jobs.js';
import { registerJob } from '../../jobs/registry.js';

/** Health engine: Dental, Skin, General clinic, Hospital. All PHI in the Health DB; only amounts reach the Main DB. */
export const healthEngine = {
  key: 'health',
  mount(v1) {
    if (!env.HEALTH_ENABLED) return;
    v1.use('/health', phiHeaders);
    mount(v1, '/health/patients', patientRoutes, { modules: ['patients'] });
    mount(v1, '/health/setup', setupRoutes, { modules: ['patients'] });
    mount(v1, '/health/appointments', appointmentRoutes, { modules: ['appointments'] });
    mount(v1, '/health/encounters', encounterRoutes, { modules: ['encounters'] });
    mount(v1, '/health/notes', noteRoutes, { modules: ['clinicalNotes'] });
    mount(v1, '/health/treatment-plans', planRoutes, { modules: ['treatmentPlans'] });
    mount(v1, '/health/consents', consentRoutes, { modules: ['consent'] });
    mount(v1, '/health/admissions', admissionRoutes, { modules: ['admissions'] });
    mount(v1, '/health/billing', billingRoutes, { modules: ['healthBilling'], sell: true });
    mount(v1, '/health/compliance', complianceRoutes, { modules: ['healthCompliance'], always: true });
  },
  register() {
    if (!env.HEALTH_ENABLED) return;
    registerProvisioningHook('health', provisionHealth);
    registerJob({ name: 'health-revenue-reconcile', everyMinutes: 24 * 60, run: reconcileHealthRevenue });
    // Dashboard widgets return counts only (no PHI).
    registerDashboardWidget('health', 'appointmentsToday', async (_tx, ctx) => {
      if (!ctx.modules.includes('appointments')) return null;
      const { start, end } = dayRange(todayIn(ctx.timezone || 'UTC'), null, ctx.timezone || 'UTC');
      return withHealth(ctx, async (h) => Object.fromEntries((await h.appointment.groupBy({ by: ['status'], where: { businessId: ctx.businessId, startsAt: { gte: start, lt: end } }, _count: true })).map((r) => [r.status, r._count])));
    });
    registerDashboardWidget('health', 'beds', (_tx, ctx) => (ctx.modules.includes('admissions') ? withHealth(ctx, async (h) => Object.fromEntries((await h.bed.groupBy({ by: ['status'], where: { businessId: ctx.businessId }, _count: true })).map((r) => [r.status, r._count]))) : null));
    registerDashboardWidget('health', 'revenueToday', async (tx, ctx) => {
      const d = new Date(`${todayIn(ctx.timezone || 'UTC')}T00:00:00.000Z`);
      const r = await tx.revenueEntry.aggregate({ where: { businessId: ctx.businessId, date: d }, _sum: { amountCents: true } });
      return r._sum.amountCents || 0;
    });
  },
  demo: HEALTH_DEMO,
};
