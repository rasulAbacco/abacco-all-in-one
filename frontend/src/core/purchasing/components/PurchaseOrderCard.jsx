import { LuCalendarClock, LuClipboardList, LuFactory, LuPackageCheck } from 'react-icons/lu';
import { date, money } from '../../../shared/utils/format.js';
import { statusOf } from '../utils/poStatus.js';
import { PoStatusBadge } from './PoStatusBadge.jsx';
import { taxTerms } from '../../../shared/utils/taxTerms.js';

/** One purchase order on the list: dark-green header with number and status, supplier, dates, total, receive progress. */
export function PurchaseOrderCard({ po, currency, onOpen, onReceive, canReceive }) {
  const s = statusOf(po.status);
  const late = po.expectedAt && ['approved', 'ordered', 'partial'].includes(po.status) && new Date(po.expectedAt) < new Date(new Date().toDateString());
  return (
    <article data-testid="po-card" className="flex flex-col overflow-hidden rounded-2xl border border-emerald-900/15 bg-white dark:bg-[#151918] shadow-sm transition hover:shadow-md">
      <button type="button" onClick={onOpen} className="flex items-center gap-3 bg-gradient-to-br from-[#0f2a21] via-[#14392c] to-[#1d4d3a] px-4 py-3 text-left text-white">
        <span aria-hidden className="grid h-10 w-10 shrink-0 place-items-center rounded-xl bg-white/10 dark:bg-[#151918]/10 ring-1 ring-white/20"><LuClipboardList className="h-5 w-5 text-emerald-200" /></span>
        <div className="min-w-0 flex-1">
          <h2 className="font-mono text-[15px] font-semibold leading-5">{po.number}</h2>
          <p className="truncate text-[12px] text-emerald-100/80">{po.reference ? `Ref ${po.reference} · ` : ''}{po.lineCount} item{po.lineCount === 1 ? '' : 's'}</p>
        </div>
        <PoStatusBadge status={po.status} />
      </button>
      <div className="flex flex-1 flex-col gap-2 bg-emerald-50/30 dark:bg-emerald-500/10 p-3 text-[13px]">
        <div className="flex items-center gap-2 text-slate-700 dark:text-slate-200"><LuFactory aria-hidden className="h-3.5 w-3.5 shrink-0 text-emerald-700/70" /><span className="truncate font-medium">{po.supplier?.name}</span></div>
        <div className={`flex items-center gap-2 ${late ? 'font-medium text-red-600 dark:text-red-400' : 'text-slate-500 dark:text-slate-400'}`}><LuCalendarClock aria-hidden className="h-3.5 w-3.5 shrink-0" />{po.expectedAt ? `Expected ${date(po.expectedAt)}${late ? ' · late' : ''}` : `Created ${date(po.createdAt)}`}</div>
        {['ordered', 'partial', 'received', 'closed'].includes(po.status) && (
          <div>
            <div className="mb-1 flex justify-between text-[11px] text-slate-500 dark:text-slate-400"><span>Received</span><span className="tabular-nums">{po.receivedPercent}%</span></div>
            <div className="h-1.5 overflow-hidden rounded-full bg-slate-200 dark:bg-white/10"><div className="h-full rounded-full" style={{ width: `${po.receivedPercent}%`, background: s.bar }} /></div>
          </div>
        )}
        <footer className="mt-auto flex items-center justify-between border-t border-slate-200/70 dark:border-white/10 pt-2">
          <div><div className="text-[11px] text-slate-500 dark:text-slate-400">Total incl. {taxTerms(currency).tax}</div><div className="text-[15px] font-semibold tabular-nums text-slate-900 dark:text-slate-100">{money(po.totalCents, currency)}</div></div>
          <div className="flex items-center gap-1">
            {canReceive && ['approved', 'ordered', 'partial'].includes(po.status) && (
              <button type="button" onClick={onReceive} className="inline-flex h-8 items-center gap-1 rounded-lg bg-emerald-600 px-2.5 text-[12px] font-medium text-white hover:bg-emerald-700"><LuPackageCheck className="h-3.5 w-3.5" aria-hidden />Receive</button>
            )}
            <button type="button" onClick={onOpen} className="inline-flex h-8 items-center rounded-lg px-2.5 text-[12px] font-medium text-emerald-700 dark:text-emerald-300 hover:bg-emerald-50 dark:hover:bg-emerald-500/10">Open</button>
          </div>
        </footer>
      </div>
    </article>
  );
}
