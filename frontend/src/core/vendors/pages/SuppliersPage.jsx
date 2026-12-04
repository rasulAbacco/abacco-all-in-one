import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { LuPlus, LuSearch } from 'react-icons/lu';
import { useAuth } from '../../../shared/auth/AuthContext.jsx';
import { Button, ErrorText, PageHeader, Spinner, Stat } from '../../../shared/ui/index.jsx';
import { money } from '../../../shared/utils/format.js';
import { vendorsApi } from '../api/vendors.api.js';
import { useSupplierMutation, useSuppliers } from '../hooks/useVendors.js';
import { SupplierCard } from '../components/SupplierCard.jsx';
import { SupplierFormModal } from '../components/SupplierFormModal.jsx';

/** Suppliers as cards: contact, terms, open purchase orders; add, edit, switch off, delete, start a PO. */
export function SuppliersPage() {
  const { ent, can } = useAuth();
  const nav = useNavigate();
  const [q, setQ] = useState('');
  const [show, setShow] = useState('');
  const [modal, setModal] = useState(null);
  const [actionError, setActionError] = useState(null);
  const list = useSuppliers();
  const save = useSupplierMutation((b) => (modal?.supplier ? vendorsApi.update({ id: modal.supplier.id, ...b }) : vendorsApi.create(b)), { onSuccess: () => setModal(null) });
  const toggle = useSupplierMutation(vendorsApi.update, { onError: setActionError, onSuccess: () => setActionError(null) });
  const remove = useSupplierMutation(vendorsApi.remove, { onError: setActionError, onSuccess: () => setActionError(null) });
  const canManage = can('purchasing.supplier.manage');
  const canOrder = can('purchasing.po.manage');

  const rows = list.data || [];
  const needle = q.trim().toLowerCase();
  const visible = rows.filter((s) => (show === '' || (show === 'active' ? s.isActive : !s.isActive)) && (!needle || [s.name, s.contactName, s.phone, s.email].some((v) => v && v.toLowerCase().includes(needle))));
  const open = rows.reduce((a, s) => ({ n: a.n + s.openOrders, v: a.v + s.openValueCents }), { n: 0, v: 0 });

  if (list.isLoading) return <div className="grid h-64 place-items-center"><Spinner /></div>;
  return (
    <div>
      <PageHeader title="Suppliers" subtitle="The vendors you buy stock from. Start a purchase order from any supplier card."
        actions={canManage && <Button onClick={() => setModal({})}><LuPlus className="h-4 w-4" aria-hidden />New supplier</Button>} />
      <ErrorText error={list.error || actionError} />
      <div className="mb-4 grid grid-cols-2 gap-3 lg:grid-cols-4">
        <Stat label="Suppliers" value={rows.length} />
        <Stat label="Active" value={rows.filter((s) => s.isActive).length} />
        <Stat label="Open orders" value={open.n} />
        <Stat label="Open order value" value={money(open.v, ent?.currency)} />
      </div>
      <div className="mb-3 flex flex-wrap items-center gap-2 rounded-2xl border border-slate-200 dark:border-white/10 bg-white dark:bg-[#151918] p-2.5 shadow-sm">
        <label className="relative min-w-[220px] flex-1">
          <span className="sr-only">Search suppliers</span>
          <LuSearch aria-hidden className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
          <input type="search" value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search by name, contact, phone or email" className="h-10 w-full rounded-xl border border-slate-200 dark:border-white/10 bg-slate-50 dark:bg-white/[0.03] pl-9 pr-3 text-[13px] outline-none focus:border-[var(--brand)] focus:bg-white dark:focus:bg-[#151918] focus:ring-2 focus:ring-[var(--brand)]/20" />
        </label>
        <div className="flex gap-1 rounded-xl bg-slate-100 dark:bg-white/5 p-1">
          {[['', 'All'], ['active', 'Active'], ['off', 'Off']].map(([v, l]) => (
            <button key={l} type="button" aria-pressed={show === v} onClick={() => setShow(v)} className={`rounded-lg px-3 py-1.5 text-[13px] font-medium ${show === v ? 'bg-white dark:bg-[#151918] text-slate-900 dark:text-slate-100 shadow-sm' : 'text-slate-500 dark:text-slate-400 hover:text-slate-800 dark:hover:text-slate-100'}`}>{l}</button>
          ))}
        </div>
      </div>
      {!visible.length ? (
        <div className="rounded-2xl border border-dashed border-slate-300 dark:border-white/15 bg-white dark:bg-[#151918] p-10 text-center text-sm text-slate-500 dark:text-slate-400">
          {rows.length ? 'No suppliers match.' : 'No suppliers yet. Add the vendors you buy from, then raise purchase orders to them.'}
        </div>
      ) : (
        <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
          {visible.map((s) => (
            <SupplierCard key={s.id} supplier={s} currency={ent?.currency} canManage={canManage} canOrder={canOrder} busy={toggle.isPending}
              onEdit={() => setModal({ supplier: s })}
              onToggle={(isActive) => toggle.mutate({ id: s.id, isActive })}
              onDelete={() => { if (window.confirm(`Delete ${s.name}? Past purchase orders are kept.`)) remove.mutate(s.id); }}
              onNewPo={() => nav(`/purchasing?new=1&supplier=${s.id}`)}
              onViewPos={() => nav(`/purchasing?supplier=${s.id}`)} />
          ))}
        </div>
      )}
      {modal && <SupplierFormModal supplier={modal.supplier} busy={save.isPending} error={save.error} onClose={() => setModal(null)} onSave={(b) => save.mutate(b)} />}
    </div>
  );
}
