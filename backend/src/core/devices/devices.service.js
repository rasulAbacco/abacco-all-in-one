import jwt from 'jsonwebtoken';
import { randomInt, randomUUID } from 'node:crypto';
import { env } from '../../shared/config/env.js';
import { withSystem, withTenant } from '../../shared/db/transaction.js';
import { AuthError, BusinessRuleError, NotFoundError, PlanLimitError } from '../../shared/errors/index.js';
import { sha256 } from '../../shared/crypto/index.js';
import { writeAudit } from '../audit/audit.service.js';

const PAIRING_TTL_MS = 10 * 60 * 1000;
const newPairingCode = () => Array.from({ length: 8 }, () => 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789'[randomInt(32)]).join('');

/** Device token (Bridge / offline POS): audience "device", revocable through device.isActive + tokenVersion. */
export function signDeviceToken(device) {
  return jwt.sign({ sub: device.id, biz: device.businessId, acc: device.accountId, dv: device.settings?.tokenVersion ?? 1 }, env.JWT_SECRET, { audience: 'device', issuer: 'abacco', expiresIn: '30d', jwtid: randomUUID(), algorithm: 'HS256' });
}

export async function verifyDeviceToken(token) {
  let claims;
  try { claims = jwt.verify(token, env.JWT_SECRET, { audience: 'device', issuer: 'abacco', algorithms: ['HS256'] }); } catch { throw new AuthError('Invalid device token.', 'DEVICE_TOKEN_INVALID'); }
  const device = await withSystem((tx) => tx.device.findFirst({ where: { id: claims.sub, businessId: claims.biz } }));
  if (!device || !device.isActive || (device.settings?.tokenVersion ?? 1) !== claims.dv) throw new AuthError('This device was unpaired.', 'DEVICE_REVOKED');
  return device;
}

export const devicesService = {
  list: (ctx) => withTenant(ctx, async (tx) => ({ data: (await tx.device.findMany({ where: { businessId: ctx.businessId }, orderBy: { createdAt: 'asc' } })).map(({ pairingCodeHash, ...d }) => ({ ...d, pairingPending: !!pairingCodeHash })) })),
  create: (ctx, { name, kind, settings }) => withTenant(ctx, async (tx) => {
    const count = await tx.device.count({ where: { businessId: ctx.businessId, isActive: true } });
    const max = ctx.plan?.limits?.maxDevices;
    if (max && count >= max) throw new PlanLimitError(`Your plan allows ${max} devices.`, 'DEVICE_LIMIT');
    const prefix = `D${String(count + 1).padStart(2, '0')}${randomInt(36 ** 2).toString(36).toUpperCase().padStart(2, '0')}`;
    const code = newPairingCode();
    const d = await tx.device.create({ data: { accountId: ctx.accountId, businessId: ctx.businessId, name, kind, prefix, pairingCodeHash: sha256(code), settings: { ...settings, pairingExpiresAt: Date.now() + PAIRING_TTL_MS, tokenVersion: 1 } } });
    await writeAudit(tx, ctx, 'device.created', { entity: 'device', entityId: d.id, after: { name, kind } });
    return { data: { id: d.id, name: d.name, kind: d.kind, prefix: d.prefix, pairingCode: code, pairingExpiresInSeconds: PAIRING_TTL_MS / 1000 } };
  }),
  newPairingCode: (ctx, id) => withTenant(ctx, async (tx) => {
    const d = await tx.device.findFirst({ where: { id, businessId: ctx.businessId } });
    if (!d) throw new NotFoundError('Device');
    const code = newPairingCode();
    const tokenVersion = (d.settings?.tokenVersion ?? 1) + 1;
    await tx.device.update({ where: { id }, data: { pairingCodeHash: sha256(code), pairedAt: null, settings: { ...d.settings, pairingExpiresAt: Date.now() + PAIRING_TTL_MS, tokenVersion } } });
    await writeAudit(tx, ctx, 'device.repair', { entity: 'device', entityId: id });
    return { data: { pairingCode: code, pairingExpiresInSeconds: PAIRING_TTL_MS / 1000 } };
  }),
  update: (ctx, id, input) => withTenant(ctx, async (tx) => {
    const d = await tx.device.findFirst({ where: { id, businessId: ctx.businessId } });
    if (!d) throw new NotFoundError('Device');
    const data = { ...(input.name ? { name: input.name } : {}), ...(input.settings ? { settings: { ...d.settings, ...input.settings, tokenVersion: d.settings?.tokenVersion ?? 1 } } : {}) };
    if (input.isActive === false) Object.assign(data, { isActive: false, pairingCodeHash: null, settings: { ...(data.settings || d.settings), tokenVersion: (d.settings?.tokenVersion ?? 1) + 1 } });
    const out = await tx.device.update({ where: { id }, data });
    await writeAudit(tx, ctx, input.isActive === false ? 'device.revoked' : 'device.updated', { entity: 'device', entityId: id });
    return { data: out };
  }),
  /** Public (Bridge): exchanges a one-time pairing code for a device token. */
  pair: ({ code, publicKey, appVersion }) => withSystem(async (tx) => {
    const d = await tx.device.findFirst({ where: { pairingCodeHash: sha256(code.toUpperCase()), isActive: true } });
    if (!d || !d.settings?.pairingExpiresAt || d.settings.pairingExpiresAt < Date.now()) throw new BusinessRuleError('That pairing code is invalid or expired.', 'PAIRING_INVALID');
    const device = await tx.device.update({ where: { id: d.id }, data: { pairingCodeHash: null, pairedAt: new Date(), lastSeenAt: new Date(), publicKey: publicKey || null, settings: { ...d.settings, pairingExpiresAt: null, appVersion } } });
    const business = await tx.business.findUnique({ where: { id: d.businessId }, select: { id: true, name: true, type: true, currency: true, timezone: true } });
    await tx.auditLog.create({ data: { accountId: d.accountId, businessId: d.businessId, action: 'device.paired', entity: 'device', entityId: d.id, meta: { appVersion } } });
    return { data: { deviceToken: signDeviceToken(device), device: { id: device.id, name: device.name, kind: device.kind, prefix: device.prefix }, business } };
  }),
  heartbeat: (device, info) => withSystem((tx) => tx.device.update({ where: { id: device.id }, data: { lastSeenAt: new Date(), settings: { ...device.settings, lastInfo: info } } })),
};
