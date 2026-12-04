import { useState } from 'react';
import { LuChefHat, LuClock, LuPencil, LuSlidersHorizontal, LuTrash2, LuUtensils } from 'react-icons/lu';
import { money } from '../../../../../shared/utils/format.js';
import { solid, tint } from '../../../../../shared/utils/color.js';
import { minutesLabel } from '../utils/menuItems.js';
import { FoodTypeMark, IconButton, Pill, Switch } from './MenuBits.jsx';

const cx = (...c) => c.filter(Boolean).join(' ');

function Thumb({ src, name, color }) {
  const [failed, setFailed] = useState(false);
  if (src && !failed) return <img src={src} alt="" loading="lazy" className="h-14 w-14 shrink-0 rounded-xl object-cover ring-1 ring-slate-200 dark:ring-white/10" onError={() => setFailed(true)} title={name} />;
  return <span aria-hidden className="grid h-14 w-14 shrink-0 place-items-center rounded-xl ring-1" style={{ background: `linear-gradient(135deg, ${tint(color, 0.1)}, ${tint(color, 0.22)})`, color: solid(color), '--tw-ring-color': tint(color, 0.2) }}><LuUtensils className="h-5 w-5" /></span>;
}

/**
 * One menu item: image, veg mark, name and code, sub category, kitchen section, price, prep / serve time,
 * availability switch, active status, extras (modifiers and add-ons), edit and delete.
 */
export function MenuItemCard({ item, color, currency, foodType, subCategory, section, extrasCount, canManage, canToggle, toggling, onToggle, onExtras, onEdit, onDelete }) {
  const code = item.sku || item.shortCode || item.barcode;
  const serve = item.attributes?.serveMinutes;
  return (
    <article data-testid="menu-item-card" className={cx('relative flex flex-col overflow-hidden rounded-2xl border bg-white dark:bg-[#151918] shadow-sm [--card-bg:#fff] dark:[--card-bg:#151918] transition hover:shadow-md', !item.isActive && 'opacity-70')}
      style={{ borderColor: tint(color, 0.3), background: `linear-gradient(180deg, ${tint(color, 0.06)} 0%, var(--card-bg, #fff) 55%)` }}>
      <span aria-hidden className="absolute inset-y-0 left-0 w-1" style={{ background: solid(color) }} />
      <div className="flex gap-3 p-3">
        <Thumb src={item.imageUrl} name={item.name} color={color} />
        <div className="min-w-0 flex-1">
          <div className="flex items-start justify-between gap-2">
            <div className="min-w-0">
              <div className="flex items-center gap-1.5">
                <FoodTypeMark type={foodType} />
                <h3 className="truncate text-[14px] font-semibold leading-5 text-slate-900 dark:text-slate-100" title={item.name}>{item.name}</h3>
              </div>
              <div className="truncate font-mono text-[11px] uppercase tracking-tight text-slate-400">{code || 'No code'}</div>
            </div>
            <div className="shrink-0 text-[15px] font-semibold tabular-nums text-slate-900 dark:text-slate-100">{money(item.priceCents, currency)}</div>
          </div>
          <div className="mt-2 flex flex-wrap gap-1">
            {subCategory && <Pill>{subCategory}</Pill>}
            <Pill icon={LuChefHat} tone={section.station ? 'green' : 'slate'} title={section.inherited ? 'From the category routing (Kitchen setup)' : 'Kitchen section'}>{section.station?.name || 'No section'}</Pill>
            <Pill icon={LuClock} title="Prep / serve time">{minutesLabel(item.prepMinutes)} / {minutesLabel(serve)}</Pill>
            {item.variants?.length > 0 && <Pill tone="amber">{item.variants.length} sizes</Pill>}
          </div>
        </div>
      </div>
      <footer className="mt-auto flex items-center justify-between gap-2 border-t px-3 py-1.5" style={{ borderColor: tint(color, 0.15) }}>
        <div className="flex min-w-0 items-center gap-2">
          <Switch checked={item.isAvailable} disabled={!canToggle || toggling} onChange={onToggle} label={`${item.name} available`} />
          <span className={cx('text-[12px] font-medium', item.isAvailable ? 'text-emerald-700 dark:text-emerald-300' : 'text-slate-500 dark:text-slate-400')}>{item.isAvailable ? 'Available' : 'Unavailable'}</span>
          <span className={cx('rounded-full px-1.5 py-0.5 text-[10px] font-semibold uppercase tracking-wide', item.isActive ? 'bg-emerald-600/10 text-emerald-700 dark:text-emerald-300' : 'bg-slate-200 dark:bg-white/10 text-slate-600 dark:text-slate-300')}>{item.isActive ? 'Active' : 'Inactive'}</span>
        </div>
        {canManage && (
          <div className="flex shrink-0 items-center">
            <button type="button" onClick={onExtras} title="Modifiers and add-ons" className="mr-0.5 inline-flex h-8 items-center gap-1 rounded-lg px-2 text-[12px] font-medium text-emerald-700 dark:text-emerald-300 hover:bg-emerald-50 dark:hover:bg-emerald-500/10">
              <LuSlidersHorizontal className="h-3.5 w-3.5" aria-hidden />Extras{extrasCount ? <span className="rounded bg-emerald-600/10 px-1 text-[10px] tabular-nums">{extrasCount}</span> : null}
            </button>
            <IconButton icon={LuPencil} label={`Edit ${item.name}`} onClick={onEdit} />
            <IconButton icon={LuTrash2} label={`Delete ${item.name}`} tone="red" onClick={onDelete} />
          </div>
        )}
      </footer>
    </article>
  );
}
