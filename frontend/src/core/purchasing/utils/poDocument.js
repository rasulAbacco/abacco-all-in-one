/**
 * Printable A4 purchase order (browser print dialog → paper or "Save as PDF") and a CSV export for spreadsheets
 * or emailing to the supplier. Built from the PO detail the API returns; no server round-trip.
 */
import { money, qty } from '../../../shared/utils/format.js';
import { statusOf } from './poStatus.js';
import { taxByRate } from './poMath.js';
import { taxTerms } from '../../../shared/utils/taxTerms.js';

const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const day = (d) => (d ? new Date(d).toLocaleDateString(undefined, { day: '2-digit', month: 'short', year: 'numeric' }) : '—');

export function poToHtml(po, { businessName = '', currency } = {}) {
  const m = (c) => money(c, currency);
  const T = taxTerms(currency).tax;
  const s = po.supplier || {};
  const rows = po.lines.map((l, i) => `<tr><td>${i + 1}</td><td>${esc(l.productName)}</td><td class="r">${qty(l.quantity)} ${esc(l.unit || '')}</td><td class="r">${m(l.unitCostCents)}</td><td class="r">${l.taxRate ? `${qty(l.taxRate)}%` : '—'}</td><td class="r">${m(l.totalCents + l.taxCents)}</td></tr>`).join('');
  const gst = taxByRate(po.lines).map((t) => `<tr><td>${T} ${qty(t.rate)}%</td><td class="r">${m(t.cents)}</td></tr>`).join('');
  return `<!doctype html><html><head><meta charset="utf-8"><title>${esc(po.number)}</title><style>
    @page { size: A4; margin: 14mm; } * { box-sizing: border-box; }
    body { font: 12px/1.45 Inter, -apple-system, "Segoe UI", Roboto, sans-serif; color: #0f172a; margin: 0; }
    .band { background: #0f2a21; color: #fff; padding: 14px 18px; border-radius: 8px; display: flex; justify-content: space-between; align-items: center; }
    .band h1 { margin: 0; font-size: 20px; letter-spacing: .5px; } .band .n { font-size: 15px; font-weight: 600; text-align: right; }
    .band small { display: block; color: #a7f3d0; font-weight: 400; }
    .cols { display: flex; gap: 16px; margin: 16px 0; } .box { flex: 1; border: 1px solid #d1fae5; border-radius: 8px; padding: 10px 12px; }
    .box h2 { margin: 0 0 4px; font-size: 10px; text-transform: uppercase; letter-spacing: .6px; color: #047857; }
    table { width: 100%; border-collapse: collapse; } th { background: #ecfdf5; color: #065f46; font-size: 10px; text-transform: uppercase; letter-spacing: .5px; text-align: left; }
    th, td { padding: 6px 8px; border-bottom: 1px solid #e2e8f0; } .r { text-align: right; white-space: nowrap; }
    .totals { width: 260px; margin: 12px 0 0 auto; } .totals td { border: 0; padding: 3px 8px; } .grand td { border-top: 2px solid #0f2a21; font-weight: 700; font-size: 14px; }
    .notes { margin-top: 18px; color: #334155; } .sign { margin-top: 48px; display: flex; justify-content: space-between; color: #64748b; }
    .sign div { border-top: 1px solid #94a3b8; padding-top: 4px; width: 200px; text-align: center; }
  </style></head><body>
    <div class="band"><div><h1>PURCHASE ORDER</h1><small>${esc(businessName)}</small></div><div class="n">${esc(po.number)}<small>${esc(statusOf(po.status).label)}</small></div></div>
    <div class="cols">
      <div class="box"><h2>Supplier</h2><strong>${esc(s.name)}</strong>${s.contactName ? `<br>${esc(s.contactName)}` : ''}${s.phone ? `<br>${esc(s.phone)}` : ''}${s.email ? `<br>${esc(s.email)}` : ''}${s.address ? `<br>${esc(s.address)}` : ''}${s.taxId ? `<br>${taxTerms(currency).taxId}: ${esc(s.taxId)}` : ''}</div>
      <div class="box"><h2>Order</h2>Date: ${day(po.createdAt)}<br>Expected: ${day(po.expectedAt)}${po.reference ? `<br>Reference: ${esc(po.reference)}` : ''}${s.paymentTerms ? `<br>Terms: ${esc(s.paymentTerms)}` : ''}${po.sentAt ? `<br>Sent: ${day(po.sentAt)}` : ''}</div>
    </div>
    <table><thead><tr><th>#</th><th>Item</th><th class="r">Qty</th><th class="r">Unit cost</th><th class="r">${T}</th><th class="r">Amount</th></tr></thead><tbody>${rows}</tbody></table>
    <table class="totals"><tr><td>Subtotal</td><td class="r">${m(po.subtotalCents)}</td></tr>${gst}<tr class="grand"><td>Total</td><td class="r">${m(po.totalCents)}</td></tr></table>
    ${po.notes ? `<div class="notes"><strong>Notes</strong><br>${esc(po.notes)}</div>` : ''}
    <div class="sign"><div>Prepared by</div><div>Authorised signatory</div></div>
  </body></html>`;
}

const csvCell = (v) => { const s = String(v ?? ''); return /[",\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s; };
const dec = (c) => (Number(c) / 100).toFixed(2);

export function poToCsv(po, { currency } = {}) {
  const T = taxTerms(currency).tax;
  const head = [['Purchase order', po.number], ['Supplier', po.supplier?.name], ['Status', statusOf(po.status).label], ['Date', String(po.createdAt || '').slice(0, 10)], ['Expected', String(po.expectedAt || '').slice(0, 10)], ['Reference', po.reference || ''], []];
  const cols = ['Item', 'Unit', 'Quantity', 'Received', 'Unit cost', `${T} %`, 'Amount', T, 'Line total'];
  const rows = po.lines.map((l) => [l.productName, l.unit || '', l.quantity, l.receivedQty, dec(l.unitCostCents), l.taxRate, dec(l.totalCents), dec(l.taxCents), dec(l.totalCents + l.taxCents)]);
  const foot = [[], ['', '', '', '', '', 'Subtotal', dec(po.subtotalCents)], ['', '', '', '', '', T, dec(po.taxCents)], ['', '', '', '', '', 'Total', dec(po.totalCents)]];
  return [...head, cols, ...rows, ...foot].map((r) => r.map(csvCell).join(',')).join('\r\n');
}

export function printHtml(html) {
  const frame = document.createElement('iframe');
  frame.setAttribute('aria-hidden', 'true');
  Object.assign(frame.style, { position: 'fixed', right: '0', bottom: '0', width: '0', height: '0', border: '0' });
  document.body.appendChild(frame);
  const w = frame.contentWindow;
  w.document.open(); w.document.write(html); w.document.close();
  setTimeout(() => { try { w.focus(); w.print(); } finally { setTimeout(() => frame.remove(), 1000); } }, 100);
}

/** Byte-order mark so Excel opens the CSV as UTF-8 (₹ and other symbols). */
const BOM = String.fromCharCode(0xfeff);

export function downloadCsv(filename, csv) {
  const url = URL.createObjectURL(new Blob([BOM + csv], { type: 'text/csv;charset=utf-8' }));
  const a = Object.assign(document.createElement('a'), { href: url, download: filename });
  document.body.appendChild(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}
