import { withSystem } from '../../shared/db/transaction.js';
import { BusinessRuleError, ConflictError, NotFoundError } from '../../shared/errors/index.js';
import { hashPassword, randomToken } from '../../shared/crypto/index.js';
import { BUSINESS_TYPES } from '../../shared/config/businessTypes.js';
import { MODULES } from '../../shared/config/modules.js';
import { provisionBusiness } from '../../core/businesses/provisioning.service.js';
import { invalidateAuthUser } from '../../core/auth/auth.service.js';
import { invalidateTenantContext } from '../../core/businesses/tenantContext.service.js';
import { computePlanState } from '../../core/subscriptions/entitlements.js';
import { cursorArgs, paginate } from '../../shared/utils/pagination.js';
import { platformAudit } from '../shared/platformAudit.js';

const tenantAudit = (tx, req, accountId, businessId, action, meta = {}) => tx.auditLog.create({ data: { accountId, businessId, action, entity: 'account', entityId: accountId, meta: { ...meta, byAbaccoStaff: true, platformUserId: req.admin.id }, ip: req.ip, requestId: req.id } });

export const accountsService = {
  list: ({ limit, cursor, q, status }) => withSystem(async (tx) => {
    const rows = await tx.account.findMany({
      where: { ...(status ? { status } : {}), ...(q ? { OR: [{ name: { contains: q, mode: 'insensitive' } }, { email: { contains: q, mode: 'insensitive' } }, { phone: { contains: q } }] } : {}) },
      orderBy: [{ createdAt: 'desc' }, { id: 'desc' }], ...cursorArgs({ limit, cursor }),
    });
    const page = paginate(rows, limit);
    const ids = page.data.map((a) => a.id);
    const counts = await tx.business.groupBy({ by: ['accountId'], where: { accountId: { in: ids }, deletedAt: null }, _count: true });
    const byAcc = new Map(counts.map((c) => [c.accountId, c._count]));
    return { ...page, data: page.data.map((a) => ({ ...a, businesses: byAcc.get(a.id) || 0 })) };
  }),

  get: (id) => withSystem(async (tx) => {
    const a = await tx.account.findUnique({ where: { id } });
    if (!a) throw new NotFoundError('Account');
    const businesses = await tx.business.findMany({ where: { accountId: id }, orderBy: { createdAt: 'asc' }, include: { modules: true } });
    const subs = await tx.subscription.findMany({ where: { accountId: id }, include: { plan: { select: { key: true, name: true } } } });
    const users = await tx.user.findMany({ where: { accountId: id }, select: { id: true, name: true, email: true, isOwner: true, isActive: true, mfaEnabled: true, lastLoginAt: true, createdAt: true } });
    const recentAudit = await tx.auditLog.findMany({ where: { accountId: id }, orderBy: { createdAt: 'desc' }, take: 30 });
    const invoices = await tx.platformInvoice.findMany({ where: { accountId: id }, orderBy: { createdAt: 'desc' }, take: 20 });
    const tickets = await tx.supportTicket.findMany({ where: { accountId: id }, orderBy: { createdAt: 'desc' }, take: 20 });
    return {
      data: {
        ...a, users, recentAudit, invoices, tickets,
        businesses: businesses.map((b) => { const s = subs.find((x) => x.businessId === b.id); return { ...b, subscription: s ? { ...s, planState: computePlanState(s) } : null }; }),
      },
    };
  }),

  /** Creates account + owner + first business (sales-assisted onboarding). Returns a one-time temporary password. */
  create: (req, input) => withSystem(async (tx) => {
    if (await tx.user.findUnique({ where: { email: input.ownerEmail } })) throw new ConflictError('A user with this email already exists.', 'EMAIL_TAKEN');
    const tempPassword = `Ab${randomToken(9)}9!`;
    const account = await tx.account.create({ data: { name: input.name, email: input.ownerEmail, phone: input.phone, country: input.country, currency: input.currency, notes: input.notes } });
    const user = await tx.user.create({ data: { accountId: account.id, email: input.ownerEmail, name: input.ownerName, passwordHash: await hashPassword(tempPassword), isOwner: true, mustChangePassword: true } });
    const { business } = await provisionBusiness(tx, { accountId: account.id, ownerUserId: user.id, type: input.businessType, name: input.businessName, country: input.country, currency: input.currency, timezone: input.timezone, email: input.ownerEmail, planKey: input.planKey });
    await platformAudit(tx, req, 'account.created', { targetType: 'account', targetId: account.id, accountId: account.id, details: { businessType: input.businessType, planKey: input.planKey } });
    await tenantAudit(tx, req, account.id, business.id, 'account.created_by_abacco');
    return { data: { account, business, owner: { id: user.id, email: user.email }, temporaryPassword: tempPassword } };
  }),

  update: (req, id, input) => withSystem(async (tx) => {
    const a = await tx.account.findUnique({ where: { id } });
    if (!a) throw new NotFoundError('Account');
    const out = await tx.account.update({ where: { id }, data: input });
    await platformAudit(tx, req, 'account.updated', { targetType: 'account', targetId: id, accountId: id, details: { before: { name: a.name, email: a.email }, after: input } });
    return { data: out };
  }),

  setStatus: (req, id, { status, reason }) => withSystem(async (tx) => {
    const a = await tx.account.findUnique({ where: { id } });
    if (!a) throw new NotFoundError('Account');
    if (a.status === status) throw new BusinessRuleError(`The account is already ${status.toLowerCase()}.`, 'NO_CHANGE');
    const out = await tx.account.update({ where: { id }, data: { status, suspendedAt: status === 'SUSPENDED' ? new Date() : null, suspendReason: status === 'SUSPENDED' ? reason : null } });
    if (status !== 'ACTIVE') await tx.refreshToken.updateMany({ where: { user: { accountId: id }, revokedAt: null }, data: { revokedAt: new Date() } });
    await platformAudit(tx, req, status === 'SUSPENDED' ? 'account.suspended' : status === 'ACTIVE' ? 'account.reactivated' : 'account.closed', { targetType: 'account', targetId: id, accountId: id, details: { reason } });
    await tenantAudit(tx, req, id, null, `account.${status.toLowerCase()}`, { reason });
    invalidateAuthUser(); invalidateTenantContext();
    return { data: out };
  }),

  // ── businesses ──
  businesses: ({ limit, cursor, q, type, engine, status }) => withSystem(async (tx) => {
    const rows = await tx.business.findMany({
      where: { deletedAt: null, ...(type ? { type } : {}), ...(engine ? { engine } : {}), ...(status ? { status } : {}), ...(q ? { name: { contains: q, mode: 'insensitive' } } : {}) },
      orderBy: [{ createdAt: 'desc' }, { id: 'desc' }], ...cursorArgs({ limit, cursor }),
    });
    const page = paginate(rows, limit);
    const subs = await tx.subscription.findMany({ where: { businessId: { in: page.data.map((b) => b.id) } }, include: { plan: { select: { key: true, name: true } } } });
    const accounts = await tx.account.findMany({ where: { id: { in: page.data.map((b) => b.accountId) } }, select: { id: true, name: true, status: true } });
    return { ...page, data: page.data.map((b) => { const s = subs.find((x) => x.businessId === b.id); return { ...b, account: accounts.find((a) => a.id === b.accountId), subscription: s ? { status: s.status, plan: s.plan, currentPeriodEnd: s.currentPeriodEnd, planState: computePlanState(s) } : null }; }) };
  }),
  updateBusiness: (req, id, input) => withSystem(async (tx) => {
    const b = await tx.business.findUnique({ where: { id } });
    if (!b) throw new NotFoundError('Business');
    const out = await tx.business.update({ where: { id }, data: input });
    await platformAudit(tx, req, 'business.updated', { targetType: 'business', targetId: id, accountId: b.accountId, details: { before: { name: b.name, status: b.status, isActive: b.isActive }, after: input } });
    invalidateTenantContext();
    return { data: out };
  }),
  /** Platform-level module override for one business (source = "platform"). */
  setModule: (req, businessId, moduleKey, enabled) => withSystem(async (tx) => {
    if (!MODULES[moduleKey]) throw new NotFoundError('Module');
    const b = await tx.business.findUnique({ where: { id: businessId } });
    if (!b) throw new NotFoundError('Business');
    const eng = MODULES[moduleKey].engine;
    if (eng && eng !== BUSINESS_TYPES[b.type]?.engine) throw new BusinessRuleError(`${MODULES[moduleKey].name} belongs to the ${eng} engine.`, 'MODULE_ENGINE_MISMATCH');
    const row = await tx.businessModule.upsert({ where: { businessId_moduleKey: { businessId, moduleKey } }, update: { enabled, source: 'platform' }, create: { accountId: b.accountId, businessId, moduleKey, enabled, source: 'platform' } });
    await platformAudit(tx, req, 'business.module.set', { targetType: 'business', targetId: businessId, accountId: b.accountId, details: { moduleKey, enabled } });
    invalidateTenantContext();
    return { data: row };
  }),
};
