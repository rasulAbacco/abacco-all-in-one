import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { dirname, resolve, sep } from 'node:path';
import { env } from '../../shared/config/env.js';
import { signS3 } from './s3.signer.js';

/**
 * File storage drivers. `local` writes under STORAGE_LOCAL_DIR; `r2` stores in a Cloudflare R2 bucket over the
 * S3 API (signed requests, credentials only from env). Keys are always built by Abacco (tenant-prefixed), never by users.
 */
const localDriver = {
  name: 'local',
  async put(key, buffer) { const p = safePath(key); await mkdir(dirname(p), { recursive: true }); await writeFile(p, buffer); },
  async get(key) { return readFile(safePath(key)); },
  publicUrl: () => null,
};
function safePath(key) {
  const root = resolve(env.STORAGE_LOCAL_DIR);
  const p = resolve(root, key);
  if (!p.startsWith(root + sep)) throw new Error('Bad storage key');
  return p;
}

export function r2Config(src = env) {
  return {
    accountId: src.R2_ACCOUNT_ID, accessKeyId: src.R2_ACCESS_KEY_ID, secretAccessKey: src.R2_SECRET_ACCESS_KEY, bucket: src.R2_BUCKET,
    endpoint: (src.R2_ENDPOINT || (src.R2_ACCOUNT_ID ? `https://${src.R2_ACCOUNT_ID}.r2.cloudflarestorage.com` : '')).replace(/\/$/, ''),
    publicUrl: (src.R2_PUBLIC_URL || '').replace(/\/$/, ''),
  };
}

export function createR2Driver(cfg = r2Config(), fetchImpl = (...a) => fetch(...a)) {
  const missing = ['accessKeyId', 'secretAccessKey', 'bucket', 'endpoint'].filter((k) => !cfg[k]);
  if (missing.length) throw new Error(`R2 storage is missing settings: ${missing.join(', ')}`);
  const objectUrl = (key) => `${cfg.endpoint}/${cfg.bucket}/${key.split('/').map(encodeURIComponent).join('/')}`;
  const call = async (method, key, body, headers = {}) => {
    const url = objectUrl(key);
    const signed = signS3({ method, url, headers, body: body || '', accessKeyId: cfg.accessKeyId, secretAccessKey: cfg.secretAccessKey });
    delete signed.host;
    const res = await fetchImpl(url, { method, headers: signed, body: body || undefined });
    if (!res.ok) { const err = new Error(`R2 ${method} failed (${res.status})`); err.status = res.status; throw err; }
    return res;
  };
  return {
    name: 'r2',
    async put(key, buffer, mimeType) { await call('PUT', key, buffer, { 'content-type': mimeType, 'cache-control': 'public, max-age=31536000, immutable' }); },
    async get(key) { return Buffer.from(await (await call('GET', key)).arrayBuffer()); },
    publicUrl: (key) => (cfg.publicUrl ? `${cfg.publicUrl}/${key.split('/').map(encodeURIComponent).join('/')}` : null),
  };
}

let r2;
/** The driver new files go to (STORAGE_DRIVER) and the driver an existing file was written with. */
export function storageDriver(name = env.STORAGE_DRIVER) {
  if (name === 'r2') { r2 ||= createR2Driver(); return r2; }
  return localDriver;
}
/** Bucket shared with other apps: every Abacco key lives under this prefix. */
export const keyPrefix = () => (env.STORAGE_DRIVER === 'r2' && env.STORAGE_PREFIX ? `${env.STORAGE_PREFIX.replace(/^\/+|\/+$/g, '')}/` : '');
