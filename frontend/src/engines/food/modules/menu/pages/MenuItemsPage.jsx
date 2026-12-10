import { useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { LuBookOpen, LuChevronDown, LuPlus } from 'react-icons/lu';
import { useAuth } from '../../../../../shared/auth/AuthContext.jsx';
import { Button, ErrorText, Modal, PageHeader, Spinner } from '../../../../../shared/ui/index.jsx';
import { useCategoriesQuery } from '../../../../../shared/hooks/useProductsQuery.js';
import { solid, tint } from '../../../../../shared/utils/color.js';
import { menuApi } from '../api/menu.api.js';
import { useMenuItems, useMenuMutation, useStationRoutes, useStations } from '../hooks/useMenu.js';
import { EMPTY_FILTERS, categoryIndex, filterItems, foodTypeOf, groupByCategory, kitchenSectionOf } from '../utils/menuItems.js';
import { MenuFilterBar } from '../components/MenuFilterBar.jsx';
import { MenuItemCard } from '../components/MenuItemCard.jsx';
import { MenuItemFormModal } from '../components/MenuItemFormModal.jsx';
import { ExtrasModal } from '../components/ExtrasModal.jsx';
import { SampleDataButton } from '../../../../../core/catalog/components/SampleDataButton.jsx';

const cx = (...c) => c.filter(Boolean).join(' ');

/**
 * Restaurant menu (the "Products" screen of food businesses): every item as a card, grouped by category,
 * with search and filters for category, sub category, kitchen section, veg / non-veg / egg and availability.
 * Items are core catalog products; food type and serve time are kept in product.attributes.
 */
export function MenuItemsPage() {
  const { ent, can } = useAuth();
  const currency = ent?.currency;
  const [filters, setFilters] = useState(EMPTY_FILTERS);
  const [collapsed, setCollapsed] = useState(() => new Set());
  const [modal, setModal] = useState(null);
  const items = useMenuItems();
  const cats = useCategoriesQuery();
  const stations = useStations();
  const routes = useStationRoutes();
  const close = () => setModal(null);
  const save = useMenuMutation((body) => (modal?.item ? menuApi.updateItem({ id: modal.item.id, ...body }) : menuApi.createItem(body)), { onSuccess: close });
  const remove = useMenuMutation(menuApi.deleteItem, { onSuccess: close });
  const toggle = useMenuMutation(menuApi.set86);
  const canManage = can('catalog.product.manage');
  const canToggle = can('food.menu.manage') || can('catalog.availability.toggle');

  const index = useMemo(() => categoryIndex(cats.data || []), [cats.data]);
  const ctx = useMemo(() => {
    const stationsById = new Map((stations.data || []).map((s) => [s.id, s]));
    const routeByCategory = new Map((routes.data || []).map((r) => [r.categoryId, r.stationId]));
    return { cats: index, sectionOf: (p) => kitchenSectionOf(p, { stationsById, routeByCategory, cats: index }) };
  }, [index, stations.data, routes.data]);
  const visible = useMemo(() => filterItems(items.data || [], filters, ctx), [items.data, filters, ctx]);
  const groups = useMemo(() => groupByCategory(visible, index), [visible, index]);
  const subCategories = filters.categoryId ? index.subsOf(filters.categoryId) : index.allSubs;
  const categoryOptions = useMemo(() => index.tops.flatMap((t) => [{ value: t.id, label: t.name }, ...index.subsOf(t.id).map((s) => ({ value: s.id, label: `${t.name} › ${s.name}` }))]), [index]);
  const filtering = Object.entries(filters).some(([k, v]) => v !== EMPTY_FILTERS[k]);
  const unavailable = visible.filter((p) => !p.isAvailable).length;
  const title = ent?.labels?.products || 'Menu';

  if (items.isLoading || cats.isLoading) return <div className="grid h-64 place-items-center"><Spinner /></div>;
  const flip = (id) => setCollapsed((s) => { const n = new Set(s); if (n.has(id)) n.delete(id); else n.add(id); return n; });

  return (
    <div>
      <PageHeader title={title}
        subtitle={`${visible.length} item${visible.length === 1 ? '' : 's'} in ${groups.length} categor${groups.length === 1 ? 'y' : 'ies'}${unavailable ? ` · ${unavailable} unavailable` : ''}`}
        actions={<>
          {can('food.menu.manage') && <Link to="/food/menus" className="inline-flex items-center gap-2 rounded-xl border border-slate-300 dark:border-white/15 bg-white dark:bg-[#151918] px-4 py-2 text-sm font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-white/5"><LuBookOpen className="h-4 w-4" aria-hidden />Daypart menus &amp; limits</Link>}
          {canManage && !!groups.length && !filtering && <SampleDataButton />}
          {canManage && <Button onClick={() => setModal({ kind: 'item' })}><LuPlus className="h-4 w-4" aria-hidden />{filters.kind === 'ingredient' ? 'New ingredient' : 'New item'}</Button>}
        </>} />
      <MenuFilterBar filters={filters} onChange={setFilters} onClear={() => setFilters(EMPTY_FILTERS)} active={filtering}
        categories={index.tops} subCategories={subCategories} stations={stations.data || []} />
      <ErrorText error={items.error || cats.error || toggle.error} />

      {!groups.length && (
        <div className="rounded-2xl border border-dashed border-slate-300 dark:border-white/15 bg-white dark:bg-[#151918] p-10 text-center text-sm text-slate-500 dark:text-slate-400">
          {filtering ? 'No items match these filters.' : 'No menu items yet.'}
          {filtering && <button type="button" className="ml-1 font-medium text-emerald-700 dark:text-emerald-300 hover:underline" onClick={() => setFilters(EMPTY_FILTERS)}>Clear filters</button>}
          {!filtering && <div><SampleDataButton big /></div>}
        </div>
      )}

      <div className="grid gap-6">
        {groups.map((g) => {
          const open = !collapsed.has(g.id);
          const off = g.items.filter((p) => !p.isAvailable).length;
          return (
            <section key={g.id} aria-labelledby={`cat-${g.id}`}>
              <button type="button" onClick={() => flip(g.id)} aria-expanded={open}
                className="group mb-2.5 flex w-full items-center gap-3 rounded-xl px-1 py-1 text-left">
                <span aria-hidden className="h-6 w-1.5 rounded-full" style={{ background: solid(g.color) }} />
                <h2 id={`cat-${g.id}`} className="text-[15px] font-semibold text-slate-900 dark:text-slate-100">{g.name}</h2>
                <span className="rounded-full px-2 py-0.5 text-[11px] font-semibold tabular-nums" style={{ background: tint(g.color, 0.14), color: solid(g.color) }}>{g.items.length}</span>
                {off > 0 && <span className="text-[12px] text-slate-500 dark:text-slate-400">{off} unavailable</span>}
                {g.isActive === false && <span className="rounded-full bg-slate-200 dark:bg-white/10 px-2 py-0.5 text-[10px] font-semibold uppercase text-slate-600 dark:text-slate-300">Category off</span>}
                <span aria-hidden className="ml-1 h-px flex-1 bg-slate-200 dark:bg-white/10" />
                <LuChevronDown aria-hidden className={cx('h-4 w-4 text-slate-400 transition-transform group-hover:text-slate-600 dark:group-hover:text-slate-300', !open && '-rotate-90')} />
              </button>
              {open && (
                <div className="grid grid-cols-[repeat(auto-fill,minmax(290px,1fr))] gap-3">
                  {g.items.map((p) => {
                    const cat = index.byId.get(p.categoryId);
                    return (
                      <MenuItemCard key={p.id} item={p} color={cat?.color || g.color} currency={currency} foodType={foodTypeOf(p)}
                        subCategory={cat && cat.id !== g.id ? cat.name : null} section={ctx.sectionOf(p)} extrasCount={p._count?.modifierGroups}
                        canManage={canManage} canToggle={canToggle} toggling={toggle.isPending && toggle.variables?.productId === p.id}
                        onToggle={(v) => toggle.mutate({ productId: p.id, isAvailable: v })}
                        onExtras={() => setModal({ kind: 'extras', item: p })}
                        onEdit={() => setModal({ kind: 'item', item: p })}
                        onDelete={() => setModal({ kind: 'delete', item: p })} />
                    );
                  })}
                </div>
              )}
            </section>
          );
        })}
      </div>

      {modal?.kind === 'item' && <MenuItemFormModal item={modal.item} foodType={modal.item ? foodTypeOf(modal.item) : ''} kind={filters.kind === 'ingredient' ? 'INGREDIENT' : undefined} categoryOptions={categoryOptions} stations={stations.data || []}
        busy={save.isPending} error={save.error} onClose={close} onSave={(b) => save.mutate(b)} />}
      {modal?.kind === 'extras' && <ExtrasModal item={modal.item} currency={currency} onClose={close} />}
      {modal?.kind === 'delete' && (
        <Modal open title="Delete menu item" onClose={close}
          footer={<><Button variant="secondary" onClick={close}>Cancel</Button><Button variant="danger" loading={remove.isPending} onClick={() => remove.mutate(modal.item.id)}>Delete</Button></>}>
          <p className="text-sm text-slate-600 dark:text-slate-300">Delete <span className="font-semibold text-slate-900 dark:text-slate-100">{modal.item.name}</span>? It leaves the menu and the POS. Past bills and reports keep it.</p>
          <p className="mt-2 text-sm text-slate-500 dark:text-slate-400">To hide it for a while instead, switch it to unavailable or inactive.</p>
          <ErrorText error={remove.error} />
        </Modal>
      )}
    </div>
  );
}
