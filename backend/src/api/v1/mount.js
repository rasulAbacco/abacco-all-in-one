import { moduleGuard } from '../../shared/middleware/moduleGuard.js';
import { planGuard } from '../../shared/middleware/planGuard.js';

/**
 * Mounts a tenant feature router with plan and module guards.
 * @param {import('express').Router} router
 * @param {string} path
 * @param {import('express').Router} routes
 * @param {{ modules?: string[], sell?: boolean, always?: boolean }} opts
 */
export function mount(router, path, routes, { modules = [], sell = false, always = false } = {}) {
  const chain = [planGuard({ sell, always })];
  if (modules.length) chain.push(moduleGuard(...modules));
  router.use(path, ...chain, routes);
}
