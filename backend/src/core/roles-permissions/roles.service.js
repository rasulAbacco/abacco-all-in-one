import { mainDb } from '../../shared/db/mainClient.js';
import { withTenant } from '../../shared/db/transaction.js';
import { PERMISSIONS } from '../../shared/config/permissions.js';
import { MODULES } from '../../shared/config/modules.js';
import { BusinessRuleError, ForbiddenError, NotFoundError } from '../../shared/errors/index.js';
import { writeAudit } from '../audit/audit.service.js';
import { invalidateTenantContext } from '../businesses/tenantContext.service.js';
import { rolesRepository as repo } from './roles.repository.js';

export const rolesService = {
  list: async (ctx) => ({ data: (await repo.list(mainDb, ctx)).map(({ _count, ...r }) => ({ ...r, users: _count.access })) }),

  /** Catalogue grouped by module, limited to modules of this business's engine. */
  catalogue(ctx) {
    const groups = {};
    for (const [key, label] of Object.entries(PERMISSIONS)) {
      const mod = key.split('.')[0];
      const engineOk = !['food', 'retail', 'hotel', 'liquor', 'health'].includes(mod) || mod === ctx.engine || (ctx.engine === 'special' && ['hotel', 'liquor'].includes(mod));
      if (!engineOk) continue;
      (groups[mod] ||= []).push({ key, label });
    }
    return { data: { groups, modules: MODULES } };
  },

  async create(ctx, input) {
    if (input.level >= ctx.role.level) throw new ForbiddenError('A new role must be below your own level.', 'ROLE_LEVEL');
    const role = await repo.create(mainDb, { ...input, accountId: ctx.accountId, businessId: ctx.businessId, isSystem: false });
    await withTenant(ctx, (tx) => writeAudit(tx, ctx, 'role.created', { entity: 'role', entityId: role.id, after: input }));
    return { data: role };
  },

  async update(ctx, id, input) {
    const role = await repo.find(mainDb, ctx, id);
    if (!role) throw new NotFoundError('Role');
    if (role.key === 'OWNER') throw new ForbiddenError('The Super Admin role cannot be changed.', 'OWNER_PROTECTED');
    if (role.level >= ctx.role.level || (input.level ?? 0) >= ctx.role.level) throw new ForbiddenError('You can only edit roles below your own.', 'ROLE_LEVEL');
    const data = await repo.update(mainDb, id, input);
    await withTenant(ctx, (tx) => writeAudit(tx, ctx, 'role.updated', { entity: 'role', entityId: id, before: { permissions: role.permissions, level: role.level }, after: input }));
    invalidateTenantContext();
    return { data };
  },

  async remove(ctx, id) {
    const role = await repo.find(mainDb, ctx, id);
    if (!role) throw new NotFoundError('Role');
    if (role.isSystem) throw new BusinessRuleError('Default roles cannot be deleted.', 'ROLE_SYSTEM');
    if (role._count.access > 0) throw new BusinessRuleError('Move users to another role first.', 'ROLE_IN_USE');
    await repo.remove(mainDb, id);
    await withTenant(ctx, (tx) => writeAudit(tx, ctx, 'role.deleted', { entity: 'role', entityId: id }));
    return { data: { ok: true } };
  },
};
