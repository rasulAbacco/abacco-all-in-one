import express, { Router } from 'express';
import { env } from '../shared/config/env.js';
import { hmac, safeEqual } from '../shared/crypto/index.js';
import { withSystem } from '../shared/db/transaction.js';
import { logger } from '../shared/logger/index.js';
import { billingService } from '../platform/billing/billing.service.js';
import { activateFromCheckoutSession } from '../core/subscriptions/checkout.service.js';
import { marketplaceService } from '../engines/retail/marketplace/marketplace.service.js';

const TOLERANCE_SECONDS = 300;

/** Stripe-Signature: t=<unix>,v1=<hex hmac of "t.payload">. Rejects stale timestamps (replay protection). */
export function verifyStripeSignature(rawBody, header, secret, now = Math.floor(Date.now() / 1000)) {
  if (!secret || !header) return false;
  const parts = Object.fromEntries(header.split(',').map((p) => p.split('=')).filter((p) => p.length === 2).map(([k, v]) => [k.trim(), v.trim()]));
  const t = Number(parts.t);
  if (!t || Math.abs(now - t) > TOLERANCE_SECONDS) return false;
  const expected = hmac(secret, `${t}.${rawBody}`);
  const candidates = header.split(',').filter((p) => p.trim().startsWith('v1=')).map((p) => p.trim().slice(3));
  return candidates.some((sig) => safeEqual(sig, expected));
}

/**
 * Inbound webhooks (raw body, signature verified per provider, stored once by event id so retries are no-ops).
 * Stripe: checkout.session.completed activates a plan bought by the owner (hosted Checkout, metadata set by Abacco);
 * invoice.paid on a subscription linked via Subscription.externalRef renews it (the first invoice is skipped).
 */
export function buildWebhooks() {
  const r = Router();
  r.post('/stripe', express.raw({ type: 'application/json', limit: '512kb' }), async (req, res) => {
    const raw = req.body?.toString('utf8') || '';
    if (!env.STRIPE_WEBHOOK_SECRET) return res.status(503).json({ error: { code: 'NOT_CONFIGURED', message: 'Stripe webhooks are not configured.' } });
    if (!verifyStripeSignature(raw, req.get('stripe-signature'), env.STRIPE_WEBHOOK_SECRET)) return res.status(400).json({ error: { code: 'BAD_SIGNATURE', message: 'Signature check failed.' } });
    let event;
    try { event = JSON.parse(raw); } catch { return res.status(400).json({ error: { code: 'BAD_PAYLOAD', message: 'Invalid JSON.' } }); }
    try {
      const fresh = await withSystem(async (tx) => {
        const seen = await tx.stripeEvent.findUnique({ where: { id: String(event.id) } });
        if (seen?.processedAt) return false;
        if (!seen) {
          const o = event.data?.object || {};
          // Only ids and amounts are stored (no customer details, no card data).
          await tx.stripeEvent.create({ data: { id: String(event.id), type: String(event.type), payload: { id: event.id, type: event.type, object: { id: o.id, subscription: o.subscription, invoice: o.invoice, amount_paid: o.amount_paid, amount_total: o.amount_total, billing_reason: o.billing_reason, payment_status: o.payment_status, metadata: o.metadata } } } });
        }
        return true;
      });
      if (!fresh) return res.json({ received: true, duplicate: true });
      const obj = event.data?.object || {};
      if (event.type === 'checkout.session.completed' && obj.mode === 'subscription' && obj.metadata?.abacco_business_id) {
        // Owner bought / upgraded a plan via hosted Checkout (the return page may have applied it already: idempotent).
        if (['paid', 'no_payment_required'].includes(obj.payment_status)) await activateFromCheckoutSession(obj, { actorType: 'stripe', ip: req.ip, requestId: req.id });
      } else if (event.type === 'invoice.paid' && obj.subscription) {
        // The first invoice is applied by checkout.session.completed; an invoice already recorded is never billed twice.
        if (obj.billing_reason !== 'subscription_create') {
          const ref = String(obj.id);
          const sub = await withSystem((tx) => tx.subscription.findFirst({ where: { externalRef: String(obj.subscription) } }));
          const known = sub && await withSystem((tx) => tx.platformInvoice.findFirst({ where: { subscriptionId: sub.id, externalRef: ref } }));
          if (sub && !known) await billingService.recordPayment({ admin: null, actorType: 'stripe', ip: req.ip, id: req.id }, sub.id, { amountCents: Number(obj.amount_paid || 0), method: 'stripe', reference: ref });
          else if (!sub) logger.warn({ eventId: event.id }, 'stripe invoice.paid for unknown subscription');
        }
      }
      await withSystem((tx) => tx.stripeEvent.update({ where: { id: String(event.id) }, data: { processedAt: new Date() } }));
      return res.json({ received: true });
    } catch (err) {
      logger.error({ err: err.message, eventId: event.id }, 'stripe webhook failed');
      return res.status(500).json({ error: { code: 'WEBHOOK_FAILED', message: 'Will be retried.' } });
    }
  });
  // Delivery marketplaces / own web shop → ONLINE order + pick list (signed per channel; idempotent on the order id).
  r.post('/marketplace/:channelId', express.raw({ type: 'application/json', limit: '256kb' }), async (req, res) => {
    if (!/^[0-9a-f-]{36}$/i.test(req.params.channelId)) return res.status(404).json({ error: { code: 'NOT_FOUND', message: 'Unknown channel.' } });
    try {
      const out = await marketplaceService.intake(req.params.channelId, req.body?.toString('utf8') || '', req.get('x-abacco-signature'));
      return res.status(out.data.duplicate ? 200 : 201).json(out);
    } catch (err) {
      const status = err.status || 500;
      if (status >= 500) logger.error({ err: err.message, channelId: req.params.channelId }, 'marketplace webhook failed');
      return res.status(status).json({ error: { code: err.code || 'WEBHOOK_FAILED', message: status >= 500 ? 'Will be retried.' : err.message, details: err.details } });
    }
  });
  return r;
}
