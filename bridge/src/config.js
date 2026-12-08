import { createPrinter } from './drivers/printer.js';
import { createScale } from './drivers/scale.js';

/** Reads Bridge settings from env-like values (CLI) or the Electron settings file. */
export function loadConfig(src = process.env) {
  const port = Number(src.BRIDGE_PORT || 8443);
  const apiUrl = String(src.BRIDGE_API_URL || 'http://localhost:5001').replace(/\/$/, '');
  if (!/^https?:\/\//.test(apiUrl)) throw new Error('BRIDGE_API_URL must be an http(s) URL');
  return {
    port, apiUrl,
    allowedOrigins: String(src.BRIDGE_ALLOWED_ORIGINS || 'http://localhost:5173').split(',').map((s) => s.trim().replace(/\/$/, '')).filter(Boolean),
    receiptPrinter: src.BRIDGE_RECEIPT_PRINTER || 'console',
    kitchenPrinter: src.BRIDGE_KITCHEN_PRINTER || '',
    // Cup label printer (coffee shop); empty = labels go to the kitchen printer, then the receipt printer.
    labelPrinter: src.BRIDGE_LABEL_PRINTER || '',
    scale: src.BRIDGE_SCALE || 'none',
    paperChars: Number(src.BRIDGE_PAPER_CHARS || 42),
  };
}

export async function loadDevices(config, log) {
  return {
    printers: { receipt: createPrinter(config.receiptPrinter, { log }), kitchen: createPrinter(config.kitchenPrinter, { log }), label: createPrinter(config.labelPrinter, { log }) },
    scale: await createScale(config.scale, { log }),
  };
}
