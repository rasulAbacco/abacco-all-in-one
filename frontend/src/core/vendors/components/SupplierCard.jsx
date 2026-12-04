import { LuClipboardList, LuFactory, LuMail, LuMapPin, LuPencil, LuPhone, LuPlus, LuReceiptText, LuTrash2 } from 'react-icons/lu';
import { money } from '../../../shared/utils/format.js';
import { taxTerms } from '../../../shared/utils/taxTerms.js';

const cx = (...c) => c.filter(Boolean).join(' ');

/** One supplier: contact details, terms, open purchase orders, active switch and actions, on a dark-green header. */
export function SupplierCard({ supplier: s, currency, canManage, canOrder, busy, onEdit, onDelete, onToggle, onNewPo, onViewPos }) {
  return (
    <article data-testid="supplier-card" className={cx('flex flex-col overflow-hidden rounded-2xl border border-emerald-900/15 bg-white dark:bg-[#151918] shadow-sm transition hover:shadow-md', !s.isActive && 'opacity-70')}>
      <header className="flex items-center gap-3 bg-gradient-to-br from-[#0f2a21] via-[#14392c] to-[#1d4d3a] px-4 py-3.5 text-white">
        <span aria-hidden className="grid h-10 w-10 shrink-0 place-items-center rounded-xl bg-white/10 dark:bg-[#151918]/10 ring-1 ring-white/20"><LuFactory className="h-5 w-5 text-emerald-200" /></span>
        <div className="min-w-0 flex-1">
          <h2 className="truncate text-[15px] font-semibold leading-5" title={s.name}>{s.name}</h2>
          <p className="truncate text-[12px] text-emerald-100/80">{s.contactName || 'No contact person'}{s.paymentTerms ? ` · ${s.paymentTerms}` : ''}</p>
        </div>
        {s.openOrders > 0 && <span title="Open purchase orders" className="rounded-full bg-amber-400/90 px-2 py-0.5 text-[11px] font-semibold text-amber-950">{s.openOrders} open</span>}
      </header>
      <div className="flex flex-1 flex-col gap-1.5 bg-emerald-50/30 dark:bg-emerald-500/10 p-3 text-[13px] text-slate-600 dark:text-slate-300">
        <Row icon={LuPhone} text={s.phone} href={s.phone && `tel:${s.phone.replace(/\s/g, '')}`} empty="No phone" />
        <Row icon={LuMail} text={s.email} href={s.email && `mailto:${s.email}`} empty="No email" />
        <Row icon={LuMapPin} text={s.address} empty="No address" />
        {s.taxId && <Row icon={LuReceiptText} text={`${taxTerms(currency).taxId} ${s.taxId}`} />}
        <div className="mt-1 flex items-center justify-between rounded-xl bg-white dark:bg-[#151918] px-3 py-2 ring-1 ring-emerald-900/10">
          <span className="text-[12px] text-slate-500 dark:text-slate-400">Open orders</span>
          <span className="font-semibold tabular-nums text-slate-900 dark:text-slate-100">{s.openOrders} · {money(s.openValueCents, currency)}</span>
        </div>
        <footer className="mt-auto flex items-center justify-between border-t border-slate-200/70 dark:border-white/10 pt-2">
          <div className="flex items-center gap-2 text-[12px] font-medium">
            <button type="button" role="switch" aria-checked={s.isActive} aria-label={`${s.name} active`} disabled={!canManage || busy} onClick={() => onToggle(!s.isActive)}
              className={cx('relative inline-flex h-5 w-9 shrink-0 items-center rounded-full transition-colors disabled:opacity-50', s.isActive ? 'bg-emerald-600' : 'bg-slate-300 dark:bg-white/15')}>
              <span className={cx('inline-block h-4 w-4 rounded-full bg-white dark:bg-[#151918] shadow transition-transform', s.isActive ? 'translate-x-[18px]' : 'translate-x-0.5')} />
            </button>
            <span className={s.isActive ? 'text-slate-700 dark:text-slate-200' : 'text-slate-500 dark:text-slate-400'}>{s.isActive ? 'Active' : 'Off'}</span>
          </div>
          <div className="flex items-center">
            <button type="button" onClick={onViewPos} title="Purchase orders" aria-label={`Purchase orders for ${s.name}`} className="grid h-8 w-8 place-items-center rounded-lg text-slate-500 dark:text-slate-400 hover:bg-white dark:hover:bg-[#151918] hover:text-slate-900 dark:hover:text-slate-100"><LuClipboardList className="h-4 w-4" aria-hidden /></button>
            {canOrder && s.isActive && <button type="button" onClick={onNewPo} className="mr-0.5 inline-flex h-8 items-center gap-1 rounded-lg px-2 text-[12px] font-medium text-emerald-700 dark:text-emerald-300 hover:bg-emerald-50 dark:hover:bg-emerald-500/10"><LuPlus className="h-3.5 w-3.5" aria-hidden />PO</button>}
            {canManage && <button type="button" onClick={onEdit} aria-label={`Edit ${s.name}`} title="Edit" className="grid h-8 w-8 place-items-center rounded-lg text-slate-500 dark:text-slate-400 hover:bg-white dark:hover:bg-[#151918] hover:text-slate-900 dark:hover:text-slate-100"><LuPencil className="h-4 w-4" aria-hidden /></button>}
            {canManage && <button type="button" onClick={onDelete} aria-label={`Delete ${s.name}`} title="Delete" className="grid h-8 w-8 place-items-center rounded-lg text-slate-400 hover:bg-red-50 dark:hover:bg-red-500/10 hover:text-red-600 dark:hover:text-red-400"><LuTrash2 className="h-4 w-4" aria-hidden /></button>}
          </div>
        </footer>
      </div>
    </article>
  );
}

function Row({ icon: I, text, href, empty }) {
  if (!text && !empty) return null;
  const body = text ? (href ? <a href={href} className="truncate hover:text-emerald-700 dark:hover:text-emerald-300 hover:underline">{text}</a> : <span className="truncate" title={text}>{text}</span>) : <span className="text-slate-500 dark:text-slate-400">{empty}</span>;
  return <div className="flex min-w-0 items-center gap-2"><I aria-hidden className="h-3.5 w-3.5 shrink-0 text-emerald-700/70" />{body}</div>;
}
