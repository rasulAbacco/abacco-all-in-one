export const rolesRepository = {
  list: (db, ctx) => db.role.findMany({ where: { accountId: ctx.accountId, OR: [{ businessId: ctx.businessId }, { businessId: null }] }, orderBy: { level: 'desc' }, include: { _count: { select: { access: true } } } }),
  find: (db, ctx, id) => db.role.findFirst({ where: { id, accountId: ctx.accountId, OR: [{ businessId: ctx.businessId }, { businessId: null }] }, include: { _count: { select: { access: true } } } }),
  create: (db, data) => db.role.create({ data }),
  update: (db, id, data) => db.role.update({ where: { id }, data }),
  remove: (db, id) => db.role.delete({ where: { id } }),
};
