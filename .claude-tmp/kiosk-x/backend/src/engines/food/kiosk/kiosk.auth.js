import jwt from 'jsonwebtoken';
import { AuthError, ForbiddenError } from '../../../shared/errors/index.js';
import { withTenant } from '../../../shared/db/transaction.js';
import { verifyDeviceToken } from '../../../core/devices/devices.service.js';
import { loadBusinessContext } from '../../../core/businesses/tenantContext.service.js';
import { getFoodSettings } from '../settings/settings.service.js';
import { readTableCode } from './kiosk.tokens.js';

/**
 * Public self-order authentication (no staff session, ever):
 *   Authorization: Kiosk <device token>   — a paired device of kind "kiosk"
 *   Authorization: Table <table QR code>  — a printed, signed table code
 * Staff access tokens are refused even when valid. The business, plan and modules come from the credential's own
 * business (never from a header), so a guest cannot reach another tenant. req.ctx has no user and no permissions.
 */
export function selfOrderAuth() {
  return async function auth(req, _res, next) {
    try {
      const [scheme, token] = (req.get('authorization') || '').split(' ');
      let client;
      if (scheme === 'Kiosk' && token) {
        const device = await verifyDeviceToken(token);
        if (device.kind !== 'kiosk') throw new ForbiddenError('This device is not set up as a self-order kiosk.', 'NOT_A_KIOSK');
        client = { mode: 'kiosk', key: `kiosk:${device.id}`, businessId: device.businessId, device, tokenExp: jwt.decode(token)?.exp };
      } else if (scheme === 'Table' && token) {
        const code = readTableCode(token);
        if (!code) throw new AuthError('This QR code is not valid. Please ask a member of staff.', 'QR_INVALID');
        client = { mode: 'qr', key: `qr:${code.tableId}`, businessId: code.businessId, tableId: code.tableId, qrVersion: code.version };
      } else {
        throw new AuthError('Scan the table QR code or use a paired kiosk to order.', 'SELF_ORDER_TOKEN_REQUIRED');
      }
      const base = await loadBusinessContext(client.businessId);
      if (!base || base.engine !== 'food') throw new AuthError('This ordering link is not active.', 'SELF_ORDER_UNAVAILABLE');
      const ctx = {
        ...base, userId: null, userName: client.mode === 'kiosk' ? `Kiosk: ${client.device.name}` : 'Table QR',
        requestId: req.id, ip: req.ip, deviceId: client.device?.id || null, impersonatedBy: null,
      };
      const settings = (await withTenant(ctx, (tx) => getFoodSettings(tx, ctx))).kiosk;
      if (client.mode === 'kiosk' && !settings.enabled) throw new ForbiddenError('Self-order is switched off right now. Please order at the counter.', 'KIOSK_OFF');
      if (client.mode === 'qr' && (!settings.qrEnabled || client.qrVersion !== settings.qrVersion)) throw new ForbiddenError(settings.qrEnabled ? 'This QR code has been replaced. Please ask a member of staff.' : 'QR ordering is switched off right now. Please ask a member of staff.', settings.qrEnabled ? 'QR_REPLACED' : 'QR_OFF');
      req.ctx = ctx;
      req.publicClient = client;
      next();
    } catch (err) { next(err); }
  };
}
