import { withTenant } from '../../../shared/db/transaction.js';
import { NotFoundError } from '../../../shared/errors/index.js';
import { writeAudit } from '../../../core/audit/audit.service.js';
import { saveCustomerTx } from '../../../core/customers/customers.service.js';
import { tradeRepository as repo } from './trade.repository.js';
import { accountStanding, ageingBucket, oldestUnpaidCharge, DEFAULT_TERMS_DAYS } from './trade.rules.js';

export const TRADE_TIER = 'trade';

/** One contractor row: customer + trade terms + standing (balance, credit left, overdue). */
function view(account, customer, ledger, now = new Date()) {
  const standing = accountStanding({
    balanceCents: Number(customer.houseBalanceCents), creditLimitCents: Number(customer.creditLimitCents),
    termsDays: account.termsDays, oldestUnpaidAt: oldestUnpaidCharge(ledger), now,
  });
  return {
    customerId: customer.id, name: customer.name, company: customer.company, phone: customer.phone, email: customer.email, taxId: customer.taxId, code: customer.code,
    contactName: account.contactName, notes: account.notes, isActive: account.isActive,
    discountPercent: Number(account.discountPercent), termsDays: account.termsDays, lastVisitAt: customer.lastVisitAt, ...standing,
  };
}

/**
 * Public API (order hook, quotes): the active trade discount for a customer, or null when they are not on trade terms.
 */
export async function tradeTermsFor(tx, ctx, customerId) {
  if (!customerId || !ctx.modules?.includes('tradeAccounts')) return null;
  const a = await repo.activeAccount(tx, ctx, customerId);
  return a ? { discountPercent: Number(a.discountPercent), termsDays: a.termsDays } : null;
}

/** Writes the trade terms and the customer fields that go with them (credit limit, company, tax id, trade tier). */
async function save(tx, ctx, customerId, input) {
  const { discountPercent, termsDays, contactName, notes, isActive = true, creditLimitCents, name, company, phone, email, taxId, code } = input;
  const before = customerId ? await repo.account(tx, ctx, customerId) : null;
  const customer = await saveCustomerTx(tx, ctx, customerId, {
    ...(name !== undefined ? { name } : {}), ...(company !== undefined ? { company } : {}), ...(phone !== undefined ? { phone } : {}),
    ...(email !== undefined ? { email } : {}), ...(taxId !== undefined ? { taxId } : {}), ...(code !== undefined ? { code } : {}),
    ...(creditLimitCents !== undefined ? { creditLimitCents } : {}), priceTier: isActive ? TRADE_TIER : null,
  });
  const account = await repo.upsertAccount(tx, ctx, customer.id, {
    ...(discountPercent !== undefined ? { discountPercent } : {}), ...(termsDays !== undefined ? { termsDays } : {}),
    ...(contactName !== undefined ? { contactName } : {}), ...(notes !== undefined ? { notes } : {}), isActive,
  });
  await writeAudit(tx, ctx, before ? 'trade.account.updated' : 'trade.account.opened', {
    entity: 'customer', entityId: customer.id,
    before: before ? { discountPercent: Number(before.discountPercent), termsDays: before.termsDays, isActive: before.isActive } : undefined,
    after: { discountPercent: Number(account.discountPercent), termsDays: account.termsDays, isActive: account.isActive, creditLimitCents: Number(customer.creditLimitCents) },
  });
  return view(account, customer, await repo.houseLedger(tx, ctx, [customer.id]));
}

export const tradeAccountsService = {
  /** Contractors on trade terms, with what each owes, credit left and whether payment is overdue. */
  list: (ctx, { includeInactive = false } = {}) => withTenant(ctx, async (tx) => {
    const accounts = await repo.accounts(tx, ctx, { activeOnly: !includeInactive });
    if (!accounts.length) return { data: [], summary: { accounts: 0, owedCents: 0, overdue: 0, overLimit: 0 } };
    const ids = accounts.map((a) => a.customerId);
    const customers = new Map((await repo.customers(tx, ctx, ids)).map((c) => [c.id, c]));
    const ledger = await repo.houseLedger(tx, ctx, ids);
    const byCustomer = new Map();
    for (const e of ledger) byCustomer.set(e.customerId, [...(byCustomer.get(e.customerId) || []), e]);
    const now = new Date();
    const rows = accounts.filter((a) => customers.has(a.customerId)).map((a) => view(a, customers.get(a.customerId), byCustomer.get(a.customerId) || [], now))
      .sort((x, y) => y.overdueDays - x.overdueDays || y.balanceCents - x.balanceCents || x.name.localeCompare(y.name));
    return {
      data: rows,
      summary: { accounts: rows.length, owedCents: rows.reduce((s, r) => s + r.balanceCents, 0), overdue: rows.filter((r) => r.status === 'overdue').length, overLimit: rows.filter((r) => r.balanceCents > r.creditLimitCents && r.creditLimitCents > 0).length },
    };
  }),

  /** One contractor's terms and standing (the till asks for this when a customer is attached). 404 = not on trade terms. */
  get: (ctx, customerId) => withTenant(ctx, async (tx) => {
    const a = await repo.account(tx, ctx, customerId);
    const c = a && (await repo.customers(tx, ctx, [customerId]))[0];
    if (!a || !c) throw new NotFoundError('Trade account');
    return { data: view(a, c, await repo.houseLedger(tx, ctx, [customerId])) };
  }),

  /** New contractor: creates the customer and opens their trade account in one go. */
  open: (ctx, input) => withTenant(ctx, async (tx) => ({ data: await save(tx, ctx, null, { termsDays: DEFAULT_TERMS_DAYS, ...input }) })),

  /** Put an existing customer on trade terms, or change their terms / limit (isActive false takes them off). */
  update: (ctx, customerId, input) => withTenant(ctx, async (tx) => {
    if (!(await repo.customer(tx, ctx, customerId))) throw new NotFoundError('Customer');
    return { data: await save(tx, ctx, customerId, input) };
  }),

  /**
   * Statement: every charge (bills on account) and payment in the period with the running balance, the balance
   * brought forward, and what is owed by age (current, 1–30, 31–60, 61–90, 90+ days past due).
   */
  statement: (ctx, customerId, { from, to }) => withTenant(ctx, async (tx) => {
    const a = await repo.account(tx, ctx, customerId);
    const c = (await repo.customers(tx, ctx, [customerId]))[0];
    if (!a || !c) throw new NotFoundError('Trade account');
    const start = from ? new Date(`${from}T00:00:00.000Z`) : null;
    const end = to ? new Date(`${to}T23:59:59.999Z`) : null;
    const all = await repo.houseLedger(tx, ctx, [customerId]);
    const before = start ? all.filter((e) => e.createdAt < start) : [];
    const inRange = all.filter((e) => (!start || e.createdAt >= start) && (!end || e.createdAt <= end));
    const opening = before.reduce((s, e) => s + Number(e.amount), 0);
    let running = opening;
    const entries = inRange.map((e) => {
      running += Number(e.amount);
      return { id: e.id, at: e.createdAt, type: e.type, refType: e.refType, refId: e.refId, note: e.note, chargeCents: Number(e.amount) > 0 ? Number(e.amount) : 0, paymentCents: Number(e.amount) < 0 ? -Number(e.amount) : 0, balanceCents: running };
    });
    // Ageing: walk the charges first-in first-out against all payments, then bucket what is left by days past due.
    const now = new Date();
    const ageing = { current: 0, d30: 0, d60: 0, d90: 0, d90plus: 0 };
    let paid = all.filter((e) => Number(e.amount) < 0).reduce((s, e) => s - Number(e.amount), 0);
    for (const e of all.filter((x) => Number(x.amount) > 0)) {
      const use = Math.min(paid, Number(e.amount)); paid -= use;
      const left = Number(e.amount) - use;
      if (left <= 0) continue;
      const due = new Date(e.createdAt.getTime() + a.termsDays * 86400000);
      ageing[ageingBucket(now > due ? Math.floor((now - due) / 86400000) : 0)] += left;
    }
    // Bills on account in the period, so the statement can list invoice numbers.
    const orderIds = entries.filter((e) => e.refType === 'order' && e.refId).map((e) => e.refId);
    const invoices = orderIds.length ? await tx.invoice.findMany({ where: { businessId: ctx.businessId, orderId: { in: orderIds } }, select: { orderId: true, number: true } }) : [];
    const invByOrder = new Map(invoices.map((i) => [i.orderId, i.number]));
    return {
      data: {
        account: view(a, c, all, now), from: from || null, to: to || null, openingBalanceCents: opening, closingBalanceCents: running,
        entries: entries.map((e) => ({ ...e, invoiceNumber: e.refType === 'order' ? invByOrder.get(e.refId) || null : null })), ageing,
      },
    };
  }),
};
