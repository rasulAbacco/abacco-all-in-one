import { useState } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { newKey } from '../../../../../shared/api/client.js';
import { useAuth } from '../../../../../shared/auth/AuthContext.jsx';
import { money } from '../../../../../shared/utils/format.js';
import { Badge, Button, Card, ErrorText, PageHeader, Spinner, Table } from '../../../../../shared/ui/index.jsx';
import { Tabs } from '../../../../../shared/components/Tabs.jsx';
import { PaymentModal } from '../../../../../shared/pos/PaymentModal.jsx';
import { ReceiptModal } from '../../../../../shared/pos/Receipt.jsx';
import { useManagerOverride } from '../../../../../shared/pos/ManagerOverride.jsx';
import { useOrder } from '../../ordering/hooks/useRestaurantOrder.js';
import { usePrebill } from '../../ordering/hooks/usePrebill.js';
import { orderingApi } from '../../ordering/api/ordering.api.js';
import { flattenTables, useFloor } from '../../tables/hooks/useFloor.js';
import { ReasonModal } from '../../ordering/components/ReasonModal.jsx';
import { billingApi } from '../api/billing.api.js';
import { useOpenBills, usePaidToday, usePaymentMethods } from '../hooks/useBilling.js';
import { allocateTip, TIP_ADJUSTABLE } from '../utils/tips.js';
import { TipPicker } from '../components/TipPicker.jsx';
import { DiscountModal } from '../components/DiscountModal.jsx';
import { SplitModal } from '../components/SplitModal.jsx';
import { TipAdjustModal } from '../components/TipAdjustModal.jsx';
import { EmailReceipt } from '../components/EmailReceipt.jsx';
import { taxRowLabel } from '../../../../../shared/utils/taxTerms.js';

const kind = (t) => t.replace('_', ' ').toLowerCase();

/** Table names by id. Orders are core records and only carry tableId; the floor (food engine) has the names. */
function useTableNames() {
  const { hasModule } = useAuth();
  const floor = useFloor({ live: false, enabled: hasModule('tables') });
  return Object.fromEntries(flattenTables(floor.data || []).map((t) => [t.id, t.name]));
}

/** Billing: open bills (live) and today's paid bills → one bill. */
export function BillingPage() {
  const { ent } = useAuth();
  const tableNames = useTableNames();
  const [params, setParams] = useSearchParams();
  const [tab, setTab] = useState('open');
  const id = params.get('order');
  const open = useOpenBills();
  const paid = usePaidToday(tab === 'paid' && !id);
  if (id) return <Bill key={id} id={id} onDone={() => setParams({})} />;
  const cols = [
    { key: 'number', label: 'Bill' }, { key: 'orderType', label: 'Type', render: (o) => kind(o.orderType) },
    { key: 'table', label: 'Table / tab', render: (o) => (o.tableId && tableNames[o.tableId] ? `Table ${tableNames[o.tableId]}` : o.holdLabel || '—') }, { key: 'status', label: 'Status', render: (o) => <Badge>{o.status.toLowerCase().replace('_', ' ')}</Badge> },
    { key: 'totalCents', label: 'Total', align: 'right', render: (o) => money(o.totalCents, ent.currency) },
    tab === 'open' ? { key: 'due', label: 'Due', align: 'right', render: (o) => money(o.totalCents - o.paidCents, ent.currency) } : { key: 'tip', label: 'Tip', align: 'right', render: (o) => money(o.tipCents || 0, ent.currency) },
  ];
  const q = tab === 'open' ? open : paid;
  return (
    <div>
      <PageHeader title="Billing" subtitle="Open bills waiting for payment, and today's paid bills for tips and receipts." />
      <Tabs value={tab} onChange={setTab} tabs={[{ key: 'open', label: 'Open bills', badge: open.data?.length }, { key: 'paid', label: 'Paid today' }]} />
      {q.isLoading ? <Spinner /> : <Table rows={q.data || []} onRowClick={(o) => setParams({ order: o.id })} columns={cols} empty={tab === 'open' ? 'No open bills.' : 'No paid bills today.'} />}
      <ErrorText error={q.error} />
    </div>
  );
}

function Bill({ id, onDone }) {
  const { ent, can } = useAuth();
  const nav = useNavigate();
  const qc = useQueryClient();
  const cur = ent.currency;
  const order = useOrder(id);
  const methods = usePaymentMethods();
  const override = useManagerOverride();
  const prebill = usePrebill();
  const tableNames = useTableNames();
  const [modal, setModal] = useState(null); // pay | receipt | discount | split | void | {line,kind} | {payment}
  const [error, setError] = useState(null);
  const [receipt, setReceipt] = useState(null);
  const [tipCents, setTipCents] = useState(0);
  const [share, setShare] = useState(null);
  const [payKey, setPayKey] = useState(newKey);
  const o = order.data;
  const refresh = () => { qc.invalidateQueries({ queryKey: ['orders'] }); qc.invalidateQueries({ queryKey: ['food', 'floor'] }); };
  const act = useMutation({
    mutationFn: (fn) => override.run(fn),
    onMutate: () => setError(null),
    onSuccess: () => { setModal(null); refresh(); },
    onError: setError,
  });
  const pay = useMutation({
    mutationFn: (tenders) => override.run((headers) => billingApi.pay({
      id: o.id, headers, key: `pay-${o.id}-${payKey}-${o.paidCents}`,
      payments: allocateTip(tenders.map((t) => ({ method: t.method, amountCents: t.amountCents, reference: t.reference })), tipCents),
    })),
    onMutate: () => setError(null),
    onSuccess: (r) => {
      setPayKey(newKey()); setTipCents(0); setShare(null); refresh();
      if (r.order.status === 'PAID') { setReceipt({ ...r.order, changeCents: r.changeCents }); setModal('receipt'); } else setModal(null);
    },
    onError: setError,
  });

  if (order.isLoading) return <Spinner />;
  if (!o) return <ErrorText error={order.error} />;
  const lines = o.lines.filter((l) => l.status === 'ACTIVE');
  const due = o.totalCents - o.paidCents;
  const isPaid = o.status === 'PAID';
  const unpaid = o.paidCents === 0 && !isPaid;
  const payable = share ? Math.min(share, due) : due;
  const methodList = (methods.data?.length ? methods.data : ['CASH', 'CARD']).filter((m) => !['EXCHANGE', 'LOYALTY', 'STORE_CREDIT'].includes(m));
  const lineAct = (line, k, reason) => act.mutate((headers) => (k === 'comp' ? orderingApi.compLine({ id: o.id, lineId: line.id, reason, headers })
    : k === 'uncomp' ? orderingApi.uncompLine({ id: o.id, lineId: line.id, headers }) : orderingApi.voidLine({ id: o.id, lineId: line.id, reason, headers })));

  return (
    <div>
      <PageHeader title={`Bill ${o.number}`} subtitle={`${kind(o.orderType)}${o.tableId && tableNames[o.tableId] ? ` · Table ${tableNames[o.tableId]}` : ''}${o.holdLabel ? ` · ${o.holdLabel}` : ''}${o.guests ? ` · ${o.guests} guests` : ''} · ${o.status.toLowerCase().replace('_', ' ')}`}
        actions={<><Button variant="secondary" onClick={onDone}>All bills</Button>{!isPaid && <Button variant="secondary" onClick={() => nav(o.tableId ? `/pos?table=${o.tableId}` : `/pos?order=${o.id}`)}>Add items</Button>}</>} />
      <div className="grid gap-4 lg:grid-cols-[1fr_360px]">
        <Card title="Items">
          <Table rows={lines} columns={[
            { key: 'name', label: 'Item', render: (l) => <>{l.name}{l.seat ? <span className="ml-1 text-xs text-slate-500 dark:text-slate-400">seat {l.seat}</span> : null}{l.modifiers?.length ? <div className="text-xs text-slate-500 dark:text-slate-400">+ {l.modifiers.map((m) => m.name).join(', ')}</div> : null}{l.compReason ? <div className="text-xs text-emerald-700 dark:text-emerald-300">Comped: {l.compReason}</div> : null}</> },
            { key: 'quantity', label: 'Qty', align: 'right', render: (l) => Number(l.quantity) },
            { key: 'totalCents', label: 'Amount', align: 'right', render: (l) => money(l.totalCents, cur) },
            { key: 'x', label: '', render: (l) => unpaid ? <span className="flex gap-2 text-xs">
              {l.compReason ? <button type="button" className="underline" onClick={() => lineAct(l, 'uncomp')}>Uncomp</button> : <button type="button" className="text-emerald-700 dark:text-emerald-300 underline" onClick={() => setModal({ line: l, kind: 'comp' })}>Comp</button>}
              <button type="button" className="text-red-600 dark:text-red-400 underline" onClick={() => setModal({ line: l, kind: 'void' })}>Void</button></span> : null },
          ]} />
          {o.payments?.length > 0 && (
            <div className="mt-4">
              <h3 className="mb-2 text-sm font-semibold">Payments</h3>
              <ul className="divide-y text-sm">{o.payments.filter((p) => p.status !== 'voided').map((p) => (
                <li key={p.id} className="flex items-center justify-between py-1.5">
                  <span>{p.method.toLowerCase().replace('_', ' ')}{p.splitLabel ? ` · ${p.splitLabel}` : ''}{p.reference ? ` · ${p.reference}` : ''}</span>
                  <span className="flex items-center gap-3 tabular-nums">{money(p.amountCents, cur)}{Number(p.tipCents) > 0 && <span className="text-xs text-slate-500 dark:text-slate-400">tip {money(p.tipCents, cur)}</span>}
                    {TIP_ADJUSTABLE.includes(p.method) && (can('payments.tip.adjust') || can('payments.payment.take')) && <button type="button" className="text-xs underline" onClick={() => setModal({ payment: p })}>Adjust tip</button>}</span>
                </li>))}</ul>
            </div>
          )}
        </Card>
        <Card title={isPaid ? 'Paid' : 'Total'}>
          <dl className="space-y-1 text-sm">
            <Row k="Subtotal" v={money(o.subtotalCents, cur)} />
            {(o.lineDiscountCents + o.billDiscountCents) > 0 && <Row k="Discounts & comps" v={`− ${money(o.lineDiscountCents + o.billDiscountCents, cur)}`} />}
            {o.serviceChargeCents > 0 && <Row k="Service charge" v={money(o.serviceChargeCents, cur)} />}
            <Row k={taxRowLabel(cur, o.pricesIncludeTax)} v={money(o.taxCents, cur)} />
            {o.roundingCents ? <Row k="Rounding" v={money(o.roundingCents, cur)} /> : null}
            <Row k="Total" v={money(o.totalCents, cur)} strong />
            {o.paidCents > 0 && <Row k="Paid" v={money(o.paidCents, cur)} />}
            {Number(o.tipCents) > 0 && <Row k="Tips" v={money(o.tipCents, cur)} />}
            {!isPaid && o.paidCents > 0 && <Row k="Due" v={money(due, cur)} strong />}
          </dl>
          <ErrorText error={error} />
          {isPaid ? (
            <div className="mt-3 grid gap-3">
              <Button variant="secondary" onClick={() => { setReceipt({ ...o }); setModal('receipt'); }}>Reprint receipt</Button>
              <EmailReceipt invoiceId={o.invoice?.id} defaultEmail={o.customer?.email || ''} />
            </div>
          ) : (
            <div className="mt-3 grid gap-2">
              <TipPicker baseCents={payable} currency={cur} value={tipCents} onChange={setTipCents} serviceChargeCents={o.serviceChargeCents} />
              {share && <p className="text-xs text-slate-600 dark:text-slate-300">Paying one share of {money(share, cur)}. <button type="button" className="underline" onClick={() => setShare(null)}>Back to the full amount</button></p>}
              <Button size="lg" disabled={due <= 0 || !can('payments.payment.take')} onClick={() => setModal('pay')}>Pay {money(payable + tipCents, cur)}</Button>
              <div className="grid grid-cols-2 gap-2">
                {can('orders.discount.apply') && <Button variant="secondary" disabled={!unpaid} onClick={() => setModal('discount')}>Discount</Button>}
                <Button variant="secondary" disabled={lines.length < 1} onClick={() => setModal('split')}>Split bill</Button>
                <Button variant="secondary" loading={prebill.isPending} onClick={() => prebill.mutate(o.id, { onError: setError })}>Print check</Button>
                {can('orders.order.void') && <Button variant="danger" disabled={!unpaid} onClick={() => setModal('void')}>Void bill</Button>}
              </div>
            </div>
          )}
        </Card>
      </div>
      <PaymentModal key={payKey} open={modal === 'pay'} dueCents={payable + tipCents} currency={cur} methods={methodList} busy={pay.isPending} error={error} onClose={() => setModal(null)} onPay={(t) => pay.mutate(t)} />
      <ReceiptModal open={modal === 'receipt'} order={receipt} business={ent} onClose={() => setModal(null)} />
      {modal === 'discount' && <DiscountModal order={o} busy={act.isPending} error={error} onClose={() => setModal(null)} onApply={(discount) => act.mutate((headers) => billingApi.discount({ id: o.id, discount, headers }))} />}
      {modal === 'split' && <SplitModal order={o} lines={lines} currency={cur} busy={act.isPending} error={error} onClose={() => setModal(null)}
        onItems={(lineIds) => act.mutate(() => billingApi.splitItems({ id: o.id, lineIds }))}
        onSeats={() => act.mutate(() => billingApi.splitBySeat(o.id))}
        onShare={(cents) => { setShare(cents); setTipCents(0); setModal(null); }} />}
      {modal === 'void' && <ReasonModal title="Void this bill?" intro="The bill is kept for audit and marked void. Kitchen tickets are cancelled." action="Void bill" danger busy={act.isPending} error={error} onClose={() => setModal(null)} onSubmit={(reason) => act.mutate((headers) => billingApi.voidBill({ id: o.id, reason, headers }).then(onDone))} />}
      {modal?.line && <ReasonModal title={`${modal.kind === 'comp' ? 'Comp' : 'Void'} ${modal.line.name}`} action={modal.kind === 'comp' ? 'Comp item' : 'Void item'} danger={modal.kind === 'void'} busy={act.isPending} error={error} onClose={() => setModal(null)} onSubmit={(reason) => lineAct(modal.line, modal.kind, reason)} />}
      {modal?.payment && <TipAdjustModal payment={modal.payment} currency={cur} busy={act.isPending} error={error} onClose={() => setModal(null)} onSave={(body) => act.mutate((headers) => billingApi.adjustTip({ paymentId: modal.payment.id, headers, ...body }))} />}
      {override.modal}
    </div>
  );
}

const Row = ({ k, v, strong }) => <div className={`flex justify-between ${strong ? 'text-base font-semibold' : ''}`}><dt>{k}</dt><dd className="tabular-nums">{v}</dd></div>;
