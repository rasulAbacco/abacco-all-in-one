import { withTenant } from '../../shared/db/transaction.js';
import { BusinessRuleError, NotFoundError } from '../../shared/errors/index.js';
import { nextNumber } from '../../shared/utils/numbers.js';
import { todayIn } from '../../shared/utils/dates.js';
import { can } from '../../shared/middleware/authorize.js';
import { writeAudit } from '../audit/audit.service.js';
import { recordCashMovement, resolveCashSession } from '../cash-register/cash.service.js';
import { expensesRepository as repo } from './expenses.repository.js';
import { EXPENSE_PERMISSIONS as P } from './expenses.permissions.js';

/** Expenses are never deleted: they are voided (financial record rule). */
export const expensesService = {
  list: (ctx, q) => withTenant(ctx, (tx) => repo.list(tx, ctx, q)),
  get: (ctx, id) => withTenant(ctx, async (tx) => {
    const e = await repo.get(tx, ctx, id);
    if (!e) throw new NotFoundError('Expense');
    return { data: e };
  }),
  create: (ctx, { payFromDrawer, registerId, ...input }) => withTenant(ctx, async (tx) => {
    if (!(await repo.category(tx, ctx, input.categoryId))) throw new NotFoundError('Expense category');
    const autoApprove = can(ctx, P.approve);
    const number = await nextNumber(tx, ctx.businessId, 'expense', 'EXP');
    const e = await repo.create(tx, ctx, { ...input, spentOn: new Date(input.spentOn), number, createdById: ctx.userId, status: autoApprove ? 'approved' : 'pending', ...(autoApprove ? { approvedById: ctx.userId, approvedAt: new Date() } : {}) });
    if (payFromDrawer) {
      if (input.method !== 'CASH') throw new BusinessRuleError('Only cash expenses can be paid from the drawer.', 'NOT_CASH');
      const s = await resolveCashSession(tx, ctx, registerId, { required: true });
      await recordCashMovement(tx, ctx, s.id, { type: 'payout', amountCents: input.amountCents + (input.taxCents || 0), reason: `${number} ${input.description}`, refType: 'expense', refId: e.id });
    }
    await writeAudit(tx, ctx, 'expense.created', { entity: 'expense', entityId: e.id, after: { number, amountCents: input.amountCents, status: e.status } });
    return { data: e };
  }),
  update: (ctx, id, input) => withTenant(ctx, async (tx) => {
    const e = await repo.get(tx, ctx, id);
    if (!e) throw new NotFoundError('Expense');
    if (e.status !== 'pending') throw new BusinessRuleError('Only pending expenses can be edited.', 'EXPENSE_LOCKED');
    const out = await repo.update(tx, ctx, id, { ...input, ...(input.spentOn ? { spentOn: new Date(input.spentOn) } : {}) });
    await writeAudit(tx, ctx, 'expense.updated', { entity: 'expense', entityId: id, before: { amountCents: e.amountCents, description: e.description }, after: input });
    return { data: out };
  }),
  decide: (ctx, id, { decision, note }) => withTenant(ctx, async (tx) => {
    const e = await repo.get(tx, ctx, id);
    if (!e) throw new NotFoundError('Expense');
    if (e.status !== 'pending') throw new BusinessRuleError('This expense was already decided.', 'EXPENSE_DECIDED');
    if (e.createdById === ctx.userId && !ctx.permissions.includes('*')) throw new BusinessRuleError('You cannot approve your own expense.', 'SELF_APPROVAL');
    const out = await repo.update(tx, ctx, id, { status: decision, approvedById: ctx.userId, approvedAt: new Date() });
    await writeAudit(tx, ctx, `expense.${decision}`, { entity: 'expense', entityId: id, meta: { note } });
    return { data: out };
  }),
  void: (ctx, id, { reason }) => withTenant(ctx, async (tx) => {
    const e = await repo.get(tx, ctx, id);
    if (!e) throw new NotFoundError('Expense');
    if (e.status === 'voided') throw new BusinessRuleError('Already voided.', 'EXPENSE_VOIDED');
    const out = await repo.update(tx, ctx, id, { status: 'voided', voidedAt: new Date() });
    await writeAudit(tx, ctx, 'expense.voided', { entity: 'expense', entityId: id, before: { status: e.status, amountCents: e.amountCents }, meta: { reason } });
    return { data: out };
  }),
  categories: (ctx) => withTenant(ctx, async (tx) => ({ data: await repo.categories(tx, ctx) })),
  createCategory: (ctx, input) => withTenant(ctx, async (tx) => ({ data: await repo.createCategory(tx, ctx, input) })),
  updateCategory: (ctx, id, input) => withTenant(ctx, async (tx) => {
    if (!(await repo.category(tx, ctx, id))) throw new NotFoundError('Expense category');
    return { data: await repo.updateCategory(tx, ctx, id, input) };
  }),
  summary: (ctx, { from, to }) => withTenant(ctx, async (tx) => {
    const today = todayIn(ctx.timezone || 'UTC');
    const rows = await repo.summary(tx, ctx, from || `${today.slice(0, 8)}01`, to || today);
    return { data: { byCategory: rows, totalCents: rows.reduce((s, r) => s + Number(r.amountCents), 0) } };
  }),
};
