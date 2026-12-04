import { useMemo, useState } from 'react';
import { LuPlus, LuSearch } from 'react-icons/lu';
import { useAuth } from '../../../shared/auth/AuthContext.jsx';
import { Button, ErrorText, Modal, PageHeader, Spinner } from '../../../shared/ui/index.jsx';
import { catalogApi } from '../api/catalog.api.js';
import { useCatalogMutation, useCategories } from '../hooks/useCatalog.js';
import { CategoryCard } from '../components/CategoryCard.jsx';
import { CategoryFormModal } from '../components/CategoryFormModal.jsx';

const bySort = (a, b) => (a.sortOrder ?? 0) - (b.sortOrder ?? 0) || a.name.localeCompare(b.name);

/** Categories as colour cards: each top-level category with its sub categories, counts and actions. */
export function CategoriesPage() {
  const { can } = useAuth();
  const canManage = can('catalog.category.manage') || can('catalog.product.manage');
  const cats = useCategories();
  const [q, setQ] = useState('');
  const [modal, setModal] = useState(null);
  const [notice, setNotice] = useState(null);
  const close = () => setModal(null);
  const save = useCatalogMutation((body) => (modal?.category ? catalogApi.updateCategory({ id: modal.category.id, ...body }) : catalogApi.createCategory(body)), { onSuccess: close });
  const toggle = useCatalogMutation(catalogApi.updateCategory);
  const remove = useCatalogMutation(catalogApi.removeCategory, {
    onSuccess: (r) => { setNotice(r?.kept ? `${modal?.category?.name} still has items or sub categories, so it was hidden instead of deleted.` : null); close(); },
  });

  const { tops, subsOf } = useMemo(() => {
    const all = cats.data || [];
    const ids = new Set(all.map((c) => c.id));
    const top = all.filter((c) => !c.parentId || !ids.has(c.parentId)).sort(bySort);
    const subs = new Map(top.map((t) => [t.id, all.filter((c) => c.parentId === t.id).sort(bySort)]));
    return { tops: top, subsOf: (id) => subs.get(id) || [] };
  }, [cats.data]);
  const needle = q.trim().toLowerCase();
  const visible = needle ? tops.filter((t) => t.name.toLowerCase().includes(needle) || subsOf(t.id).some((s) => s.name.toLowerCase().includes(needle))) : tops;
  const nextOrder = tops.length ? Math.max(...tops.map((t) => t.sortOrder ?? 0)) + 1 : 0;

  if (cats.isLoading) return <div className="grid h-64 place-items-center"><Spinner /></div>;
  return (
    <div>
      <PageHeader title="Categories" subtitle={`${tops.length} categories · ${(cats.data || []).length - tops.length} sub categories`}
        actions={<>
          <label className="relative">
            <span className="sr-only">Search categories</span>
            <LuSearch aria-hidden className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
            <input type="search" value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search categories" className="h-10 w-56 rounded-xl border border-slate-200 dark:border-white/10 bg-white dark:bg-[#151918] pl-9 pr-3 text-sm outline-none focus:border-[var(--brand)] focus:ring-2 focus:ring-[var(--brand)]/20" />
          </label>
          {canManage && <Button onClick={() => setModal({ kind: 'form' })}><LuPlus className="h-4 w-4" aria-hidden />New category</Button>}
        </>} />
      <ErrorText error={cats.error || toggle.error} />
      {notice && <div role="status" className="mb-3 rounded-xl bg-amber-50 dark:bg-amber-500/10 px-3 py-2 text-sm text-amber-900 dark:text-amber-300">{notice}</div>}
      {!visible.length
        ? <div className="rounded-2xl border border-dashed border-slate-300 dark:border-white/15 bg-white dark:bg-[#151918] p-10 text-center text-sm text-slate-500 dark:text-slate-400">{needle ? 'No categories match.' : 'No categories yet. Add one to group your items.'}</div>
        : (
          <div className="grid grid-cols-[repeat(auto-fill,minmax(270px,1fr))] gap-4">
            {visible.map((c) => (
              <CategoryCard key={c.id} category={c} subs={subsOf(c.id)} canManage={canManage}
                busy={toggle.isPending && toggle.variables?.id === c.id}
                onToggle={(isActive) => toggle.mutate({ id: c.id, isActive })}
                onEdit={() => setModal({ kind: 'form', category: c })}
                onEditSub={(s) => setModal({ kind: 'form', category: s })}
                onAddSub={() => setModal({ kind: 'form', parentId: c.id })}
                onDelete={() => setModal({ kind: 'delete', category: c })} />
            ))}
          </div>
        )}
      {modal?.kind === 'form' && <CategoryFormModal category={modal.category} parentId={modal.parentId} parents={tops} nextOrder={modal.parentId ? subsOf(modal.parentId).length : nextOrder}
        busy={save.isPending} error={save.error} onClose={close} onSave={(b) => save.mutate(b)} />}
      {modal?.kind === 'delete' && (
        <Modal open title="Delete category" onClose={close}
          footer={<><Button variant="secondary" onClick={close}>Cancel</Button><Button variant="danger" loading={remove.isPending} onClick={() => remove.mutate(modal.category.id)}>Delete</Button></>}>
          <p className="text-sm text-slate-600 dark:text-slate-300">Delete <span className="font-semibold text-slate-900 dark:text-slate-100">{modal.category.name}</span>? If it still has items or sub categories it is hidden instead, so past bills and reports stay correct.</p>
          <ErrorText error={remove.error} />
        </Modal>
      )}
    </div>
  );
}
