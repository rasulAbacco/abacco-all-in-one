import { createCipheriv, createDecipheriv, createHash, createHmac, randomBytes, timingSafeEqual } from 'node:crypto';
import { hash as argonHash, verify as argonVerify } from '@node-rs/argon2';
import { env } from '../config/env.js';

// ── Argon2id password / PIN hashing ──
const ARGON = { memoryCost: 19456, timeCost: 2, parallelism: 1, algorithm: 2 };
export const hashPassword = (plain) => argonHash(plain, ARGON);
export async function verifyPassword(hashValue, plain) {
  if (!hashValue || !plain) return false;
  try { return await argonVerify(hashValue, plain); } catch { return false; }
}

// ── Opaque tokens (refresh, reset, pairing): store only SHA-256 ──
export const randomToken = (bytes = 32) => randomBytes(bytes).toString('base64url');
export const sha256 = (value) => createHash('sha256').update(String(value)).digest('hex');
export const hmac = (secret, value) => createHmac('sha256', secret).update(value).digest('hex');
export function safeEqual(a, b) {
  const x = Buffer.from(String(a));
  const y = Buffer.from(String(b));
  return x.length === y.length && timingSafeEqual(x, y);
}

// ── AES-256-GCM field encryption with versioned keys ("v1:<base64>,v2:<base64>") ──
const keys = new Map(
  env.ENCRYPTION_KEYS.split(',').map((entry) => {
    const [version, b64] = entry.trim().split(':');
    let key = Buffer.from(b64 || '', 'base64');
    if (key.length !== 32) key = createHash('sha256').update(b64 || version).digest();
    return [version, key];
  }),
);
const currentVersion = [...keys.keys()].at(-1);

export function encrypt(plain) {
  if (plain === null || plain === undefined) return null;
  const iv = randomBytes(12);
  const cipher = createCipheriv('aes-256-gcm', keys.get(currentVersion), iv);
  const data = Buffer.concat([cipher.update(String(plain), 'utf8'), cipher.final()]);
  return [currentVersion, iv.toString('base64'), cipher.getAuthTag().toString('base64'), data.toString('base64')].join('.');
}

export function decrypt(payload) {
  if (!payload) return null;
  const [version, iv, tag, data] = payload.split('.');
  const key = keys.get(version);
  if (!key) throw new Error('Unknown encryption key version');
  const decipher = createDecipheriv('aes-256-gcm', key, Buffer.from(iv, 'base64'));
  decipher.setAuthTag(Buffer.from(tag, 'base64'));
  return Buffer.concat([decipher.update(Buffer.from(data, 'base64')), decipher.final()]).toString('utf8');
}
