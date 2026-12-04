export const kitchenRepository = {
  stations: (tx, ctx, { activeOnly = false } = {}) => tx.foodKitchenStation.findMany({ where: { businessId: ctx.businessId, ...(activeOnly ? { isActive: true } : {}) }, orderBy: { sortOrder: 'asc' } }),
  station: (tx, ctx, id) => tx.foodKitchenStation.findFirst({ where: { id, businessId: ctx.businessId } }),
  createStation: (tx, ctx, data) => tx.foodKitchenStation.create({ data: { ...data, accountId: ctx.accountId, businessId: ctx.businessId } }),
  updateStation: (tx, ctx, id, data) => tx.foodKitchenStation.update({ where: { id, businessId: ctx.businessId }, data }),
  routes: (tx, ctx) => tx.foodStationRoute.findMany({ where: { businessId: ctx.businessId } }),
  replaceRoutes: async (tx, ctx, routes) => {
    await tx.foodStationRoute.deleteMany({ where: { businessId: ctx.businessId } });
    if (routes.length) await tx.foodStationRoute.createMany({ data: routes.map((r) => ({ ...r, accountId: ctx.accountId, businessId: ctx.businessId })) });
  },
  categories: (tx, ctx, ids) => tx.category.count({ where: { businessId: ctx.businessId, id: { in: ids } } }),
  ticket: (tx, ctx, id) => tx.foodKdsTicket.findFirst({ where: { id, businessId: ctx.businessId }, include: { items: true } }),
  tickets: (tx, where, orderBy, take = 200) => tx.foodKdsTicket.findMany({ where, include: { items: true }, orderBy, take }),
  updateTicket: (tx, id, data) => tx.foodKdsTicket.update({ where: { id }, data, include: { items: true } }),
  productsForTickets: (tx, ctx, ids) => tx.product.findMany({ where: { id: { in: ids }, businessId: ctx.businessId }, select: { id: true, kind: true, kitchenName: true, attributes: true, stationId: true, categoryId: true, prepMinutes: true } }),
};
