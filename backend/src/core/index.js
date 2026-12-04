import { mount } from '../api/v1/mount.js';
import { businessRoutes } from './businesses/businesses.routes.js';
import { usersRoutes } from './users/users.routes.js';
import { rolesRoutes, overridesRoutes } from './roles-permissions/roles.routes.js';
import { auditRoutes } from './audit/audit.routes.js';
import { notificationsRoutes } from './notifications/notifications.routes.js';
import { subscriptionsRoutes } from './subscriptions/subscriptions.routes.js';
import { coreFeatureMounts } from './features.js';

/** Mounts every core feature under /api/v1 (tenant scope). Core never imports engines. */
export function mountCore(v1) {
  mount(v1, '/subscription', subscriptionsRoutes, { always: true });
  mount(v1, '/business', businessRoutes);
  mount(v1, '/users', usersRoutes);
  mount(v1, '/roles', rolesRoutes);
  mount(v1, '/overrides', overridesRoutes, { sell: true });
  mount(v1, '/audit', auditRoutes, { modules: ['audit'] });
  mount(v1, '/notifications', notificationsRoutes, { sell: true });
  for (const [path, routes, opts] of coreFeatureMounts()) mount(v1, path, routes, opts);
}
