import { createRepository } from '../../shared/db/repository.js';

const OPEN_PO = ['draft', 'submitted', 'approved', 'ordered', 'partial'];

export const vendorsRepository = {
  ...createRepository('supplier', { searchFields: ['name', 'contactName', 'phone', 'email'], defaultOrder: { name: 'asc' } }),
  byName: (tx, ctx, name, exceptId) => tx.supplier.findFirst({ where: { businessId: ctx.businessId, deletedAt: null, name: { equals: name, mode: 'insensitive' }, ...(exceptId ? { NOT: { id: exceptId } } : {}) }, select: { id: true } }),
  history: (tx, ctx, supplierId) => tx.purchaseOrder.findMany({ where: { businessId: ctx.businessId, supplierId }, orderBy: { createdAt: 'desc' }, take: 50, select: { id: true, number: true, status: true, totalCents: true, createdAt: true } }),
  /** Open (not yet received / closed / cancelled) purchase order counts and value per supplier. */
  openSummary: (tx, ctx) => tx.purchaseOrder.groupBy({ by: ['supplierId'], where: { businessId: ctx.businessId, status: { in: OPEN_PO } }, _count: { _all: true }, _sum: { totalCents: true } }),
  openCount: (tx, ctx, supplierId) => tx.purchaseOrder.count({ where: { businessId: ctx.businessId, supplierId, status: { in: OPEN_PO } } }),
};
