import { useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { LuCalendarDays, LuClock, LuFlame, LuInfo, LuLeaf, LuPencil, LuPlus, LuSearch, LuTrash2 } from 'react-icons/lu';
import { useAuth } from '../../../../../shared/auth/AuthContext.jsx';
import { Button, ErrorText, PageHeader, Spinner } from '../../../../../shared/ui/index.jsx';
import { Tabs } from '../../../../../shared/components/Tabs.jsx';
import { useCategoriesQuery, useProductsQuery } from '../../../../../shared/hooks/useProductsQuery.js';
import { money } from '../../../../../shared/utils/format.js';
import { solid, tint } from '../../../../../shared/utils/color.js';
import { menuApi } from '../api/menu.api.js';
import { useLimits, useMenuMutation, useMenus } from '../hooks/useMenu.js';
import { describeDays, toHHMM } from '../utils/time.js';
import { categoryIndex, groupByCategory } from '../utils/menuItems.js';
import { MenuFormModal } from '../components/MenuFormModal.jsx';
import { LimitModal } from '../components/LimitModal.jsx';
import { NutritionModal } from '../components/NutritionModal.jsx';
import { Switch } from '../components/MenuBits.jsx';

const cx = (...c) => c.filter(Boolean).join(' ');
const STATES = [['', 'All'], ['available', 'Available'], ['limited', 'Limited'], ['out', "Sold out (86'd)"]];
const stateOf = (p, limit) => (!p.isAvailable ? 'out' : limit ? 'limited' : 'available');

function StateBadge({ state, limit }) {
  if (state === 'out') return <span className="rounded-full bg-red-50 dark:bg-red-500/10 px-2 py-0.5 text-[11px] font-semibold text-red-700 dark:text-red-300 ring-1 ring-inset ring-red-600/15">Sold out</span>;
  if (state === 'limited') return <span className="rounded-full bg-amber-50 dark:bg-amber-500/10 px-2 py-0.5 text-[11px] font-semibold text-amber-800 dark:text-amber-300 ring-1 ring-inset ring-amber-600/20">{limit.remaining} left{limit.dailyQty !== null && limit.dailyQty !== undefined ? ` · daily ${limit.dailyQty}` : ''}</span>;
  return <span className="rounded-full bg-emerald-50 dark:bg-emerald-500/10 px-2 py-0.5 text-[11px] font-semibold text-emerald-700 dark:text-emerald-300 ring-1 ring-inset ring-emerald-600/15">Available</span>;
}

/** Availability card: sold-out switch, portion limit and nutrition for one item. */
function AvailabilityCard({ item, color, currency, limit, canToggle, canNutrition, toggling, onToggle, onLimit, onClearLimit, onNutrition }) {
  const a = item.attributes || {};
  const state = stateOf(item, limit);
  return (
    <article data-testid="availability-card" className="relative flex flex-col overflow-hidden rounded-2xl border bg-white dark:bg-[#151918] shadow-sm [--card-bg:#fff] dark:[--card-bg:#151918]" style={{ borderColor: tint(color, 0.3), background: `linear-gradient(180deg, ${tint(color, 0.06)} 0%, var(--card-bg, #fff) 60%)` }}>
      <span aria-hidden className="absolute inset-y-0 left-0 w-1" style={{ background: solid(color) }} />
      <div className="flex items-start justify-between gap-2 px-3.5 pb-2 pt-3">
        <div className="min-w-0">
          <h3 className="truncate text-[14px] font-semibold text-slate-900 dark:text-slate-100" title={item.name}>{item.name}</h3>
          <div className="mt-1"><StateBadge state={state} limit={limit} /></div>
        </div>
        <span className="shrink-0 text-[14px] font-semibold tabular-nums text-slate-900 dark:text-slate-100">{money(item.priceCents, currency)}</span>
      </div>
      <div className="flex min-h-[24px] flex-wrap gap-1 px-3.5 pb-2.5 text-[11px]">
        {a.calories ? <span className="inline-flex items-center gap-1 rounded-md bg-slate-100 dark:bg-white/5 px-1.5 py-0.5 text-slate-600 dark:text-slate-300"><LuFlame className="h-3 w-3" aria-hidden />{a.calories} kcal</span> : null}
        {(a.dietTags || []).map((t) => <span key={t} className="inline-flex items-center gap-1 rounded-md bg-emerald-50 dark:bg-emerald-500/10 px-1.5 py-0.5 text-emerald-700 dark:text-emerald-300"><LuLeaf className="h-3 w-3" aria-hidden />{t}</span>)}
        {(a.allergens || []).length > 0 && <span className="rounded-md bg-amber-50 dark:bg-amber-500/10 px-1.5 py-0.5 text-amber-800 dark:text-amber-300">Allergens: {a.allergens.join(', ')}</span>}
        {!a.calories && !(a.dietTags || []).length && !(a.allergens || []).length && <span className="text-slate-400">No nutrition info</span>}
      </div>
      <footer className="mt-auto flex items-center justify-between gap-2 border-t px-3 py-1.5" style={{ borderColor: tint(color, 0.15) }}>
        <div className="flex items-center gap-2">
          <Switch checked={item.isAvailable} disabled={!canToggle || toggling} onChange={onToggle} label={`${item.name} available`} />
          <span className={cx('text-[12px] font-medium', item.isAvailable ? 'text-emerald-700 dark:text-emerald-300' : 'text-red-600 dark:text-red-400')}>{item.isAvailable ? 'On' : "86'd"}</span>
        </div>
        <div className="flex items-center gap-0.5 text-[12px] font-medium">
          {canToggle && <button type="button" onClick={onLimit} className="rounded-lg px-2 py-1.5 text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-white/10 hover:text-slate-900 dark:hover:text-slate-100">Limit</button>}
          {canToggle && limit && <button type="button" onClick={onClearLimit} className="rounded-lg px-2 py-1.5 text-slate-500 dark:text-slate-400 hover:bg-slate-100 dark:hover:bg-white/10 hover:text-slate-900 dark:hover:text-slate-100">Clear</button>}
          {canNutrition && <button type="button" onClick={onNutrition} className="rounded-lg px-2 py-1.5 text-emerald-700 dark:text-emerald-300 hover:bg-emerald-50 dark:hover:bg-emerald-500/10">Nutrition</button>}
        </div>
      </footer>
    </article>
  );
}

/** Daypart menu card: hours, days, categories on it, status and actions. */
function DaypartCard({ menu, catById, canManage, onEdit, onDelete }) {
  return (
    <article className={cx('flex flex-col rounded-2xl border border-slate-200 dark:border-white/10 bg-white dark:bg-[#151918] p-4 shadow-sm', !menu.isActive && 'opacity-70')}>
      <div className="flex items-start justify-between gap-2">
        <h3 className="text-[15px] font-semibold text-slate-900 dark:text-slate-100">{menu.name}</h3>
        <span className={cx('rounded-full px-2 py-0.5 text-[10px] font-semibold uppercase tracking-wide', menu.isActive ? 'bg-emerald-600/10 text-emerald-700 dark:text-emerald-300' : 'bg-slate-200 dark:bg-white/10 text-slate-600 dark:text-slate-300')}>{menu.isActive ? 'Active' : 'Off'}</span>
      </div>
      <div className="mt-2 grid gap-1 text-[13px] text-slate-600 dark:text-slate-300">
        <span className="inline-flex items-center gap-1.5"><LuClock className="h-3.5 w-3.5 text-slate-400" aria-hidden />{toHHMM(menu.startMinute)} to {toHHMM(menu.endMinute)}</span>
        <span className="inline-flex items-center gap-1.5"><LuCalendarDays className="h-3.5 w-3.5 text-slate-400" aria-hidden />{describeDays(menu.days)}</span>
      </div>
      <div className="mt-3 flex flex-wrap gap-1">
        {menu.categoryIds.map((id) => catById.get(id)).filter(Boolean).map((c) => (
          <span key={c.id} className="inline-flex items-center gap-1 rounded-md px-1.5 py-0.5 text-[11px] font-medium" style={{ background: tint(c.color, 0.12), color: solid(c.color) }}>
            <span aria-hidden className="h-1.5 w-1.5 rounded-full" style={{ background: solid(c.color) }} />{c.name}
          </span>
        ))}
      </div>
      {canManage && (
        <footer className="mt-3 flex justify-end gap-0.5 border-t border-slate-100 dark:border-white/10 pt-2">
          <button type="button" onClick={onEdit} aria-label={`Edit ${menu.name}`} className="grid h-8 w-8 place-items-center rounded-lg text-slate-500 dark:text-slate-400 hover:bg-slate-100 dark:hover:bg-white/10 hover:text-slate-900 dark:hover:text-slate-100"><LuPencil className="h-4 w-4" aria-hidden /></button>
          <button type="button" onClick={onDelete} aria-label={`Delete ${menu.name}`} className="grid h-8 w-8 place-items-center rounded-lg text-slate-400 hover:bg-red-50 dark:hover:bg-red-500/10 hover:text-red-600 dark:hover:text-red-400"><LuTrash2 className="h-4 w-4" aria-hidden /></button>
        </footer>
      )}
    </article>
  );
}

/**
 * Menu & availability: what can be ordered right now. Sold-out (86) items, limited portions, nutrition and
 * allergens, and daypart menus (which categories are orderable when). Items themselves are added on the Menu page.
 */
export function MenuSetupPage() {
  const { ent, can } = useAuth();
  const [tab, setTab] = useState('items');
  const [modal, setModal] = useState(null);
  const [q, setQ] = useState('');
  const [state, setState] = useState('');
  const menus = useMenus();
  const limits = useLimits();
  const cats = useCategoriesQuery();
  const products = useProductsQuery({ kind: 'MENU_ITEM' });
  const close = () => setModal(null);
  const saveMenu = useMenuMutation((body) => (modal?.menu ? menuApi.updateMenu({ id: modal.menu.id, ...body }) : menuApi.createMenu(body)), { onSuccess: close });
  const deleteMenu = useMenuMutation(menuApi.deleteMenu);
  const setLimit = useMenuMutation(menuApi.setLimit, { onSuccess: close });
  const clearLimit = useMenuMutation(menuApi.clearLimit);
  const set86 = useMenuMutation(menuApi.set86);
  const saveAttrs = useMenuMutation(menuApi.saveAttributes, { onSuccess: close });
  const manage = can('food.menu.manage');
  const canToggle = manage || can('catalog.availability.toggle');

  const limitMap = useMemo(() => new Map((limits.data || []).map((l) => [l.productId, l])), [limits.data]);
  const index = useMemo(() => categoryIndex(cats.data || []), [cats.data]);
  const needle = q.trim().toLowerCase();
  const all = products.data || [];
  const items = all.filter((p) => (!needle || p.name.toLowerCase().includes(needle)) && (!state || stateOf(p, limitMap.get(p.id)) === state));
  const groups = groupByCategory(items, index);
  const outCount = all.filter((p) => !p.isAvailable).length;
  if (menus.isLoading || products.isLoading || cats.isLoading) return <div className="grid h-64 place-items-center"><Spinner /></div>;

  return (
    <div>
      <PageHeader title="Menu & availability" subtitle={`${all.length} items · ${outCount} sold out · ${limitMap.size} limited`}
        actions={tab === 'menus' && manage ? <Button onClick={() => setModal({ kind: 'menu' })}><LuPlus className="h-4 w-4" aria-hidden />New daypart menu</Button> : null} />
      <div className="mb-4 flex items-start gap-2 rounded-xl border border-emerald-600/15 bg-emerald-50/60 dark:bg-emerald-500/10 px-3 py-2 text-[13px] text-emerald-900 dark:text-emerald-300">
        <LuInfo className="mt-0.5 h-4 w-4 shrink-0" aria-hidden />
        <span>This page controls what can be <b>ordered right now</b>: switch items off when they run out, cap portions, and set breakfast or lunch hours. To add items or change prices, use <Link to="/products" className="font-semibold underline">Menu</Link>.</span>
      </div>
      <Tabs value={tab} onChange={setTab} tabs={[{ key: 'items', label: 'Items & availability' }, { key: 'menus', label: 'Daypart menus', badge: menus.data?.length }]} />
      <ErrorText error={menus.error || products.error || deleteMenu.error || clearLimit.error || set86.error} />

      {tab === 'items' && (
        <>
          <div className="mb-4 flex flex-wrap items-center gap-2 rounded-2xl border border-slate-200 dark:border-white/10 bg-white dark:bg-[#151918] p-2.5 shadow-sm">
            <label className="relative min-w-[220px] flex-1">
              <span className="sr-only">Search items</span>
              <LuSearch aria-hidden className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
              <input type="search" value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search items" className="h-10 w-full rounded-xl border border-slate-200 dark:border-white/10 bg-slate-50 dark:bg-white/[0.03] pl-9 pr-3 text-[13px] outline-none focus:border-[var(--brand)] focus:bg-white dark:focus:bg-[#151918] focus:ring-2 focus:ring-[var(--brand)]/20" />
            </label>
            <div className="flex flex-wrap gap-1 rounded-xl bg-slate-100 dark:bg-white/5 p-1">
              {STATES.map(([v, l]) => <button key={l} type="button" aria-pressed={state === v} onClick={() => setState(v)} className={cx('rounded-lg px-3 py-1.5 text-[13px] font-medium', state === v ? 'bg-white dark:bg-[#151918] text-slate-900 dark:text-slate-100 shadow-sm' : 'text-slate-500 dark:text-slate-400 hover:text-slate-800 dark:hover:text-slate-100')}>{l}</button>)}
            </div>
          </div>
          {!groups.length && <div className="rounded-2xl border border-dashed border-slate-300 dark:border-white/15 bg-white dark:bg-[#151918] p-10 text-center text-sm text-slate-500 dark:text-slate-400">{all.length ? 'No items match.' : 'No menu items yet. Add them on the Menu page.'}</div>}
          <div className="grid gap-6">
            {groups.map((g) => (
              <section key={g.id}>
                <div className="mb-2.5 flex items-center gap-3 px-1">
                  <span aria-hidden className="h-6 w-1.5 rounded-full" style={{ background: solid(g.color) }} />
                  <h2 className="text-[15px] font-semibold text-slate-900 dark:text-slate-100">{g.name}</h2>
                  <span className="rounded-full px-2 py-0.5 text-[11px] font-semibold tabular-nums" style={{ background: tint(g.color, 0.14), color: solid(g.color) }}>{g.items.length}</span>
                  <span aria-hidden className="h-px flex-1 bg-slate-200 dark:bg-white/10" />
                </div>
                <div className="grid grid-cols-[repeat(auto-fill,minmax(260px,1fr))] gap-3">
                  {g.items.map((p) => (
                    <AvailabilityCard key={p.id} item={p} color={index.byId.get(p.categoryId)?.color || g.color} currency={ent?.currency} limit={limitMap.get(p.id)}
                      canToggle={canToggle} canNutrition={can('catalog.product.manage')} toggling={set86.isPending && set86.variables?.productId === p.id}
                      onToggle={(v) => set86.mutate({ productId: p.id, isAvailable: v })}
                      onLimit={() => setModal({ kind: 'limit', product: p })} onClearLimit={() => clearLimit.mutate(p.id)}
                      onNutrition={() => setModal({ kind: 'nutrition', product: p })} />
                  ))}
                </div>
              </section>
            ))}
          </div>
        </>
      )}
      {tab === 'menus' && (
        <>
          <p className="mb-3 text-sm text-slate-600 dark:text-slate-300">Categories on a daypart menu can be ordered only while that menu is open (business time zone). Categories that are on no menu are always available.</p>
          {!(menus.data || []).length
            ? <div className="rounded-2xl border border-dashed border-slate-300 dark:border-white/15 bg-white dark:bg-[#151918] p-10 text-center text-sm text-slate-500 dark:text-slate-400">No daypart menus: the whole menu is always available.</div>
            : (
              <div className="grid grid-cols-[repeat(auto-fill,minmax(260px,1fr))] gap-3">
                {menus.data.map((m) => <DaypartCard key={m.id} menu={m} catById={index.byId} canManage={manage} onEdit={() => setModal({ kind: 'menu', menu: m })} onDelete={() => deleteMenu.mutate(m.id)} />)}
              </div>
            )}
        </>
      )}
      {modal?.kind === 'menu' && <MenuFormModal menu={modal.menu} categories={cats.data || []} busy={saveMenu.isPending} error={saveMenu.error} onClose={close} onSave={(b) => saveMenu.mutate(b)} />}
      {modal?.kind === 'limit' && <LimitModal product={modal.product} limit={limitMap.get(modal.product.id)} busy={setLimit.isPending} error={setLimit.error} onClose={close} onSave={(b) => setLimit.mutate({ productId: modal.product.id, ...b })} />}
      {modal?.kind === 'nutrition' && <NutritionModal product={modal.product} busy={saveAttrs.isPending} error={saveAttrs.error} onClose={close} onSave={(attributes) => saveAttrs.mutate({ product: modal.product, attributes })} />}
    </div>
  );
}
