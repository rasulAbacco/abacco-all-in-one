/** Date range helpers. Reports accept ?from=YYYY-MM-DD&to=YYYY-MM-DD (inclusive) in the business timezone. */
export function dayRange(from, to, tz = 'UTC') {
  const start = from ? zonedStart(from, tz) : zonedStart(todayIn(tz), tz);
  const endDay = to || from || todayIn(tz);
  const end = new Date(zonedStart(endDay, tz).getTime() + 86400000);
  return { start, end };
}

export function todayIn(tz) {
  return new Intl.DateTimeFormat('en-CA', { timeZone: tz, year: 'numeric', month: '2-digit', day: '2-digit' }).format(new Date());
}

function zonedStart(ymd, tz) {
  const [y, m, d] = ymd.split('-').map(Number);
  const utc = Date.UTC(y, m - 1, d);
  const offset = tzOffsetMinutes(new Date(utc), tz);
  return new Date(utc - offset * 60000);
}

function tzOffsetMinutes(date, tz) {
  const parts = new Intl.DateTimeFormat('en-US', { timeZone: tz, hourCycle: 'h23', year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', second: '2-digit' }).formatToParts(date);
  const get = (t) => Number(parts.find((p) => p.type === t).value);
  const asUtc = Date.UTC(get('year'), get('month') - 1, get('day'), get('hour'), get('minute'), get('second'));
  return (asUtc - date.getTime()) / 60000;
}
