/**
 * Prints a server-built document ({ lines: [{ text | left/right | divider | cut, bold, size, align }] }) through
 * the browser's print dialog using a hidden iframe (80 mm receipt layout). Used for guest checks and kitchen
 * tickets when no Device Bridge printer is paired.
 */
const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

export function documentToHtml(doc, title = 'Print') {
  const rows = (doc?.lines || []).map((l) => {
    if (l.divider) return '<hr/>';
    if (l.cut) return '';
    const style = `${l.bold ? 'font-weight:700;' : ''}${l.size === 2 ? 'font-size:16px;' : ''}${l.align === 'center' ? 'text-align:center;' : ''}`;
    if (l.left !== undefined) return `<div class="row" style="${style}"><span>${esc(l.left)}</span><span>${esc(l.right)}</span></div>`;
    return `<div style="${style}">${esc(l.text)}</div>`;
  }).join('');
  return `<!doctype html><html><head><meta charset="utf-8"><title>${esc(title)}</title><style>
    @page { size: 80mm auto; margin: 4mm; } body { font: 12px/1.35 ui-monospace, Menlo, monospace; width: 72mm; margin: 0; color: #000; }
    .row { display: flex; justify-content: space-between; gap: 8px; } hr { border: 0; border-top: 1px dashed #000; margin: 4px 0; }
  </style></head><body>${rows}</body></html>`;
}

export function printDocument(doc, title) {
  const frame = document.createElement('iframe');
  frame.setAttribute('aria-hidden', 'true');
  Object.assign(frame.style, { position: 'fixed', right: '0', bottom: '0', width: '0', height: '0', border: '0' });
  document.body.appendChild(frame);
  const w = frame.contentWindow;
  w.document.open(); w.document.write(documentToHtml(doc, title)); w.document.close();
  setTimeout(() => { try { w.focus(); w.print(); } finally { setTimeout(() => frame.remove(), 1000); } }, 50);
}
