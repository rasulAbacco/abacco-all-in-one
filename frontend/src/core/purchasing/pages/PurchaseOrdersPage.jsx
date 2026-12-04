import { useMemo, useState } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { LuPlus, LuSearch, LuX } from 'react-icons/lu';
import { useAuth } from '../../../shared/auth/AuthContext.jsx';
import { useProductsQuery } from '../../../shared/hooks/useProductsQuery.js';
import { Button, ErrorText, PageHeader, Spinner, Stat } from '../../../shared/ui/index.jsx';
import { money } from '../../../shared/utils/format.js';
import { useSuppliers } from '../../vendors/index.js';
import { purchasingApi } from '../api/purchasing.api.js';
import { usePoMutation, usePoSummary, usePurchaseOrders } from '../hooks/usePurchasing.js';
import { PO_FILTERS } from '../utils/poStatus.js';
import { PurchaseOrderCard } from '../components/PurchaseOrderCard.jsx';
import { PoFormModal } from '../components/PoFormModal.jsx';
import { DeliveryReceiveModal } from '../components/DeliveryReceiveModal.jsx';
import { ReorderModal } from '../components/ReorderModal.jsx';

const sum = (s, keys) => keys.reduce((a, k) => ({ count: a.count + (s?.[k]?.count || 0), totalCents: a.totalCents + (s?.[k]?.totalCents || 0) }), { count: 0, totalCents: 0 });

/** Purchase orders as cards with status filters; new PO opens from here (or from a supplier card). */
export function PurchaseOrdersPage() {
  const { ent, can } = useAuth();
  const nav = useNavigate();
  const [params, setParams] = useSearchParams();
  const [filter, setFilter] = useState('');
  const [q, setQ] = useState('');
  const supplierId = params.get('supplier') || '';
  const creating = params.get('new') === '1';
  const orders = usePurchaseOrders({ status: filter || undefined, supplierId: supplierId || undefined });
  const summary = usePoSummary();
  const suppliers = useSuppliers();
  const products = useProductsQuery();
  const canManage = can('purchasing.po.manage');
  const canReceive = can('purchasing.receipt.create');
  const closeForm = () => { params.delete('new'); setParams(params, { replace: true }); };
  const create = usePoMutation(purchasingApi.create, { onSuccess: (po) => nav(`/purchasing/${po.id}`) });
  const [panel, setPanel] = useState(null); // delivery | reorder
  const [notice, setNotice] = useState(null);
  const delivery = usePoMutation(purchasingApi.receiveDelivery, { stock: true, onSuccess: (r) => { setPanel(null); setNotice(`Delivery ${r.number || ''} received into stock.`); } });
  const reordered = usePoMutation(async (list) => list, { onSuccess: (list) => { setPanel(null); setNotice(`${list.length} draft purchase order${list.length === 1 ? '' : 's'} created: ${list.map((p) => p.number).join(', ')}. Approve and send ${list.length === 1 ? 'it' : 'them'} below.`); } });

  const s = summary.data;
  const drafts = sum(s, ['draft', 'submitted']);
  const toReceive = sum(s, ['approved', 'ordered', 'partial']);
  const supplier = (suppliers.data || []).find((x) => x.id === supplierId);
  const orderables = useMemo(() => (products.data || []).filter((p) => p.kind !== 'SERVICE' && p.isActive !== false).sort((a, b) => a.name.localeCompare(b.name)), [products.data]);
  const needle = q.trim().toLowerCase();
  const rows = (orders.data || []).filter((po) => !needle || [po.number, po.reference, po.supplier?.name].some((v) => v && v.toLowerCase().includes(needle)));

  return (
    <div>
      <PageHeader title="Purchase orders" subtitle="Order stock from suppliers, then receive it into inventory."
        actions={<>
          {canReceive && <Button variant="secondary" onClick={() => setPanel('delivery')}>Receive delivery (no PO)</Button>}
          {canManage && <Button variant="secondary" onClick={() => setPanel('reorder')}>Reorder low stock</Button>}
          {canManage && <Button onClick={() => { params.set('new', '1'); setParams(params); }}><LuPlus className="h-4 w-4" aria-hidden />New purchase order</Button>}
        </>} />
      {notice && <p role="status" className="mb-3 rounded-xl bg-emerald-50 px-3 py-2 text-sm text-emerald-900 dark:bg-emerald-500/10 dark:text-emerald-200">{notice}</p>}
      <ErrorText error={orders.error} />
      <div className="mb-4 grid grid-cols-2 gap-3 lg:grid-cols-4">
        <Stat label="Drafts" value={drafts.count} sub={money(drafts.totalCents, ent?.currency)} />
        <Stat label="To receive" value={toReceive.count} sub={money(toReceive.totalCents, ent?.currency)} />
        <Stat label="Received" value={sum(s, ['received', 'closed']).count} />
        <Stat label="Suppliers" value={(suppliers.data || []).filter((x) => x.isActive).length} />
      </div>
      <div className="mb-3 flex flex-wrap items-center gap-2 rounded-2xl border border-slate-200 dark:border-white/10 bg-white dark:bg-[#151918] p-2.5 shadow-sm">
        <label className="relative min-w-[220px] flex-1">
          <span className="sr-only">Search purchase orders</span>
          <LuSearch aria-hidden className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
          <input type="search" value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search by PO number, reference or supplier" className="h-10 w-full rounded-xl border border-slate-200 dark:border-white/10 bg-slate-50 dark:bg-white/[0.03] pl-9 pr-3 text-[13px] outline-none focus:border-[var(--brand)] focus:bg-white dark:focus:bg-[#151918] focus:ring-2 focus:ring-[var(--brand)]/20" />
        </label>
        {supplier && (
          <span className="inline-flex items-center gap-1 rounded-full bg-emerald-900 px-3 py-1 text-[12px] font-medium text-white">{supplier.name}
            <button type="button" aria-label="Show all suppliers" onClick={() => { params.delete('supplier'); setParams(params); }} className="rounded-full p-0.5 hover:bg-white/20 dark:hover:bg-[#151918]/20"><LuX className="h-3 w-3" /></button>
          </span>
        )}
        <div className="flex flex-wrap gap-1 rounded-xl bg-slate-100 dark:bg-white/5 p-1">
          {PO_FILTERS.map((f) => (
            <button key={f.label} type="button" aria-pressed={filter === f.key} onClick={() => setFilter(f.key)} className={`rounded-lg px-3 py-1.5 text-[13px] font-medium ${filter === f.key ? 'bg-white dark:bg-[#151918] text-slate-900 dark:text-slate-100 shadow-sm' : 'text-slate-500 dark:text-slate-400 hover:text-slate-800 dark:hover:text-slate-100'}`}>{f.label}</button>
          ))}
        </div>
      </div>
      {orders.isLoading ? <div className="grid h-40 place-items-center"><Spinner /></div> : !rows.length ? (
        <div className="rounded-2xl border border-dashed border-slate-300 dark:border-white/15 bg-white dark:bg-[#151918] p-10 text-center text-sm text-slate-500 dark:text-slate-400">
          {(orders.data || []).length ? 'No purchase orders match.' : (suppliers.data || []).length ? 'No purchase orders here yet. Create one with New purchase order.' : 'Add a supplier first (Suppliers in the menu), then create a purchase order.'}
        </div>
      ) : (
        <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
          {rows.map((po) => <PurchaseOrderCard key={po.id} po={po} currency={ent?.currency} canReceive={canReceive} onOpen={() => nav(`/purchasing/${po.id}`)} onReceive={() => nav(`/purchasing/${po.id}?receive=1`)} />)}
        </div>
      )}
      {panel === 'delivery' && <DeliveryReceiveModal suppliers={(suppliers.data || []).filter((x) => x.isActive !== false)} currency={ent?.currency} busy={delivery.isPending} error={delivery.error} onClose={() => setPanel(null)} onSave={(b) => delivery.mutate(b)} />}
      {panel === 'reorder' && <ReorderModal suppliers={(suppliers.data || []).filter((x) => x.isActive !== false)} currency={ent?.currency} onClose={() => setPanel(null)} onDone={(list) => reordered.mutate(list)} />}
      {creating && canManage && (suppliers.isLoading || products.isLoading ? null : (
        <PoFormModal supplierId={supplierId} suppliers={suppliers.data || []} products={orderables} currency={ent?.currency}
          busy={create.isPending} error={create.error} onClose={closeForm} onSave={(b) => create.mutate(b)} />
      ))}
    </div>
  );
}
