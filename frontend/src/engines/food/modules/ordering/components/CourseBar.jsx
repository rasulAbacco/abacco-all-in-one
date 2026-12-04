/** Seat and course pickers for new items, plus "fire" buttons for courses that are on hold. */
const pill = (on) => `min-w-7 rounded-md px-2 py-0.5 ${on ? 'bg-slate-800 text-white dark:bg-white dark:text-slate-900' : 'bg-slate-100 text-slate-600 hover:bg-slate-200 dark:bg-white/5 dark:text-slate-300 dark:hover:bg-white/10'}`;

export function CourseBar({ seats, seat, onSeat, course, onCourse, courses = [], onFire, firing }) {
  const held = courses.filter((c) => c.held > 0 && c.course > 0);
  return (
    <div className="space-y-1.5 border-b border-slate-200 px-3 py-2 text-[11px] dark:border-white/10">
      <div className="flex items-center gap-1 overflow-x-auto">
        <span className="w-12 shrink-0 font-medium uppercase tracking-wide text-slate-400">Seat</span>
        {[0, ...Array.from({ length: Math.max(seats, 1) }, (_, i) => i + 1)].map((s) => (
          <button type="button" key={s} aria-pressed={seat === s} className={pill(seat === s)} onClick={() => onSeat(s)}>{s === 0 ? 'Table' : s}</button>
        ))}
      </div>
      <div className="flex items-center gap-1">
        <span className="w-12 shrink-0 font-medium uppercase tracking-wide text-slate-400">Course</span>
        {[1, 2, 3, 4].map((c) => <button type="button" key={c} aria-pressed={course === c} className={pill(course === c)} onClick={() => onCourse(c)}>{c}</button>)}
        {held.length > 0 && <span className="ml-auto flex gap-1">{held.map((c) => <button type="button" key={c.course} disabled={firing} className="rounded-md bg-orange-500 px-2 py-0.5 font-semibold text-white disabled:opacity-50" onClick={() => onFire(c.course)}>Fire {c.course} ({c.held})</button>)}</span>}
      </div>
    </div>
  );
}
