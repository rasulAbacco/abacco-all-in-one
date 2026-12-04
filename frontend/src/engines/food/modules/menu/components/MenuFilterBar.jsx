import { LuFilterX, LuSearch } from 'react-icons/lu';
import { FOOD_TYPES } from '../utils/menuItems.js';

const selectCls = 'h-10 w-full min-w-0 truncate rounded-xl border border-slate-200 dark:border-white/10 bg-white dark:bg-[#151918] pl-3 pr-8 text-[13px] font-medium text-slate-700 dark:text-slate-200 outline-none transition hover:border-slate-300 dark:hover:border-white/15 focus:border-[var(--brand)] focus:ring-2 focus:ring-[var(--brand)]/20';

function FilterSelect({ label, value, onChange, options, allLabel }) {
  return (
    <select aria-label={label} className={selectCls} value={value} onChange={(e) => onChange(e.target.value)}>
      <option value="">{allLabel}</option>
      {options.map((o) => <option key={o.value} value={o.value}>{o.label}</option>)}
    </select>
  );
}

/** Search by name, SKU or barcode; category, sub category, kitchen section, food type, availability, item type. */
export function MenuFilterBar({ filters, onChange, onClear, active, categories, subCategories, stations }) {
  const set = (k) => (v) => onChange({ ...filters, [k]: v, ...(k === 'categoryId' ? { subCategoryId: '' } : {}) });
  return (
    <div className="mb-5 grid gap-2 rounded-2xl border border-slate-200 dark:border-white/10 bg-white dark:bg-[#151918] p-2.5 shadow-sm">
      <div className="flex items-center gap-2">
        <label className="relative min-w-0 flex-1">
          <span className="sr-only">Search items</span>
          <LuSearch aria-hidden className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
          <input type="search" value={filters.q} onChange={(e) => set('q')(e.target.value)} placeholder="Search by name, SKU or barcode"
            className="h-10 w-full rounded-xl border border-slate-200 dark:border-white/10 bg-slate-50 dark:bg-white/[0.03] pl-9 pr-3 text-[13px] outline-none transition placeholder:text-slate-400 focus:border-[var(--brand)] focus:bg-white dark:focus:bg-[#151918] focus:ring-2 focus:ring-[var(--brand)]/20" />
        </label>
        <div className="w-40 shrink-0">
          <select aria-label="Item type" className={selectCls} value={filters.kind} onChange={(e) => set('kind')(e.target.value)}>
            <option value="menu">Menu items</option><option value="ingredient">Ingredients</option><option value="all">All items</option>
          </select>
        </div>
        {active && (
          <button type="button" onClick={onClear} className="inline-flex h-10 shrink-0 items-center gap-1.5 rounded-xl px-3 text-[13px] font-medium text-slate-500 dark:text-slate-400 hover:bg-slate-100 dark:hover:bg-white/10 hover:text-slate-900 dark:hover:text-slate-100">
            <LuFilterX className="h-4 w-4" aria-hidden />Clear
          </button>
        )}
      </div>
      <div className="grid grid-cols-2 gap-2 md:grid-cols-3 xl:grid-cols-5">
        <FilterSelect label="Category" allLabel="All categories" value={filters.categoryId} onChange={set('categoryId')} options={categories.map((c) => ({ value: c.id, label: c.name }))} />
        <FilterSelect label="Sub category" allLabel="All sub categories" value={filters.subCategoryId} onChange={set('subCategoryId')} options={subCategories.map((c) => ({ value: c.id, label: c.name }))} />
        <FilterSelect label="Kitchen section" allLabel="All kitchen sections" value={filters.stationId} onChange={set('stationId')} options={[...stations.map((s) => ({ value: s.id, label: s.name })), { value: 'none', label: 'No section' }]} />
        <FilterSelect label="Veg, non-veg or egg" allLabel="Veg / Non-veg / Egg" value={filters.foodType} onChange={set('foodType')} options={FOOD_TYPES} />
        <FilterSelect label="Availability" allLabel="Available / Unavailable" value={filters.availability} onChange={set('availability')} options={[{ value: 'available', label: 'Available' }, { value: 'unavailable', label: 'Unavailable' }]} />
      </div>
    </div>
  );
}
