import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import selfsigned from 'selfsigned';

/**
 * Local HTTPS certificate for https://localhost:<port>. Generated once per install and kept in the app data
 * folder. The POS browser must trust it once (open https://localhost:8443/status and accept, or install it
 * into the OS trust store; see bridge/README.md).
 */
export function ensureCertificate(dir) {
  mkdirSync(dir, { recursive: true });
  const certPath = join(dir, 'bridge-cert.pem');
  const keyPath = join(dir, 'bridge-key.pem');
  if (!existsSync(certPath) || !existsSync(keyPath)) {
    const pems = selfsigned.generate([{ name: 'commonName', value: 'localhost' }], { days: 825, keySize: 2048, algorithm: 'sha256', extensions: [{ name: 'subjectAltName', altNames: [{ type: 2, value: 'localhost' }, { type: 7, ip: '127.0.0.1' }] }] });
    writeFileSync(certPath, pems.cert, { mode: 0o644 });
    writeFileSync(keyPath, pems.private, { mode: 0o600 });
  }
  return { cert: readFileSync(certPath), key: readFileSync(keyPath) };
}
