import { useEffect, useRef } from 'react';
import { normalizeBarcode } from '../utils/barcode.js';

/**
 * Keyboard-wedge scanner: scanners type fast and end with Enter. Collects keystrokes arriving < 35 ms apart
 * on the window (ignored while a text field has focus, so cashiers can still type), then calls onScan(code).
 */
export function useBarcodeScanner(onScan, { minLength = 4, maxGapMs = 35, prefix = '', suffix = '', enabled = true } = {}) {
  const buf = useRef({ chars: '', last: 0 });
  const cb = useRef(onScan);
  cb.current = onScan;
  useEffect(() => {
    if (!enabled) return undefined;
    const onKey = (e) => {
      const t = e.target;
      if (t && (t.tagName === 'INPUT' || t.tagName === 'TEXTAREA' || t.isContentEditable)) return;
      const now = performance.now();
      if (now - buf.current.last > maxGapMs) buf.current.chars = '';
      buf.current.last = now;
      if (e.key === 'Enter') {
        const code = normalizeBarcode(buf.current.chars, { prefix, suffix });
        buf.current.chars = '';
        if (code.length >= minLength) { e.preventDefault(); cb.current(code); }
        return;
      }
      if (e.key.length === 1) buf.current.chars += e.key;
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [enabled, minLength, maxGapMs, prefix, suffix]);
}
