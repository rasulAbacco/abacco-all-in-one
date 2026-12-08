/** Window chrome for software mockups (illustrations with sample data). */
export function AppFrame({ title = 'Dashboard', children, className = '', bodyClass = '' }) {
  return (
    <div className={`overflow-hidden rounded-xl border border-[#D5DBE5] bg-white shadow-[0_1px_0_#fff_inset,0_60px_100px_-50px_rgba(10,26,63,.55),0_30px_60px_-40px_rgba(10,26,63,.35)] dark:border-white/10 dark:bg-[#0C1426] dark:shadow-[0_60px_120px_-50px_rgba(0,0,0,.95)] ${className}`}>
      <div className="flex items-center gap-1.5 border-b border-[#E6EAF0] bg-[#F6F7FA] px-3.5 py-2 dark:border-white/[.06] dark:bg-white/[.03]">
        <span className="h-2.5 w-2.5 rounded-full bg-[#FF5F57]" /><span className="h-2.5 w-2.5 rounded-full bg-[#FEBC2E]" /><span className="h-2.5 w-2.5 rounded-full bg-[#28C840]" />
        <span className="ml-3 flex h-5 flex-1 items-center rounded-md bg-white px-2 text-[10px] text-slate-400 ring-1 ring-[#E6EAF0] dark:bg-white/5 dark:text-slate-500 dark:ring-white/5">abacco · {title}</span>
      </div>
      <div className={bodyClass}>{children}</div>
    </div>
  );
}

/** Floating card used around mockups. */
export function FloatCard({ className = '', children }) {
  return <div className={`rounded-xl border border-white/80 bg-white/95 p-3 shadow-[0_30px_60px_-24px_rgba(10,26,63,.5)] backdrop-blur-sm dark:border-white/10 dark:bg-[#111C34]/95 dark:shadow-[0_30px_60px_-24px_rgba(0,0,0,.9)] ${className}`}>{children}</div>;
}

const TONE = {
  green: 'bg-emerald-50 text-emerald-700 dark:bg-emerald-400/10 dark:text-emerald-300',
  amber: 'bg-amber-50 text-amber-700 dark:bg-amber-400/10 dark:text-amber-300',
  blue: 'bg-[#2F5BEA]/10 text-[#2F5BEA] dark:text-[#AFC2FF]',
  red: 'bg-rose-50 text-rose-700 dark:bg-rose-400/10 dark:text-rose-300',
  slate: 'bg-slate-100 text-slate-600 dark:bg-white/5 dark:text-slate-300',
};
export const Pill = ({ tone = 'slate', children, className = '' }) => <span className={`inline-flex items-center rounded px-1.5 py-0.5 text-[9px] font-semibold ${TONE[tone]} ${className}`}>{children}</span>;
