import { Router } from 'express';
import { asyncHandler } from '../shared/middleware/asyncHandler.js';
import { validate } from '../shared/middleware/validate.js';
import { platformAuthenticate, platformAuthorize as can, platformIpAllowlist, requireMfaComplete } from './shared/platformAuth.middleware.js';
import { platformAuthRoutes } from './auth/platformAuth.routes.js';
import { platformDashboardService as dash } from './dashboard/dashboard.service.js';
import { accountsService as acc } from './accounts/accounts.service.js';
import { platformCatalogService as cat } from './catalog/catalog.service.js';
import { billingService as bill } from './billing/billing.service.js';
import { adminUsersService as admins } from './admin-users/adminUsers.service.js';
import { communicationsService as comms } from './communications/communications.service.js';
import { platformAuditService as audit } from './audit/audit.service.js';
import { monitoringService as mon } from './monitoring/monitoring.service.js';
import { systemService as sys } from './system/system.service.js';
import { impersonationService as imp } from './impersonation/impersonation.service.js';
import * as v from './platform.validation.js';

/** Controller helper: services do the work, handlers only map req → service → JSON. */
const h = (fn, status = 200) => asyncHandler(async (req, res) => res.status(status).json(await fn(req)));
const Q = (req) => req.valid?.query || {};
const B = (req) => req.valid?.body || {};

/**
 * Platform Admin API (/platform/api/v1). Separate login (PLATFORM_JWT_SECRET, aud "platform"), MFA,
 * optional IP allowlist, its own permissions. Customer tokens are rejected here.
 */
export function buildPlatformApi() {
  const r = Router();
  r.use(platformIpAllowlist);
  r.use('/auth', platformAuthRoutes);
  r.use(platformAuthenticate, requireMfaComplete);

  r.get('/dashboard', can('dashboard.view'), h(() => dash.get()));

  r.get('/accounts', can('accounts.view'), validate({ query: v.accountsQuery }), h((req) => acc.list(Q(req))));
  r.post('/accounts', can('accounts.manage'), validate({ body: v.accountCreate }), h((req) => acc.create(req, B(req)), 201));
  r.get('/accounts/:id', can('accounts.view'), h((req) => acc.get(req.params.id)));
  r.patch('/accounts/:id', can('accounts.manage'), validate({ body: v.accountUpdate }), h((req) => acc.update(req, req.params.id, B(req))));
  r.post('/accounts/:id/status', can('accounts.suspend'), validate({ body: v.accountStatus }), h((req) => acc.setStatus(req, req.params.id, B(req))));
  r.get('/businesses', can('accounts.view'), validate({ query: v.businessesQuery }), h((req) => acc.businesses(Q(req))));
  r.patch('/businesses/:id', can('businesses.manage'), validate({ body: v.businessUpdate }), h((req) => acc.updateBusiness(req, req.params.id, B(req))));
  r.put('/businesses/:id/modules/:key', can('businesses.manage'), validate({ body: v.moduleSet }), h((req) => acc.setModule(req, req.params.id, req.params.key, B(req).enabled)));

  r.get('/platforms', can('accounts.view', 'platforms.manage'), h(() => cat.platforms()));
  r.patch('/platforms/:key', can('platforms.manage'), validate({ body: v.platformUpdate }), h((req) => cat.updatePlatform(req, req.params.key, B(req))));
  r.get('/engines', can('accounts.view', 'platforms.manage'), h(() => cat.engines()));
  r.patch('/engines/:key', can('platforms.manage'), validate({ body: v.engineUpdate }), h((req) => cat.updateEngine(req, req.params.key, B(req))));
  r.get('/modules', can('plans.view', 'platforms.manage'), h(async () => cat.modules()));
  r.get('/plans', can('plans.view'), h((req) => cat.plans({ includeArchived: req.query.archived === 'true' })));
  r.post('/plans', can('plans.manage'), validate({ body: v.planCreate }), h((req) => cat.createPlan(req, B(req)), 201));
  r.patch('/plans/:id', can('plans.manage'), validate({ body: v.planUpdate }), h((req) => cat.updatePlan(req, req.params.id, B(req))));

  r.get('/subscriptions', can('subscriptions.view'), validate({ query: v.subsQuery }), h((req) => bill.subscriptions(Q(req))));
  r.get('/subscriptions/:id', can('subscriptions.view'), h((req) => bill.get(req.params.id)));
  r.post('/subscriptions/:id/plan', can('subscriptions.manage'), validate({ body: v.changePlan }), h((req) => bill.changePlan(req, req.params.id, B(req))));
  r.post('/subscriptions/:id/extend', can('subscriptions.manage'), validate({ body: v.extend }), h((req) => bill.extend(req, req.params.id, B(req))));
  r.post('/subscriptions/:id/payments', can('invoices.manage'), validate({ body: v.recordPayment }), h((req) => bill.recordPayment(req, req.params.id, B(req)), 201));
  r.post('/subscriptions/:id/status', can('subscriptions.manage'), validate({ body: v.subStatus }), h((req) => bill.setStatus(req, req.params.id, B(req))));
  r.put('/subscriptions/:id/overrides', can('subscriptions.manage'), validate({ body: v.overrides }), h((req) => bill.setOverrides(req, req.params.id, B(req))));
  r.get('/invoices', can('subscriptions.view'), validate({ query: v.invoicesQuery }), h((req) => bill.invoices(Q(req))));
  r.get('/coupons', can('plans.view'), h(() => bill.coupons()));
  r.post('/coupons', can('plans.manage'), validate({ body: v.couponBody }), h((req) => bill.createCoupon(req, B(req)), 201));
  r.patch('/coupons/:id', can('plans.manage'), validate({ body: v.couponUpdate }), h((req) => bill.updateCoupon(req, req.params.id, B(req))));

  r.get('/admins', can('admins.manage'), h(() => admins.list()));
  r.post('/admins', can('admins.manage'), validate({ body: v.adminCreate }), h((req) => admins.create(req, B(req)), 201));
  r.patch('/admins/:id', can('admins.manage'), validate({ body: v.adminUpdate }), h((req) => admins.update(req, req.params.id, B(req))));
  r.post('/admins/:id/password', can('admins.manage'), validate({ body: v.adminPassword }), h((req) => admins.resetPassword(req, req.params.id, B(req))));

  r.get('/announcements', can('announcements.manage', 'support.view'), h(() => comms.announcements()));
  r.post('/announcements', can('announcements.manage'), validate({ body: v.announcementBody }), h((req) => comms.createAnnouncement(req, B(req)), 201));
  r.patch('/announcements/:id', can('announcements.manage'), validate({ body: v.announcementBody.partial() }), h((req) => comms.updateAnnouncement(req, req.params.id, B(req))));
  r.get('/support/tickets', can('support.view'), validate({ query: v.ticketsQuery }), h((req) => comms.tickets(Q(req))));
  r.get('/support/tickets/:id', can('support.view'), h((req) => comms.ticket(req.params.id)));
  r.post('/support/tickets/:id/messages', can('support.manage'), validate({ body: v.ticketReply }), h((req) => comms.reply(req, req.params.id, B(req)), 201));
  r.patch('/support/tickets/:id', can('support.manage'), validate({ body: v.ticketUpdate }), h((req) => comms.updateTicket(req, req.params.id, B(req))));

  r.get('/audit', can('audit.view'), validate({ query: v.auditQuery }), h((req) => audit.internal(Q(req))));
  r.get('/audit/tenant', can('audit.view'), validate({ query: v.auditQuery }), h((req) => audit.tenant(Q(req))));
  r.get('/security/events', can('security.view', 'audit.view'), validate({ query: v.daysQuery }), h((req) => audit.security(Q(req))));

  r.get('/monitoring/jobs', can('monitoring.view'), validate({ query: v.jobsQuery }), h((req) => mon.jobs(Q(req))));
  r.get('/monitoring/errors', can('monitoring.view'), validate({ query: v.jobsQuery }), h((req) => mon.errors(Q(req))));
  r.get('/monitoring/api-usage', can('monitoring.view'), validate({ query: v.daysQuery }), h((req) => mon.apiUsage(Q(req))));
  r.get('/monitoring/database', can('monitoring.view'), h(() => mon.dbHealth()));
  r.get('/monitoring/backups', can('monitoring.view'), h(() => mon.backups()));
  r.get('/monitoring/system', can('monitoring.view'), h(async () => mon.system()));

  r.get('/system/maintenance', can('monitoring.view'), h(() => sys.maintenance()));
  r.put('/system/maintenance', can('system.manage'), validate({ body: v.maintenanceBody }), h((req) => sys.setMaintenance(req, B(req))));
  r.get('/system/flags', can('monitoring.view'), h(() => sys.flags()));
  r.put('/system/flags/:key', can('system.manage'), validate({ body: v.flagBody }), h((req) => sys.setFlag(req, req.params.key, B(req))));
  r.get('/system/integrations', can('monitoring.view'), h(() => sys.integrations()));
  r.patch('/system/integrations/:key', can('system.manage'), validate({ body: v.integrationBody }), h((req) => sys.setIntegration(req, req.params.key, B(req))));
  r.get('/system/settings', can('system.manage'), h(() => sys.settings()));
  r.put('/system/settings/:key', can('system.manage'), validate({ body: v.settingBody }), h((req) => sys.setSetting(req, req.params.key, B(req).value)));

  r.post('/impersonation', can('impersonate'), validate({ body: v.impersonateBody }), h((req) => imp.start(req, B(req)), 201));
  return r;
}
