/** Platform Admin permissions (separate from tenant permissions). */
export const PLATFORM_PERMISSIONS = [
  'dashboard.view', 'accounts.view', 'accounts.manage', 'accounts.suspend', 'businesses.manage', 'platforms.manage', 'plans.view', 'plans.manage',
  'subscriptions.view', 'subscriptions.manage', 'invoices.manage', 'admins.manage', 'announcements.manage', 'support.view', 'support.manage',
  'audit.view', 'security.view', 'monitoring.view', 'system.manage', 'impersonate',
];
export const PLATFORM_ROLE_PERMISSIONS = {
  SUPER_ADMIN: ['*'],
  ADMIN: PLATFORM_PERMISSIONS.filter((p) => !['admins.manage', 'system.manage'].includes(p)),
  SUPPORT: ['dashboard.view', 'accounts.view', 'plans.view', 'subscriptions.view', 'support.view', 'support.manage', 'audit.view', 'monitoring.view', 'impersonate'],
  FINANCE: ['dashboard.view', 'accounts.view', 'plans.view', 'plans.manage', 'subscriptions.view', 'subscriptions.manage', 'invoices.manage', 'audit.view'],
  VIEWER: PLATFORM_PERMISSIONS.filter((p) => p.endsWith('.view')),
};
export function platformCan(admin, permission) {
  const perms = [...(PLATFORM_ROLE_PERMISSIONS[admin.role] || []), ...(admin.permissions || [])];
  return perms.includes('*') || perms.includes(permission);
}
