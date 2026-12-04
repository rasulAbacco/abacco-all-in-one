import { useCallback, useEffect, useState } from 'react';
import { api } from '../api/client.js';
import { loadSnapshot, saveSnapshot } from '../../offline/db.js';
import { imageSrc } from '../components/ImageField.jsx';
import { useBusinessEvents } from '../hooks/useSocket.js';

const withTimeout = (p, ms) => Promise.race([p, new Promise((_, rej) => setTimeout(() => rej(new Error('timeout')), ms))]);

/** Loads every item/category picture once in the background so the service worker has them for offline use. */
function warmPictures(data) {
  const urls = [...(data?.products || []), ...(data?.categories || [])].map((x) => x.imageUrl).filter(Boolean).slice(0, 1500);
  if (!urls.length || typeof Image === 'undefined') return;
  const run = () => { for (const u of urls) { const i = new Image(); i.decoding = 'async'; i.src = imageSrc(u); } };
  if (typeof window !== 'undefined' && window.requestIdleCallback) window.requestIdleCallback(run, { timeout: 5000 }); else setTimeout(run, 1500);
}

/** POS data set from /sync/v1/snapshot, cached in IndexedDB so the till opens and sells while offline. */
export function usePosData(businessId) {
  const [state, setState] = useState({ data: null, error: null, loading: true, fromCache: false });
  const load = useCallback(async () => {
    try {
      const r = await api.get('/snapshot', { base: '/sync/v1' });
      setState({ data: r.data, error: null, loading: false, fromCache: false });
      // The cache write must never hold up the till; a failed write only means no offline copy this time.
      saveSnapshot(businessId, r.data).catch(() => {});
      warmPictures(r.data);
    } catch (error) {
      const cached = await withTimeout(loadSnapshot(businessId), 3000).catch(() => null);
      setState({ data: cached?.data || null, error: cached ? null : error, loading: false, fromCache: !!cached });
    }
  }, [businessId]);
  useEffect(() => { load(); }, [load]);
  // A tax rate or group changed in Settings → Tax: reload, so new items on the till are taxed at the new rate.
  useBusinessEvents(() => { load(); }, ['tax.']);
  return { ...state, reload: load };
}

/** Index products by every code a scanner or cashier may type. */
export function buildIndex(products = []) {
  const map = new Map();
  for (const p of products) {
    for (const c of [p.barcode, p.sku, p.shortCode, p.plu && `PLU:${p.plu}`, ...(p.barcodes || []).map((b) => b.code), ...(p.variants || []).map((v) => v.barcode)]) if (c) map.set(String(c).toUpperCase(), p);
  }
  return map;
}
