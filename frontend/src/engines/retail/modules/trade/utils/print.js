/** Escape text for the printable HTML of quotes and statements. */
export const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

/** Opens a plain, printer-friendly page (A4, black on white) and the print dialog. Body is trusted HTML built with esc(). */
export function printDocument(title, body) {
  const w = window.open('', '_blank', 'width=820,height=1000');
  if (!w) return false;
  w.document.write(`<!doctype html><html><head><meta charset="utf-8"><title>${esc(title)}</title><style>
    body{font:13px/1.45 system-ui,-apple-system,Segoe UI,Roboto,sans-serif;color:#111;margin:32px}
    h1{font-size:20px;margin:0}h2{font-size:15px;margin:4px 0 16px;color:#444}
    table{width:100%;border-collapse:collapse;margin:12px 0}th,td{padding:6px 8px;border-bottom:1px solid #ddd;text-align:left;vertical-align:top}
    th{font-size:11px;text-transform:uppercase;color:#555}.r{text-align:right}.muted{color:#666;font-size:12px}
    @media print{body{margin:12mm}}</style></head><body>${body}</body></html>`);
  w.document.close();
  w.focus();
  setTimeout(() => w.print(), 200);
  return true;
}
