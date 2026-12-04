import rateLimit, { ipKeyGenerator } from 'express-rate-limit';
import { env } from '../config/env.js';

const handler = (req, res) => res.status(429).json({ error: { code: 'RATE_LIMITED', message: 'Too many requests. Please slow down.', requestId: req.id } });

export const apiLimiter = rateLimit({ windowMs: 60_000, limit: env.isTest ? 10_000 : 600, standardHeaders: 'draft-7', legacyHeaders: false, handler });
export const authLimiter = rateLimit({ windowMs: 15 * 60_000, limit: env.isTest ? 10_000 : 30, standardHeaders: 'draft-7', legacyHeaders: false, handler });
export const platformLimiter = rateLimit({ windowMs: 15 * 60_000, limit: env.isTest ? 10_000 : 20, standardHeaders: 'draft-7', legacyHeaders: false, handler });

/**
 * Public self-order (kiosk / table QR). Two layers: per IP before the token check (stops token guessing), then per
 * kiosk device or QR code after it (a whole store can share one IP, so the second key is the token's subject).
 */
const publicKey = (req) => req.publicClient?.key || ipKeyGenerator(req.ip || '');
export const publicIpLimiter = rateLimit({ windowMs: 60_000, limit: env.isTest ? 10_000 : 240, standardHeaders: 'draft-7', legacyHeaders: false, handler });
export const publicReadLimiter = rateLimit({ windowMs: 60_000, limit: env.isTest ? 10_000 : 120, standardHeaders: 'draft-7', legacyHeaders: false, keyGenerator: publicKey, handler });
export const publicOrderLimiter = rateLimit({ windowMs: 10 * 60_000, limit: env.isTest ? 10_000 : 80, standardHeaders: 'draft-7', legacyHeaders: false, keyGenerator: publicKey, handler });
