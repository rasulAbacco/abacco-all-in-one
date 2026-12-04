import pino from 'pino';
import { env } from '../config/env.js';

/** Fields that must never reach logs: secrets, tokens, card data, PHI. */
export const REDACT_PATHS = [
  'req.headers.authorization', 'req.headers.cookie', 'req.headers["x-override-token"]',
  'res.headers["set-cookie"]', '*.password', '*.newPassword', '*.currentPassword', '*.pin', '*.token',
  '*.accessToken', '*.refreshToken', '*.mfaToken', '*.code', '*.secret', '*.cardNumber', '*.cvv',
  '*.passwordHash', '*.mfaSecretEnc', '*.dateOfBirth', '*.insurance', '*.diagnosis', '*.notes', '*.content',
];

export const logger = pino({
  level: env.isTest ? 'silent' : env.LOG_LEVEL,
  redact: { paths: REDACT_PATHS, censor: '[redacted]' },
  base: { service: 'abacco-api' },
  timestamp: pino.stdTimeFunctions.isoTime,
});
