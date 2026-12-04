/** "HH:MM" ⇄ minutes after midnight (menus are stored in minutes, business time zone). */
export const toMinutes = (hhmm) => { const [h, m] = String(hhmm || '0:0').split(':').map(Number); return (h || 0) * 60 + (m || 0); };
export const toHHMM = (min) => `${String(Math.floor((min % 1440) / 60)).padStart(2, '0')}:${String(min % 60).padStart(2, '0')}`;
export const DAYS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
export const describeDays = (days = []) => (days.length === 7 ? 'Every day' : [...days].sort().map((d) => DAYS[d]).join(', '));
