import jwt from 'jsonwebtoken';
import { createHmac, timingSafeEqual } from 'node:crypto';
import { env } from '../../../shared/config/env.js';
import { AuthError } from '../../../shared/errors/index.js';

/**
 * Self-order credentials. None of them is a staff session:
 *  - kiosk: the paired kiosk device's own device token (audience "device", kind "kiosk"), checked by core devices;
 *  - table QR: a short signed code printed on the table, "q1.<business>.<table>.<version>.<signature>". Bumping the
 *    QR version in the restaurant settings makes every printed code stop working;
 *  - order status: a 12-hour token handed back when an order is placed, so a guest can follow only that order.
 */
const hex = (uuid) => uuid.replace(/-/g, '');
const uuid = (h) => `${h.slice(0, 8)}-${h.slice(8, 12)}-${h.slice(12, 16)}-${h.slice(16, 20)}-${h.slice(20)}`;
const sign = (payload) => createHmac('sha256', env.JWT_SECRET).update(`abacco.table-qr|${payload}`).digest('base64url').slice(0, 22);

export function signTableCode({ businessId, tableId, version }) {
  const payload = `q1.${hex(businessId)}.${hex(tableId)}.${version}`;
  return `${payload}.${sign(payload)}`;
}

/** → { businessId, tableId, version } or null when the code is malformed or not signed by this server. */
export function readTableCode(code) {
  const m = /^(q1\.([0-9a-f]{32})\.([0-9a-f]{32})\.(\d{1,6}))\.([\w-]{22})$/.exec(String(code || ''));
  if (!m) return null;
  const expected = Buffer.from(sign(m[1]));
  const given = Buffer.from(m[5]);
  if (expected.length !== given.length || !timingSafeEqual(expected, given)) return null;
  return { businessId: uuid(m[2]), tableId: uuid(m[3]), version: Number(m[4]) };
}

const ORDER_AUD = 'self-order';
export const signOrderToken = ({ orderId, businessId }) => jwt.sign({ biz: businessId }, env.JWT_SECRET, { subject: orderId, audience: ORDER_AUD, issuer: 'abacco', expiresIn: '12h', algorithm: 'HS256' });

export function verifyOrderToken(token, { orderId, businessId }) {
  try {
    const c = jwt.verify(String(token || ''), env.JWT_SECRET, { audience: ORDER_AUD, issuer: 'abacco', algorithms: ['HS256'] });
    if (c.sub === orderId && c.biz === businessId) return true;
  } catch { /* falls through */ }
  throw new AuthError('This order link has expired.', 'ORDER_TOKEN_INVALID');
}
