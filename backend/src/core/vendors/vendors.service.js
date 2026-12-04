import { withTenant } from '../../shared/db/transaction.js';
import { BusinessRuleError, ConflictError, NotFoundError } from '../../shared/errors/index.js';
import { writeAudit } from '../audit/audit.service.js';
import { vendorsRepository as repo } from './vendors.repository.js';

/** Public helper for other features (purchasing): an active, not deleted supplier of this business, or a 404 / rule error. */
export async function requireActiveSupplier(tx, ctx, id) {
  const s = await repo.findById(tx, ctx, id);
  if (!s) throw new NotFoundError('Supplier');
  if (!s.isActive) throw new BusinessRuleError(`${s.name} is switched off. Switch the supplier on before ordering.`, 'SUPPLIER_INACTIVE');
  return s;
}

async function assertUniqueName(tx, ctx, name, exceptId) {
  if (name && (await repo.byName(tx, ctx, name.trim(), exceptId))) throw new ConflictError(`A supplier called ${name.trim()} already exists.`, 'SUPPLIER_EXISTS');
}

const clean = (input) => Object.fromEntries(Object.entries(input).map(([k, v]) => [k, typeof v === 'string' && k !== 'name' && v.trim() === '' ? null : v]));

export const vendorsService = {
  /** Suppliers with their open purchase orders (count and value), for the supplier cards. */
  list: (ctx, { active, ...q }) => withTenant(ctx, async (tx) => {
    const page = await repo.list(tx, ctx, { ...q, filters: active === undefined ? {} : { isActive: active } });
    const open = new Map((await repo.openSummary(tx, ctx)).map((r) => [r.supplierId, { openOrders: r._count._all, openValueCents: Number(r._sum.totalCents || 0) }]));
    return { ...page, data: page.data.map((s) => ({ ...s, openOrders: 0, openValueCents: 0, ...open.get(s.id) })) };
  }),
  get: (ctx, id) => withTenant(ctx, async (tx) => {
    const s = await repo.findById(tx, ctx, id);
    if (!s) throw new NotFoundError('Supplier');
    return { data: { ...s, history: await repo.history(tx, ctx, id) } };
  }),
  create: (ctx, input) => withTenant(ctx, async (tx) => {
    await assertUniqueName(tx, ctx, input.name);
    const s = await repo.create(tx, ctx, clean(input));
    await writeAudit(tx, ctx, 'supplier.created', { entity: 'supplier', entityId: s.id, after: { name: s.name } });
    return { data: s };
  }),
  update: (ctx, id, input) => withTenant(ctx, async (tx) => {
    const before = await repo.findById(tx, ctx, id);
    if (!before) throw new NotFoundError('Supplier');
    await assertUniqueName(tx, ctx, input.name, id);
    const s = await repo.update(tx, ctx, id, clean(input));
    await writeAudit(tx, ctx, 'supplier.updated', { entity: 'supplier', entityId: id, before: { name: before.name, isActive: before.isActive }, after: { name: s.name, isActive: s.isActive } });
    return { data: s };
  }),
  /** Soft delete. Blocked while the supplier has open purchase orders; their history is kept. */
  remove: (ctx, id) => withTenant(ctx, async (tx) => {
    const s = await repo.findById(tx, ctx, id);
    if (!s) throw new NotFoundError('Supplier');
    const open = await repo.openCount(tx, ctx, id);
    if (open) throw new BusinessRuleError(`${s.name} has ${open} open purchase order${open === 1 ? '' : 's'}. Receive, close or cancel ${open === 1 ? 'it' : 'them'} first.`, 'SUPPLIER_HAS_OPEN_PO', { openOrders: open });
    await repo.remove(tx, ctx, id);
    await writeAudit(tx, ctx, 'supplier.deleted', { entity: 'supplier', entityId: id, before: { name: s.name } });
    return { data: { id } };
  }),
};
