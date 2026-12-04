/**
 * Scale driver. Most retail scales stream or answer with lines such as
 *   "ST,GS,+  1.234kg"  (stable, gross)    "US,GS,+  0.998kg" (unstable)
 *   "   1.234 kg"  /  "0.552LB"  /  "W:+001.234kg"
 * parseScaleLine() normalises those to { weightKg, stable }. Serial access uses the optional `serialport`
 * package; `simulated` returns a fixed weight for training/demo.
 */
export function parseScaleLine(raw) {
  const s = String(raw || '').trim();
  const m = s.match(/([+-]?\s*\d+(?:[.,]\d+)?)\s*(kg|g|lb|lbs|oz)\b/i);
  if (!m) return null;
  const value = Number(m[1].replace(/\s/g, '').replace(',', '.'));
  if (!Number.isFinite(value)) return null;
  const unit = m[2].toLowerCase();
  const factor = { kg: 1, g: 0.001, lb: 0.45359237, lbs: 0.45359237, oz: 0.028349523125 }[unit];
  const weightKg = Math.round(value * factor * 1000) / 1000;
  const stable = !/^US\b|unstable|\?/i.test(s);
  return { weightKg, stable, negative: weightKg < 0 };
}

export async function createScale(spec, { log = () => {} } = {}) {
  if (!spec || spec === 'none') return null;
  if (spec.startsWith('simulated')) {
    const kg = Number(spec.split(':')[1] || 1.25);
    return { describe: () => 'simulated', read: async () => ({ weightKg: kg, stable: true, negative: false }), close: async () => {} };
  }
  const [, path, baud = '9600'] = spec.split(':');
  let SerialPort; let ReadlineParser;
  try { ({ SerialPort } = await import('serialport')); ({ ReadlineParser } = await import('@serialport/parser-readline')); }
  catch { throw new Error('Serial scale support needs the optional "serialport" package.'); }
  const port = new SerialPort({ path, baudRate: Number(baud) });
  const parser = port.pipe(new ReadlineParser({ delimiter: '\r\n' }));
  let last = null;
  parser.on('data', (l) => { const r = parseScaleLine(l); if (r) last = { ...r, at: Date.now() }; });
  port.on('error', (e) => log(`scale: ${e.message}`));
  return {
    describe: () => `${path}@${baud}`,
    async read() {
      port.write('W\r\n'); // request weight (scales that stream ignore it)
      const t = Date.now();
      while (Date.now() - t < 1500) { if (last && last.at >= t) return last; await new Promise((r) => setTimeout(r, 50)); }
      if (last && Date.now() - last.at < 3000) return last;
      throw new Error('Scale did not answer.');
    },
    close: () => new Promise((r) => port.close(() => r())),
  };
}
