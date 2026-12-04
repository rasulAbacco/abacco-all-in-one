import { cursorArgs, paginate } from '../../shared/utils/pagination.js';

export const expensesRepository = {
  async list(tx, ctx, { limit, cursor, from, to, categoryId, status, q }) {
    const where = {
      businessId: ctx.businessId, ...(categoryId ? { categoryId } : {}), ...(status ? { status } : {}),
      ...(from || to ? { spentOn: { ...(from ? { gte: new Date(from) } : {}), ...(to ? { lte: new Date(to) } : {}) } } : {}),
      ...(q ? { description: { contains: q, mode: 'insensitive' } } : {}),
    };
    const rows = await tx.expense.findMany({ where, orderBy: [{ spentOn: 'desc' }, { id: 'desc' }], include: { category: { select: { name: true } } }, ...cursorArgs({ limit, cursor }) });
    return paginate(rows, limit);
  },
  get: (tx, ctx, id) => tx.expense.findFirst({ where: { id, businessId: ctx.businessId }, include: { category: true } }),
  create: (tx, ctx, data) => tx.expense.create({ data: { ...data, accountId: ctx.accountId, businessId: ctx.businessId } }),
  update: (tx, ctx, id, data) => tx.expense.update({ where: { id, businessId: ctx.businessId }, data }),
  categories: (tx, ctx) => tx.expenseCategory.findMany({ where: { businessId: ctx.businessId }, orderBy: { name: 'asc' } }),
  category: (tx, ctx, id) => tx.expenseCategory.findFirst({ where: { id, businessId: ctx.businessId } }),
  createCategory: (tx, ctx, data) => tx.expenseCategory.create({ data: { ...data, accountId: ctx.accountId, businessId: ctx.businessId } }),
  updateCategory: (tx, ctx, id, data) => tx.expenseCategory.update({ where: { id, businessId: ctx.businessId }, data }),
  summary: (tx, ctx, start, end) => tx.$queryRaw`
    SELECT c.name AS category, COUNT(*)::int AS count, COALESCE(SUM(e.amount_cents + e.tax_cents),0)::bigint AS "amountCents"
    FROM core.expenses e JOIN core.expense_categories c ON c.id = e.category_id
    WHERE e.business_id = ${ctx.businessId}::uuid AND e.status = 'approved' AND e.spent_on >= ${start}::date AND e.spent_on <= ${end}::date
    GROUP BY c.name ORDER BY 3 DESC`,
};
