import net from 'node:net';
import { open } from 'node:fs/promises';

/**
 * Printer transports. Spec strings:
 *   network:<host>:<port>  raw TCP (port 9100 on most Ethernet/Wi-Fi printers)
 *   file:<path>            device file (USB printer class /dev/usb/lp0, Windows shared printer \\\\host\\name)
 *   console                logs the byte count (development / tests)
 */
export function parsePrinterSpec(spec) {
  if (!spec || spec === 'none') return null;
  if (spec === 'console') return { kind: 'console' };
  const [kind, ...rest] = spec.split(':');
  if (kind === 'network') {
    const port = Number(rest.at(-1));
    const host = rest.slice(0, -1).join(':');
    if (!host || !Number.isInteger(port) || port < 1 || port > 65535) throw new Error(`Bad printer spec: ${spec}`);
    return { kind, host, port };
  }
  if (kind === 'file' && rest.length) return { kind, path: rest.join(':') };
  throw new Error(`Bad printer spec: ${spec}`);
}

export function createPrinter(spec, { log = () => {}, timeoutMs = 5000 } = {}) {
  const cfg = parsePrinterSpec(spec);
  if (!cfg) return null;
  return {
    describe: () => (cfg.kind === 'network' ? `${cfg.host}:${cfg.port}` : cfg.kind === 'file' ? cfg.path : 'console'),
    async write(buf) {
      if (cfg.kind === 'console') { log(`printer: ${buf.length} bytes`); return; }
      if (cfg.kind === 'file') { const fh = await open(cfg.path, 'w'); try { await fh.write(buf); } finally { await fh.close(); } return; }
      await new Promise((resolve, reject) => {
        const sock = net.createConnection({ host: cfg.host, port: cfg.port });
        const fail = (err) => { sock.destroy(); reject(err); };
        sock.setTimeout(timeoutMs, () => fail(new Error('Printer did not respond.')));
        sock.on('error', fail);
        sock.on('connect', () => sock.end(buf));
        sock.on('close', (hadError) => { if (!hadError) resolve(); });
      });
    },
  };
}
