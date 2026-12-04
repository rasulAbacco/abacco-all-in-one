import { todayIn } from '../../../shared/utils/dates.js';

/** Hotel dates are calendar days (YYYY-MM-DD) in the business timezone, stored as DATE columns. */
export const ymd = (d) => (typeof d === 'string' ? d.slice(0, 10) : d.toISOString().slice(0, 10));
export const asDate = (s) => new Date(`${ymd(s)}T00:00:00.000Z`);
export const addDays = (s, n) => ymd(new Date(asDate(s).getTime() + n * 86400000));
export const nightsBetween = (a, b) => Math.round((asDate(b) - asDate(a)) / 86400000);
export const businessToday = (ctx) => todayIn(ctx.timezone || 'UTC');
