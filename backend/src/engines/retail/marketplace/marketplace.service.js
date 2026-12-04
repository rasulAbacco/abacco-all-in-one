import { withSystem, withTenant } from '../../../shared/db/transaction.js';
import { decrypt, encrypt, hmac, randomToken, safeEqual } from '../../../shared/crypto/index.js';
import { BusinessRuleError, NotFoundError } from '../../../shared/errors/index.js';
import { emitEvent } from '../../../shared/events/outbox.js';
import { writeAudit } from '../../../core/audit/audit.service.js';
import { loadTenantContext } from '../../../core/businesses/tenantContext.service.js';
import { createOrderTx } from '../../../core/orders/orders.service.js';
import { notificationsService } from '../../../core/notifications/notifications.service.js';

export const PROVIDERS = { instacart: 'Instacart', doordash: 'DoorDash', ubereats: 'Uber Eats', web: 'Own web shop', other: 'Other' };
const TOLERANCE_SECONDS = 300;

/**
 * Signature on every marketplace webhook: header `X-Abacco-Signature: t=<unix>,v1=<hex HMAC-SHA256(secret, "t.body")>`.
 * Same scheme as Stripe; stale timestamps are refused (replay protection).
 */
export function signMarketplace(secret, body, t = Math.floor(Date.now() / 1000)) { return `t=${t},v1=${hmac(secret, `${t}.${body}`)}`; }
export function verifyMarketplace(secret, body, header, now = Math.floor(Date.now() / 1000)) {
  if (!secret || !header) return false;
  const parts = Object.fromEntries(String(header).split(',').map((p) => p.split('=')).filter((p) => p.length === 2).map(([k, v]) => [k.trim(), v.trim()]));
  const t = Number(parts.t);
  if (!t || Math.abs(now - t) > TOLERANCE_SECONDS || !parts.v1) return false;
  return safeEqual(parts.v1, hmac(secret, `${t}.${body}`));
}

const view = (c) => { const { secretEnc, ...rest } = c; return { ...rest, providerName: PROVIDERS[c.provider] || c.provider, webhookPath: `/webhooks/marketplace/${c.id}` }; };

/**
 * Delivery marketplaces and the store's own web shop send orders in the Abacco order format (below). Each arrives as an
 * ONLINE order with a pick list; the marketplace collects from the customer and settles with the store, so the order
 * is paid with MARKETPLACE when it is handed over (short picks taken off first).
 *   { "id": "IC-1001", "customer": { "name": "Ann", "phone": "+1…" }, "items": [{ "sku" | "barcode": "…", "quantity": 2 }],
 *     "notes": "Leave at door", "deliveryAt": "2026-12-05T15:00:00Z" }
 */
export const marketplaceService = {
  list: (ctx) => withTenant(ctx, async (tx) => ({ data: (await tx.retailMarketplaceChannel.findMany({ where: { businessId: ctx.businessId }, orderBy: { createdAt: 'asc' } })).map(view) })),
  /** The signing secret is shown once, here; only its encrypted form is stored. */
  create: (ctx, { provider, name, commissionRate }) => withTenant(ctx, async (tx) => {
    if (await tx.retailMarketplaceChannel.findFirst({ where: { businessId: ctx.businessId, name } })) throw new BusinessRuleError(`A channel called ${name} already exists.`, 'CHANNEL_EXISTS');
    const secret = `whsec_${randomToken(32)}`;
    const c = await tx.retailMarketplaceChannel.create({ data: { accountId: ctx.accountId, businessId: ctx.businessId, provider, name, commissionRate: commissionRate ?? 0, secretEnc: encrypt(secret), createdById: ctx.userId } });
    await writeAudit(tx, ctx, 'marketplace.channel.created', { entity: 'marketplace_channel', entityId: c.id, after: { provider, name } });
    return { data: { ...view(c), secret } };
  }),
  update: (ctx, id, { isActive, commissionRate, rotateSecret }) => withTenant(ctx, async (tx) => {
    const c = await tx.retailMarketplaceChannel.findFirst({ where: { id, businessId: ctx.businessId } });
    if (!c) throw new NotFoundError('Channel');
    const secret = rotateSecret ? `whsec_${randomToken(32)}` : null;
    const out = await tx.retailMarketplaceChannel.update({ where: { id }, data: { ...(isActive !== undefined ? { isActive } : {}), ...(commissionRate !== undefined ? { commissionRate } : {}), ...(secret ? { secretEnc: encrypt(secret) } : {}) } });
    await writeAudit(tx, ctx, 'marketplace.channel.updated', { entity: 'marketplace_channel', entityId: id, after: { isActive, commissionRate, rotatedSecret: !!secret } });
    return { data: { ...view(out), ...(secret ? { secret } : {}) } };
  }),

  /** Webhook intake (no user session): verify the signature, then create the order as the user who set up the channel. */
  async intake(channelId, rawBody, signature) {
    const channel = await withSystem((tx) => tx.retailMarketplaceChannel.findUnique({ where: { id: channelId } }));
    if (!channel || !channel.isActive) throw Object.assign(new NotFoundError('Channel'), { status: 404 });
    if (!verifyMarketplace(decrypt(channel.secretEnc), rawBody, signature)) throw Object.assign(new BusinessRuleError('Signature check failed.', 'BAD_SIGNATURE'), { status: 401 });
    let p;
    try { p = JSON.parse(rawBody); } catch { throw Object.assign(new BusinessRuleError('Invalid JSON.', 'BAD_PAYLOAD'), { status: 400 }); }
    const ref = String(p?.id || '').slice(0, 80);
    const items = Array.isArray(p?.items) ? p.items : [];
    if (!ref || !items.length || items.length > 200) throw Object.assign(new BusinessRuleError('An order needs an id and 1–200 items.', 'BAD_PAYLOAD'), { status: 400 });
    const base = await loadTenantContext(channel.createdById, channel.businessId);
    if (!base) throw Object.assign(new BusinessRuleError('The user who connected this channel no longer has access.', 'CHANNEL_OWNER_GONE'), { status: 409 });
    if (!base.modules.includes('picking')) throw Object.assign(new BusinessRuleError('Online order picking is switched off.', 'MODULE_OFF'), { status: 409 });
    const ctx = { ...base, userId: channel.createdById, actorType: 'marketplace', requestId: `mkt-${channel.id}` };
    return withTenant(ctx, async (tx) => {
      const codes = items.map((i) => String(i.sku || i.barcode || i.upc || '').trim());
      const products = await tx.product.findMany({ where: { businessId: ctx.businessId, deletedAt: null, isActive: true, OR: [{ sku: { in: codes.filter(Boolean) } }, { barcode: { in: codes.filter(Boolean) } }] }, select: { id: true, sku: true, barcode: true, soldByWeight: true } });
      const find = (c) => products.find((x) => x.sku === c || x.barcode === c);
      const missing = codes.filter((c) => !c || !find(c));
      if (missing.length) throw Object.assign(new BusinessRuleError(`Unknown items: ${missing.join(', ') || '(no code)'}`, 'UNKNOWN_ITEMS', { codes: missing }), { status: 422 });
      const lines = items.map((i, k) => ({ productId: find(codes[k]).id, quantity: Math.max(0.001, Number(i.quantity) || 1), notes: i.note ? String(i.note).slice(0, 200) : undefined }));
      const { order, replay } = await createOrderTx(tx, ctx, {
        clientId: `mkt:${channel.id}:${ref}`, orderType: 'ONLINE', channel: channel.provider, externalRef: ref,
        customerName: p.customer?.name ? String(p.customer.name).slice(0, 120) : PROVIDERS[channel.provider], customerPhone: p.customer?.phone ? String(p.customer.phone).slice(0, 30) : undefined,
        notes: [p.notes, p.deliveryAt && `Deliver ${p.deliveryAt}`].filter(Boolean).join(' · ').slice(0, 1000) || undefined,
        lines, meta: { marketplace: { channelId: channel.id, provider: channel.provider, ref } }, extraChargesCents: 0,
      });
      if (replay) return { data: { orderId: order.id, number: order.number, duplicate: true } };
      const pick = await tx.retailPickingOrder.create({ data: { accountId: ctx.accountId, businessId: ctx.businessId, orderId: order.id, lines: order.lines.filter((l) => l.status === 'ACTIVE').map((l) => ({ orderLineId: l.id, productId: l.productId, name: l.name, quantity: Number(l.quantity), pickedQty: 0, substitute: null, status: 'pending' })) } });
      await tx.retailMarketplaceChannel.update({ where: { id: channel.id }, data: { lastOrderAt: new Date() } });
      await emitEvent(tx, ctx, 'marketplace.order.received', { orderId: order.id, provider: channel.provider, ref });
      await notificationsService.notify(tx, ctx, { type: 'marketplace.order', title: `New ${PROVIDERS[channel.provider] || channel.name} order`, body: `${order.number} · ${lines.length} item(s) to pick`, data: { orderId: order.id, pickId: pick.id } });
      return { data: { orderId: order.id, number: order.number, pickId: pick.id, totalCents: order.totalCents } };
    });
  },
};
