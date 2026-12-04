import { withTenant } from '../../shared/db/transaction.js';
import { BusinessRuleError, ConflictError, NotFoundError } from '../../shared/errors/index.js';
import { emitEvent } from '../../shared/events/outbox.js';
import { nextNumber } from '../../shared/utils/numbers.js';
import { writeAudit } from '../audit/audit.service.js';
import { applyStockMovement, inventoryService, movementsForRefs } from '../inventory/inventory.service.js';
import { requirePermissionOrOverride } from '../roles-permissions/overrides.service.js';
import { requireActiveSupplier } from '../vendors/vendors.service.js';
import { lineAmounts, poTotals, receiveStatus, remainingQty, round3 } from './purchasing.calc.js';
import { purchasingRepository as repo } from './purchasing.repository.js';

/**
 * Lifecycle: draft → (submitted) → approved → ordered (sent to supplier) → partial → received → closed.
 * Cancel is allowed until anything is received; after that the PO is closed instead (short-closed).
 */
export const EDITABLE = ['draft', 'submitted'];
export const RECEIVABLE = ['approved', 'ordered', 'partial'];
const CANCELLABLE = ['draft', 'submitted', 'approved', 'ordered'];
const CLOSABLE = ['partial', 'received'];
const EPS = 0.0005;

const num = (po) => po && {
  ...po,
  subtotalCents: Number(po.subtotalCents), taxCents: Number(po.taxCents), totalCents: Number(po.totalCents),
  lines: po.lines?.map((l) => ({ ...l, quantity: Number(l.quantity), receivedQty: Number(l.receivedQty), remainingQty: remainingQty(l), taxRate: Number(l.taxRate), unitCostCents: Number(l.unitCostCents), taxCents: Number(l.taxCents), totalCents: Number(l.totalCents) })),
};

async function buildLines(tx, ctx, lines) {
  const products = await repo.products(tx, ctx, [...new Set(lines.map((l) => l.productId))]);
  const byId = new Map(products.map((p) => [p.id, p]));
  return lines.map((l) => {
    const p = byId.get(l.productId);
    if (!p) throw new NotFoundError('Product');
    if (p.kind === 'SERVICE') throw new BusinessRuleError(`${p.name} is a service and can't be ordered from a supplier.`, 'PO_SERVICE_ITEM');
    return { productId: p.id, productName: p.name, unit: p.unit, quantity: round3(l.quantity), unitCostCents: l.unitCostCents, taxRate: l.taxRate ?? 0, ...lineAmounts(l) };
  });
}

async function load(tx, ctx, id) {
  const po = await repo.get(tx, ctx, id);
  if (!po) throw new NotFoundError('Purchase order');
  return po;
}

async function detail(tx, ctx, id) {
  const po = num(await load(tx, ctx, id));
  const movements = await movementsForRefs(tx, ctx, 'goods_receipt', po.receipts.map((r) => r.id));
  return {
    ...po,
    receipts: po.receipts.map((r) => ({ ...r, totalCents: Number(r.totalCents), lines: r.lines.map((l) => ({ ...l, quantity: Number(l.quantity), unitCostCents: Number(l.unitCostCents) })) })),
    movements,
    actions: { edit: EDITABLE.includes(po.status), submit: po.status === 'draft', approve: ['draft', 'submitted'].includes(po.status), send: po.status === 'approved', receive: RECEIVABLE.includes(po.status), cancel: CANCELLABLE.includes(po.status) && !po.receipts.length, close: CLOSABLE.includes(po.status) },
  };
}

/** Moves a PO to a new status with an audit entry, after checking the move is allowed. */
async function transition(tx, ctx, po, status, from, data = {}, meta = {}) {
  if (!from.includes(po.status)) throw new BusinessRuleError(`A ${po.status} purchase order can't be ${status === 'ordered' ? 'sent' : status}.`, 'PO_TRANSITION', { from: po.status, to: status });
  await repo.update(tx, ctx, po.id, { status, ...data, version: { increment: 1 } });
  await writeAudit(tx, ctx, `purchasing.po.${status}`, { entity: 'purchase_order', entityId: po.id, before: { status: po.status }, after: { status }, meta });
  await emitEvent(tx, ctx, `purchasing.po.${status}`, { poId: po.id, number: po.number });
}

/**
 * Posts one goods receipt (GRN): stock in at cost (average cost + last cost on the item), optional lot / expiry batch,
 * one stock movement per line referencing the GRN. Runs inside the caller's transaction.
 */
async function postReceipt(tx, ctx, { po, supplierId, supplierInvoiceNo, note, lines }) {
  const number = await nextNumber(tx, ctx.businessId, 'goods_receipt', 'GRN');
  const total = lines.reduce((s, l) => s + Math.round(l.quantity * l.unitCostCents), 0);
  const grn = await repo.createReceipt(tx, ctx, { number, poId: po?.id, supplierId, supplierInvoiceNo, note, totalCents: total, receivedById: ctx.userId });
  for (const l of lines) {
    let batchId = null;
    if (l.lotNumber || l.expiresAt) {
      const batch = await tx.batch.create({ data: { accountId: ctx.accountId, businessId: ctx.businessId, productId: l.productId, lotNumber: l.lotNumber || number, expiresAt: l.expiresAt ? new Date(l.expiresAt) : null, receivedQty: l.quantity, remainingQty: l.quantity, costCents: l.unitCostCents, supplierId } });
      batchId = batch.id;
    }
    await repo.addReceiptLine(tx, ctx, { receiptId: grn.id, poLineId: l.poLineId, productId: l.productId, quantity: l.quantity, unitCostCents: l.unitCostCents, lotNumber: l.lotNumber, expiresAt: l.expiresAt ? new Date(l.expiresAt) : null });
    await applyStockMovement(tx, ctx, { productId: l.productId, quantity: l.quantity, type: 'PURCHASE', unitCostCents: l.unitCostCents, reason: po ? `Received ${number} for ${po.number}` : `Received ${number}`, refType: 'goods_receipt', refId: grn.id, batchId });
    await repo.updateProductCost(tx, ctx, l.productId, l.unitCostCents);
    if (po && l.poLineId) await repo.addReceived(tx, ctx, l.poLineId, l.quantity);
  }
  if (po) {
    const fresh = await load(tx, ctx, po.id);
    const status = receiveStatus(fresh.lines, fresh.status);
    if (status !== fresh.status) await repo.update(tx, ctx, po.id, { status, version: { increment: 1 } });
  }
  await emitEvent(tx, ctx, 'stock.received', { receiptId: grn.id, number, poId: po?.id ?? null });
  await writeAudit(tx, ctx, 'purchasing.goods_received', { entity: 'goods_receipt', entityId: grn.id, after: { number, totalCents: total, poId: po?.id ?? null, lines: lines.length } });
  return grn;
}

export const purchasingService = {
  list: (ctx, q) => withTenant(ctx, async (tx) => {
    const page = await repo.list(tx, ctx, q);
    const data = page.data.map((po) => {
      const ordered = po.lines.reduce((s, l) => s + Number(l.quantity), 0);
      const received = po.lines.reduce((s, l) => s + Math.min(Number(l.receivedQty), Number(l.quantity)), 0);
      const { lines, ...rest } = po;
      return { ...num(rest), lineCount: lines.length, receivedPercent: ordered ? Math.round((received / ordered) * 100) : 0 };
    });
    return { ...page, data };
  }),
  /** Counts and value per status, for the summary tiles and filter chips. */
  summary: (ctx) => withTenant(ctx, async (tx) => {
    const rows = await repo.statusCounts(tx, ctx);
    return { data: Object.fromEntries(rows.map((r) => [r.status, { count: r._count._all, totalCents: Number(r._sum.totalCents || 0) }])) };
  }),
  get: (ctx, id) => withTenant(ctx, async (tx) => ({ data: await detail(tx, ctx, id) })),

  /**
   * Reorder suggestions: stock-tracked items at or below their alert level (or the items given, e.g. from a shelf-gap
   * audit), with what is already on order, a suggested quantity and the supplier they last came from.
   */
  reorderSuggestions: async (ctx, { productIds } = {}) => {
    const levels = (await inventoryService.levels(ctx)).data;
    const want = productIds?.length ? new Set(productIds) : null;
    const rows = levels.filter((r) => (want ? want.has(r.productId) : r.status !== 'OK' && (r.lowStockThreshold > 0 || r.quantity <= 0)));
    return withTenant(ctx, async (tx) => {
      const ids = rows.map((r) => r.productId);
      const [sources, onOrder] = await Promise.all([repo.lastSources(tx, ctx, ids), repo.onOrder(tx, ctx, ids)]);
      const src = new Map(sources.map((x) => [x.productId, x]));
      const ordered = new Map(onOrder.map((x) => [x.productId, Number(x.quantity)]));
      const data = rows.map((r) => {
        const already = ordered.get(r.productId) || 0;
        // Bring stock back above the alert level: the item's reorder quantity, else twice the alert level (at least 1).
        const target = r.reorderQty > 0 ? r.reorderQty : Math.max(1, r.lowStockThreshold * 2 - r.quantity);
        const suggest = Math.max(0, round3(target - already));
        const s0 = src.get(r.productId);
        return { productId: r.productId, name: r.name, sku: r.sku, unit: r.unit, onHand: r.quantity, alertAt: r.lowStockThreshold, onOrder: already, suggestedQty: suggest, supplierId: s0?.supplierId ?? null, supplierName: s0?.supplierName ?? null, unitCostCents: Number(s0?.unitCostCents ?? r.costCents ?? 0), status: r.status };
      }).sort((a, b) => (a.status === b.status ? a.name.localeCompare(b.name) : a.status === 'OUT' ? -1 : 1));
      return { data };
    });
  },

  /** Turns chosen reorder lines into draft purchase orders, one per supplier (approved and sent as usual). */
  createReorder: (ctx, { lines }) => withTenant(ctx, async (tx) => {
    const bySupplier = new Map();
    for (const l of lines) bySupplier.set(l.supplierId, [...(bySupplier.get(l.supplierId) || []), l]);
    const created = [];
    for (const [supplierId, group] of bySupplier) {
      await requireActiveSupplier(tx, ctx, supplierId);
      const built = await buildLines(tx, ctx, group.map((l) => ({ productId: l.productId, quantity: l.quantity, unitCostCents: l.unitCostCents, taxRate: 0 })));
      const totals = poTotals(built);
      const number = await nextNumber(tx, ctx.businessId, 'purchase_order', 'PO');
      const po = await repo.create(tx, ctx, { number, supplierId, reference: 'Reorder', notes: lines.length && group[0].note ? group[0].note : 'Created from low stock', ...totals, createdById: ctx.userId });
      await repo.replaceLines(tx, ctx, po.id, built);
      await writeAudit(tx, ctx, 'purchasing.po.created', { entity: 'purchase_order', entityId: po.id, after: { number, totalCents: totals.totalCents, lines: built.length, source: 'reorder' } });
      created.push({ id: po.id, number, supplierId, lines: built.length, totalCents: totals.totalCents });
    }
    return { data: created };
  }),

  create: (ctx, input) => withTenant(ctx, async (tx) => {
    await requireActiveSupplier(tx, ctx, input.supplierId);
    const lines = await buildLines(tx, ctx, input.lines);
    const totals = poTotals(lines);
    const number = await nextNumber(tx, ctx.businessId, 'purchase_order', 'PO');
    const po = await repo.create(tx, ctx, { number, supplierId: input.supplierId, expectedAt: input.expectedAt ? new Date(input.expectedAt) : null, reference: input.reference || null, notes: input.notes || null, ...totals, createdById: ctx.userId });
    await repo.replaceLines(tx, ctx, po.id, lines);
    await writeAudit(tx, ctx, 'purchasing.po.created', { entity: 'purchase_order', entityId: po.id, after: { number, totalCents: totals.totalCents, lines: lines.length } });
    return { data: await detail(tx, ctx, po.id) };
  }),

  /** Edit a draft or submitted PO (optimistic version check). Editing a submitted PO sends it back to draft for re-approval. */
  update: (ctx, id, { version, lines, ...input }) => withTenant(ctx, async (tx) => {
    const po = await load(tx, ctx, id);
    if (po.version !== version) throw new ConflictError('This purchase order changed. Reload and try again.', 'VERSION_CONFLICT');
    if (!EDITABLE.includes(po.status)) throw new BusinessRuleError('Only draft or submitted orders can be edited.', 'PO_LOCKED');
    if (input.supplierId && input.supplierId !== po.supplierId) await requireActiveSupplier(tx, ctx, input.supplierId);
    const data = { version: { increment: 1 }, status: 'draft' };
    if (input.supplierId) data.supplierId = input.supplierId;
    if (input.expectedAt !== undefined) data.expectedAt = input.expectedAt ? new Date(input.expectedAt) : null;
    if (input.reference !== undefined) data.reference = input.reference || null;
    if (input.notes !== undefined) data.notes = input.notes || null;
    if (lines) {
      const built = await buildLines(tx, ctx, lines);
      await repo.replaceLines(tx, ctx, id, built);
      Object.assign(data, poTotals(built));
    }
    await repo.update(tx, ctx, id, data);
    await writeAudit(tx, ctx, 'purchasing.po.updated', { entity: 'purchase_order', entityId: id, before: { totalCents: Number(po.totalCents), status: po.status }, after: { totalCents: data.totalCents ?? Number(po.totalCents) } });
    return { data: await detail(tx, ctx, id) };
  }),

  submit: (ctx, id) => withTenant(ctx, async (tx) => {
    await transition(tx, ctx, await load(tx, ctx, id), 'submitted', ['draft']);
    return { data: await detail(tx, ctx, id) };
  }),
  /** Approving needs purchasing.po.approve, or a manager override token. */
  approve: (ctx, id) => withTenant(ctx, async (tx) => {
    const po = await load(tx, ctx, id);
    const { approvedBy } = requirePermissionOrOverride(ctx, 'purchasing.po.approve', { poId: id });
    await transition(tx, ctx, po, 'approved', ['draft', 'submitted'], { approvedById: approvedBy });
    return { data: await detail(tx, ctx, id) };
  }),
  /** Marks the PO as sent / ordered with the supplier. */
  send: (ctx, id) => withTenant(ctx, async (tx) => {
    await transition(tx, ctx, await load(tx, ctx, id), 'ordered', ['approved'], { sentAt: new Date() });
    return { data: await detail(tx, ctx, id) };
  }),
  cancel: (ctx, id, { reason }) => withTenant(ctx, async (tx) => {
    const po = await load(tx, ctx, id);
    if (po.receipts.length) throw new BusinessRuleError('Goods were already received on this order. Close it instead of cancelling.', 'PO_HAS_RECEIPTS');
    await transition(tx, ctx, po, 'cancelled', CANCELLABLE, { cancelledAt: new Date(), statusNote: reason }, { reason });
    return { data: await detail(tx, ctx, id) };
  }),
  /** Close a partly or fully received PO; anything still due is no longer expected. */
  close: (ctx, id, { note } = {}) => withTenant(ctx, async (tx) => {
    const po = await load(tx, ctx, id);
    const short = po.lines.reduce((s, l) => s + remainingQty(l), 0);
    await transition(tx, ctx, po, 'closed', CLOSABLE, { closedAt: new Date(), statusNote: note || null }, { note, shortQty: round3(short) });
    return { data: await detail(tx, ctx, id) };
  }),

  /** Legacy single status endpoint → the same rules as the action endpoints. */
  setStatus: (ctx, id, status, reason) => {
    if (status === 'submitted') return purchasingService.submit(ctx, id);
    if (status === 'approved') return purchasingService.approve(ctx, id);
    if (status === 'ordered') return purchasingService.send(ctx, id);
    return purchasingService.cancel(ctx, id, { reason: reason || 'Cancelled' });
  },

  /** Receive a PO fully or partly. Locked row + idempotency key: a retry or a second click never doubles stock. */
  receivePo: (ctx, id, input) => withTenant(ctx, async (tx) => {
    await repo.lock(tx, ctx, id);
    const po = await load(tx, ctx, id);
    if (!RECEIVABLE.includes(po.status)) throw new BusinessRuleError(po.status === 'draft' || po.status === 'submitted' ? 'Approve the purchase order before receiving.' : `A ${po.status} purchase order can't be received.`, 'PO_NOT_RECEIVABLE');
    const byId = new Map(po.lines.map((l) => [l.id, l]));
    const lines = input.lines.map((l) => {
      const pl = byId.get(l.poLineId);
      if (!pl) throw new NotFoundError('Purchase order line');
      const due = remainingQty(pl);
      if (l.quantity > due + EPS) throw new BusinessRuleError(`Only ${due} ${pl.unit || ''} of ${pl.productName} is still due.`.replace('  ', ' '), 'PO_OVER_RECEIVE', { poLineId: pl.id, remaining: due });
      return { poLineId: pl.id, productId: pl.productId, quantity: round3(l.quantity), unitCostCents: l.unitCostCents ?? Number(pl.unitCostCents), lotNumber: l.lotNumber, expiresAt: l.expiresAt };
    });
    const grn = await postReceipt(tx, ctx, { po, supplierId: po.supplierId, supplierInvoiceNo: input.supplierInvoiceNo, note: input.note, lines });
    return { data: { receipt: { id: grn.id, number: grn.number }, order: await detail(tx, ctx, id) } };
  }),

  receipts: (ctx) => withTenant(ctx, async (tx) => ({ data: await repo.receipts(tx, ctx) })),

  /** Goods receipt by API (with or without a PO). With a PO, the same over-receipt and status rules apply. */
  receive: (ctx, input) => withTenant(ctx, async (tx) => {
    await requireActiveSupplier(tx, ctx, input.supplierId);
    let po = null;
    if (input.poId) {
      await repo.lock(tx, ctx, input.poId);
      po = await load(tx, ctx, input.poId);
      if (!RECEIVABLE.includes(po.status)) throw new BusinessRuleError('Approve the purchase order before receiving.', 'PO_NOT_APPROVED');
      for (const l of input.lines) {
        const pl = l.poLineId && po.lines.find((x) => x.id === l.poLineId);
        if (l.poLineId && !pl) throw new NotFoundError('Purchase order line');
        if (pl && l.quantity > remainingQty(pl) + EPS) throw new BusinessRuleError(`Only ${remainingQty(pl)} of ${pl.productName} is still due.`, 'PO_OVER_RECEIVE', { poLineId: pl.id });
      }
    }
    const grn = await postReceipt(tx, ctx, { po, supplierId: input.supplierId, supplierInvoiceNo: input.supplierInvoiceNo, note: input.note, lines: input.lines });
    return { data: { ...grn, totalCents: Number(grn.totalCents), lines: input.lines } };
  }),
};
