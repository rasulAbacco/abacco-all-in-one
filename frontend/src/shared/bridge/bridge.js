/**
 * Talks to the local Abacco Device Bridge (Electron app on the till PC) for printers, the cash drawer and
 * scales. The Bridge only accepts calls from allowed origins carrying the key it issued at pairing; the key
 * is a local capability for this browser profile (it cannot be used from another machine: the Bridge only
 * listens on 127.0.0.1).
 */
const URL_ = (import.meta.env.VITE_BRIDGE_URL || 'https://localhost:8443').replace(/\/$/, '');
const KEY = 'abacco.bridge.key';

export const bridge = {
  url: URL_,
  isPaired: () => !!localStorage.getItem(KEY),
  forget: () => localStorage.removeItem(KEY),
  async call(method, path, body, { timeoutMs = 6000 } = {}) {
    const ctl = new AbortController();
    const t = setTimeout(() => ctl.abort(), timeoutMs);
    try {
      const res = await fetch(`${URL_}${path}`, { method, signal: ctl.signal, headers: { 'Content-Type': 'application/json', ...(localStorage.getItem(KEY) ? { 'X-Bridge-Key': localStorage.getItem(KEY) } : {}) }, body: body ? JSON.stringify(body) : undefined });
      const data = await res.json().catch(() => ({}));
      if (res.status === 401 && data?.error?.code === 'BRIDGE_KEY_REQUIRED') localStorage.removeItem(KEY);
      if (!res.ok) throw new Error(data?.error?.message || `Bridge error ${res.status}`);
      return data.data;
    } catch (e) {
      if (e.name === 'AbortError' || e instanceof TypeError) throw new Error('The Abacco Bridge is not reachable on this computer.');
      throw e;
    } finally { clearTimeout(t); }
  },
  status: () => bridge.call('GET', '/status'),
  async pair(code) { const r = await bridge.call('POST', '/pair', { code }); localStorage.setItem(KEY, r.key); return r; },
  async unpair() { try { await bridge.call('POST', '/unpair'); } finally { localStorage.removeItem(KEY); } },
  printReceipt: (order, business) => bridge.call('POST', '/print/receipt', { order, business: { businessName: business?.businessName, currency: business?.currency, settings: { receiptHeader: business?.settings?.receiptHeader, receiptFooter: business?.settings?.receiptFooter } } }),
  printKitchen: (ticket) => bridge.call('POST', '/print/kitchen', { ticket }),
  /** Cup labels (counter service): one small label per drink on the label printer (or the kitchen / receipt printer). */
  printLabels: (labels) => bridge.call('POST', '/print/labels', { labels }),
  openDrawer: () => bridge.call('POST', '/drawer/open'),
  readScale: () => bridge.call('GET', '/scale/weight'),
};
