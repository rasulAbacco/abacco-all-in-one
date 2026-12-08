import { withTenant } from '../../shared/db/transaction.js';
import { ForbiddenError, NotFoundError } from '../../shared/errors/index.js';
import { recordCashMovement, resolveCashSession } from '../cash-register/cash.service.js';
import { writeAudit } from '../audit/audit.service.js';
import { postCustomerLedger } from '../customers/customers.service.js';
import { crmRepository as repo } from './crm.repository.js';

export const crmService = {
  addNote: (ctx, customerId, input) => withTenant(ctx, async (tx) => {
    if (!(await repo.customer(tx, ctx, customerId))) throw new NotFoundError('Customer');
    return { data: await repo.createNote(tx, ctx, { customerId, ...input, dueAt: input.dueAt ? new Date(input.dueAt) : null, status: input.status ?? (['feedback', 'complaint', 'reminder'].includes(input.kind) ? 'open' : null) }) };
  }),
  updateNote: (ctx, id, input) => withTenant(ctx, async (tx) => ({ data: await repo.updateNote(tx, ctx, id, input) })),
  feedback: (ctx) => withTenant(ctx, async (tx) => ({ data: await repo.feedback(tx, ctx) })),
  reminders: (ctx) => withTenant(ctx, async (tx) => ({ data: await repo.reminders(tx, ctx) })),
  dues: (ctx) => withTenant(ctx, async (tx) => {
    const rows = await repo.dues(tx, ctx);
    return { data: rows, summary: { customers: rows.length, totalCents: rows.reduce((s, r) => s + r.houseBalanceCents, 0) } };
  }),
  /** Manual ledger posting: due settlement (house payment), loyalty or stamp-card adjustment. Payments reduce the balance. */
  postLedger: (ctx, customerId, { ledger, type, amount, note, method }) => withTenant(ctx, async (tx) => {
    if ((ledger === 'loyalty' || ledger === 'stamps') && !ctx.modules.includes('loyalty')) throw new ForbiddenError('Loyalty is not enabled for this business.', 'MODULE_DISABLED');
    if (ledger === 'house' && !ctx.modules.includes('houseAccounts')) throw new ForbiddenError('House accounts are not enabled for this business.', 'MODULE_DISABLED');
    // Cash paid against a house account goes into the open drawer, so the count at close matches.
    const session = ledger === 'house' && type === 'payment' && method === 'CASH' ? await resolveCashSession(tx, ctx, null, { required: true }) : null;
    const signed = type === 'payment' || type === 'redeem' ? -Math.abs(amount) : type === 'adjust' ? amount : Math.abs(amount);
    const entry = await postCustomerLedger(tx, ctx, { customerId, ledger, type, amount: signed, note: method ? `${note} (${method})` : note, refType: 'manual' });
    if (session) await recordCashMovement(tx, ctx, session.id, { type: 'cash_in', amountCents: Math.abs(amount), reason: 'House account payment', refType: 'customer', refId: customerId });
    await writeAudit(tx, ctx, `crm.ledger.${ledger}.${type}`, { entity: 'customer', entityId: customerId, meta: { amount: signed, method } });
    return { data: entry };
  }),
};
