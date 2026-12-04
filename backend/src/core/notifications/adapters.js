import nodemailer from 'nodemailer';
import { env } from '../../shared/config/env.js';
import { logger } from '../../shared/logger/index.js';

/** Email via SMTP (Nodemailer). Without SMTP_HOST, messages are logged (subject only) — development mode. */
let transport;
export async function sendMailRaw({ to, subject, text, html }) {
  if (!env.SMTP_HOST) {
    logger.info({ to: to.replace(/(.).+(@.+)/, '$1***$2'), subject }, 'email (dev: SMTP not configured)');
    return { provider: 'log' };
  }
  transport ??= nodemailer.createTransport({ host: env.SMTP_HOST, port: env.SMTP_PORT, secure: env.SMTP_PORT === 465, auth: env.SMTP_USER ? { user: env.SMTP_USER, pass: env.SMTP_PASS } : undefined });
  const info = await transport.sendMail({ from: env.MAIL_FROM, to, subject, text, html });
  return { provider: 'smtp', id: info.messageId };
}

/** Switchable SMS adapter (Twilio, Telnyx, ... added as providers). "log" provider for development. */
const smsProviders = {
  log: async ({ to, body }) => { logger.info({ to: String(to).slice(-4), length: body.length }, 'sms (log provider)'); return { provider: 'log' }; },
};
export async function sendSmsRaw({ to, body }) {
  const provider = smsProviders[env.SMS_PROVIDER] || smsProviders.log;
  return provider({ to, body });
}
