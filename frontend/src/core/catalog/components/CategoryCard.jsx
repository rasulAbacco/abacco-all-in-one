import { LuFolderTree, LuPencil, LuPlus, LuTrash2 } from 'react-icons/lu';
import { Thumb } from '../../../shared/components/ImageField.jsx';
import { solid, tint } from '../../../shared/utils/color.js';

const cx = (...c) => c.filter(Boolean).join(' ');

/** One top-level category in its own colour: item and sub category counts, sub categories, active switch, actions. */
export function CategoryCard({ category, subs, canManage, busy, onEdit, onDelete, onToggle, onEditSub, onAddSub }) {
  const color = solid(category.color);
  const items = category.productCount + subs.reduce((s, c) => s + (c.productCount || 0), 0);
  return (
    <article data-testid="category-card" className={cx('flex flex-col overflow-hidden rounded-2xl border bg-white dark:bg-[#151918] shadow-sm transition hover:shadow-md', !category.isActive && 'opacity-70')} style={{ borderColor: tint(color, 0.35) }}>
      <header className="relative flex items-center gap-3 px-4 py-3.5 text-white" style={{ background: `linear-gradient(135deg, ${color} 0%, ${tint(color, 0.78)} 100%)` }}>
        {category.imageUrl ? <Thumb url={category.imageUrl} name={category.name} className="rounded-xl ring-1 ring-white/30" /> : <span aria-hidden className="grid h-10 w-10 shrink-0 place-items-center rounded-xl bg-white/20 dark:bg-[#151918]/20 ring-1 ring-white/30"><LuFolderTree className="h-5 w-5" /></span>}
        <div className="min-w-0 flex-1">
          <h2 className="truncate text-[15px] font-semibold leading-5" title={category.name}>{category.name}</h2>
          <p className="text-[12px] text-white/85">{items} item{items === 1 ? '' : 's'}{subs.length ? ` · ${subs.length} sub categor${subs.length === 1 ? 'y' : 'ies'}` : ''}</p>
        </div>
        <span title="Display order" className="rounded-md bg-black/15 px-1.5 py-0.5 text-[11px] font-semibold tabular-nums">#{category.sortOrder}</span>
      </header>
      <div className="flex flex-1 flex-col gap-3 p-3" style={{ background: tint(color, 0.04) }}>
        <div className="flex min-h-[28px] flex-wrap gap-1.5">
          {subs.map((s) => (
            <button key={s.id} type="button" disabled={!canManage} onClick={() => onEditSub(s)} title={canManage ? `Edit ${s.name}` : s.name}
              className={cx('inline-flex items-center gap-1.5 rounded-lg border bg-white dark:bg-[#151918] px-2 py-1 text-[12px] font-medium text-slate-700 dark:text-slate-200 transition enabled:hover:shadow-sm', !s.isActive && 'opacity-60')}
              style={{ borderColor: tint(s.color || color, 0.4) }}>
              <span aria-hidden className="h-2 w-2 rounded-full" style={{ background: solid(s.color || color) }} />{s.name}<span className="tabular-nums text-slate-400">{s.productCount || 0}</span>
            </button>
          ))}
          {!subs.length && <span className="self-center text-[12px] text-slate-500 dark:text-slate-400">No sub categories</span>}
          {canManage && (
            <button type="button" onClick={onAddSub} className="inline-flex items-center gap-1 rounded-lg border border-dashed border-slate-300 dark:border-white/15 px-2 py-1 text-[12px] text-slate-500 dark:text-slate-400 hover:border-slate-400 hover:text-slate-800 dark:hover:text-slate-100">
              <LuPlus className="h-3 w-3" aria-hidden />Sub category
            </button>
          )}
        </div>
        <footer className="mt-auto flex items-center justify-between border-t border-slate-200/70 dark:border-white/10 pt-2">
          <div className="flex items-center gap-2 text-[12px] font-medium">
            <button type="button" role="switch" aria-checked={category.isActive} aria-label={`${category.name} active`} disabled={!canManage || busy} onClick={() => onToggle(!category.isActive)}
              className="relative inline-flex h-5 w-9 shrink-0 items-center rounded-full transition-colors disabled:opacity-50" style={{ background: category.isActive ? color : '#CBD5E1' }}>
              <span className={cx('inline-block h-4 w-4 rounded-full bg-white dark:bg-[#151918] shadow transition-transform', category.isActive ? 'translate-x-[18px]' : 'translate-x-0.5')} />
            </button>
            <span className={category.isActive ? 'text-slate-700 dark:text-slate-200' : 'text-slate-500 dark:text-slate-400'}>{category.isActive ? 'Active' : 'Hidden'}</span>
          </div>
          {canManage && (
            <div className="flex items-center">
              <button type="button" onClick={onEdit} aria-label={`Edit ${category.name}`} title="Edit" className="grid h-8 w-8 place-items-center rounded-lg text-slate-500 dark:text-slate-400 hover:bg-white dark:hover:bg-[#151918] hover:text-slate-900 dark:hover:text-slate-100"><LuPencil className="h-4 w-4" aria-hidden /></button>
              <button type="button" onClick={onDelete} aria-label={`Delete ${category.name}`} title="Delete" className="grid h-8 w-8 place-items-center rounded-lg text-slate-400 hover:bg-red-50 dark:hover:bg-red-500/10 hover:text-red-600 dark:hover:text-red-400"><LuTrash2 className="h-4 w-4" aria-hidden /></button>
            </div>
          )}
        </footer>
      </div>
    </article>
  );
}
