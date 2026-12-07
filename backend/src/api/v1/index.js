import { Router } from 'express';
import { mediaRoutes } from '../../core/files/files.routes.js';
import { createAuthenticate } from '../../shared/middleware/authenticate.js';
import { createTenant } from '../../shared/middleware/tenant.js';
import { asyncHandler as h } from '../../shared/middleware/asyncHandler.js';
import { loadAuthUser } from '../../core/auth/auth.service.js';
import { loadTenantContext } from '../../core/businesses/tenantContext.service.js';
import { publicAuthRoutes, privateAuthRoutes, tenantAuthRoutes } from '../../core/auth/auth.routes.js';
import { authController } from '../../core/auth/auth.controller.js';
import { onboardingRoutes } from '../../core/onboarding/onboarding.routes.js';
import { devicePublicRoutes } from '../../core/devices/devices.routes.js';
import { accountBusinessRoutes } from '../../core/businesses/businesses.routes.js';
import { businessesController } from '../../core/businesses/businesses.controller.js';
import { overrideTokenMiddleware } from '../../core/roles-permissions/overrides.service.js';
import { mountCore } from '../../core/index.js';
import { publicSubscriptionRoutes } from '../../core/subscriptions/subscriptions.routes.js';
import { mountEngines, mountPublicEngines } from '../../engines/index.js';

export function buildApiV1() {
  const v1 = Router();
  const authenticate = createAuthenticate({ loadUser: loadAuthUser });
  const tenant = createTenant({ loadContext: loadTenantContext });

  // Public
  v1.use('/auth', publicAuthRoutes());
  v1.use('/auth', onboardingRoutes);
  v1.use('/device', devicePublicRoutes);
  v1.use('/media', mediaRoutes);
  v1.use('/public', publicSubscriptionRoutes); // marketing site: plan prices, no sign-in
  mountPublicEngines(v1); // self-order kiosk / table QR: own credentials, never staff tokens

  // Authenticated, account level
  v1.use(authenticate);
  v1.use('/auth', privateAuthRoutes());
  v1.get('/me', h(authController.me));
  v1.use('/businesses', accountBusinessRoutes);

  // Tenant level: X-Business-Id → access row → ctx
  v1.use(tenant, overrideTokenMiddleware);
  v1.get('/me/entitlements', h(businessesController.entitlements));
  v1.use('/auth', tenantAuthRoutes());
  mountCore(v1);
  mountEngines(v1);
  return v1;
}
