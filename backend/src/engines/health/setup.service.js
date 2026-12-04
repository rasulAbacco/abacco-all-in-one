import { NotFoundError, ConflictError } from '../../shared/errors/index.js';
import { withHealth } from './health.db.js';

/** Providers (doctors, dentists, therapists) and the fee schedule. No PHI here. */
export const setupService = {
  providers: (ctx) => withHealth(ctx, async (tx) => ({ data: await tx.provider.findMany({ where: { businessId: ctx.businessId }, orderBy: { name: 'asc' } }) })),
  createProvider: (ctx, input) => withHealth(ctx, async (tx) => ({ data: await tx.provider.create({ data: { ...input, accountId: ctx.accountId, businessId: ctx.businessId } }) })),
  updateProvider: (ctx, id, input) => withHealth(ctx, async (tx) => {
    if (!(await tx.provider.findFirst({ where: { id, businessId: ctx.businessId } }))) throw new NotFoundError('Provider');
    return { data: await tx.provider.update({ where: { id }, data: input }) };
  }),
  services: (ctx, { category }) => withHealth(ctx, async (tx) => ({ data: await tx.healthService.findMany({ where: { businessId: ctx.businessId, ...(category ? { category } : {}) }, orderBy: [{ category: 'asc' }, { code: 'asc' }] }) })),
  createService: (ctx, input) => withHealth(ctx, async (tx) => {
    if (await tx.healthService.findFirst({ where: { businessId: ctx.businessId, code: input.code } })) throw new ConflictError(`Code ${input.code} already exists.`, 'CODE_EXISTS');
    return { data: await tx.healthService.create({ data: { ...input, accountId: ctx.accountId, businessId: ctx.businessId } }) };
  }),
  updateService: (ctx, id, input) => withHealth(ctx, async (tx) => {
    if (!(await tx.healthService.findFirst({ where: { id, businessId: ctx.businessId } }))) throw new NotFoundError('Service');
    return { data: await tx.healthService.update({ where: { id }, data: input }) };
  }),
};
