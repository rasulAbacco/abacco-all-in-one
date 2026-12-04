import { toCsv } from '../../shared/utils/csv.js';

const SOLD = ['PAID', 'PARTIALLY_REFUNDED', 'REFUNDED'];
const dollars = (c) => (Number(c || 0) / 100).toFixed(2);

/**
 * Daily sales journal for the accountant: one row per store day with gross sales, discounts, net sales, tax,
 * tips, refunds, each tender, and expenses. Plain CSV that QuickBooks / Xero import as a journal or sales summary.
 */
export async function salesJournal(tx, ctx, { start, end, tz, from, to }) {
  const b = ctx.businessId;
  const [days, tenders, refunds, expenses] = await Promise.all([
    tx.$queryRaw`SELECT to_char(closed_at AT TIME ZONE ${tz}, 'YYYY-MM-DD') AS day, COUNT(*)::int AS bills, SUM(subtotal_cents)::bigint AS gross,
        SUM(line_discount_cents + bill_discount_cents)::bigint AS discounts, SUM(tax_cents)::bigint AS tax, SUM(tip_cents)::bigint AS tips,
        SUM(service_charge_cents)::bigint AS service, SUM(total_cents)::bigint AS total
      FROM core.orders WHERE business_id = ${b}::uuid AND status = ANY(${SOLD}) AND closed_at >= ${start} AND closed_at < ${end} GROUP BY 1`,
    tx.$queryRaw`SELECT to_char(created_at AT TIME ZONE ${tz}, 'YYYY-MM-DD') AS day, method, SUM(amount_cents)::bigint AS amount
      FROM core.payments WHERE business_id = ${b}::uuid AND status = 'captured' AND created_at >= ${start} AND created_at < ${end} GROUP BY 1, 2`,
    tx.$queryRaw`SELECT to_char(created_at AT TIME ZONE ${tz}, 'YYYY-MM-DD') AS day, SUM(amount_cents)::bigint AS amount
      FROM core.refunds WHERE business_id = ${b}::uuid AND created_at >= ${start} AND created_at < ${end} GROUP BY 1`,
    tx.$queryRaw`SELECT to_char(spent_on, 'YYYY-MM-DD') AS day, SUM(amount_cents)::bigint AS amount
      FROM core.expenses WHERE business_id = ${b}::uuid AND spent_on >= ${from}::date AND spent_on <= ${to}::date AND status <> 'rejected' GROUP BY 1`,
  ]);
  const methods = [...new Set(tenders.map((t) => t.method))].sort();
  const allDays = [...new Set([...days, ...tenders, ...refunds, ...expenses].map((x) => x.day))].sort();
  const rows = allDays.map((day) => {
    const d = days.find((x) => x.day === day) || {};
    const row = { date: day, bills: d.bills || 0, gross_sales: dollars(d.gross), discounts: dollars(d.discounts), net_sales: dollars(Number(d.gross || 0) - Number(d.discounts || 0)), tax: dollars(d.tax), service_charge: dollars(d.service), tips: dollars(d.tips), total_collected: dollars(d.total), refunds: dollars(refunds.find((x) => x.day === day)?.amount) };
    for (const m of methods) row[`tender_${m.toLowerCase()}`] = dollars(tenders.find((x) => x.day === day && x.method === m)?.amount);
    row.expenses = dollars(expenses.find((x) => x.day === day)?.amount);
    return row;
  });
  const columns = ['date', 'bills', 'gross_sales', 'discounts', 'net_sales', 'tax', 'service_charge', 'tips', 'total_collected', 'refunds', ...methods.map((m) => `tender_${m.toLowerCase()}`), 'expenses'];
  return { rows, columns, csv: toCsv(rows, columns) };
}
