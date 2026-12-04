import rateLimit from 'express-rate-limit';
import { env } from '../config/env.js';

const handler = (req, res) => res.status(429).json({ error: { code: 'RATE_LIMITED', message: 'Too many requests. Please slow down.', requestId: req.id } });

export const apiLimiter = rateLimit({ windowMs: 60_000, limit: env.isTest ? 10_000 : 600, standardHeaders: 'draft-7', legacyHeaders: false, handler });
export const authLimiter = rateLimit({ windowMs: 15 * 60_000, limit: env.isTest ? 10_000 : 30, standardHeaders: 'draft-7', legacyHeaders: false, handler });
export const platformLimiter = rateLimit({ windowMs: 15 * 60_000, limit: env.isTest ? 10_000 : 20, standardHeaders: 'draft-7', legacyHeaders: false, handler });
