import { useMemo, useState } from 'react';
import { Link, useParams, useSearchParams } from 'react-router-dom';
import { LuArrowLeft, LuBan, LuCircleCheck, LuDownload, LuLock, LuPackageCheck, LuPencil, LuPrinter, LuSend, LuShieldCheck } from 'react-icons/lu';
import { useAuth } from '../../../shared/auth/AuthContext.jsx';
import { useProductsQuery } from '../../../shared/hooks/useProductsQuery.js';
import { Button, ErrorText, Spinner } from '../../../shared/ui/index.jsx';
import { date, dateTime, money, qty } from '../../../shared/utils/format.js';
import { useSuppliers } from '../../vendors/index.js';
import { purchasingApi } from '../api/purchasing.api.js';
import { usePoMutation, usePurchaseOrder } from '../hooks/usePurchasing.js';
import { downloadCsv, poToCsv, poToHtml, printHtml } from '../utils/poDocument.js';
import { taxByRate } from '../utils/poMath.js';
import { PoStatusBadge } from '../components/PoStatusBadge.jsx';
import { PoFormModal } from '../components/PoFormModal.jsx';
import { ReceiveModal } from '../components/ReceiveModal.jsx';
import { ReasonModal } from '../components/ReasonModal.jsx';
import { taxTerms } from '../../../shared/utils/taxTerms.js';

/** One purchase order: lines with ordered / received / due, totals with tax, actions for its status, receipt history. */
export function PurchaseOrderDetailPage() {
  const { id } = useParams();
  const { ent, can } = useAuth();
  const terms = taxTerms(ent);
  const [params, setParams] = useSearchParams();
  const [modal, setModal] = useState(params.get('receive') === '1' ? 'receive' : null);
  const q = usePurchaseOrder(id);
  const po = q.data;
  const cur = ent?.currency;
  const canManage = can('purchasing.po.manage');
  const canApprove = canManage || can('purchasing.po.approve');
  const canReceive = can('purchasing.receipt.create');
  const suppliers = useSuppliers();
  const products = useProductsQuery();
  const orderables = useMemo(() => (products.data || []).filter((p) => p.kind !== 'SERVICE' && p.isActive !== false).sort((a, b) => a.name.localeCompare(b.name)), [products.data]);
  const close = () => { setModal(null); if (params.get('receive')) { params.delete('receive'); setParams(params, { replace: true }); } };

  const update = usePoMutation(purchasingApi.update, { onSuccess: close });
  const act = usePoMutation(({ fn, arg }) => purchasingApi[fn](arg), { onSuccess: close });
  const receive = usePoMutation(purchasingApi.receive, { stock: true, onSuccess: close });

  if (q.isLoading) return <div className="grid h-64 place-items-center"><Spinner /></div>;
  if (q.error) return <div className="grid gap-3"><BackLink /><ErrorText error={q.error} /></div>;
  const a = po.actions;
  const s = po.supplier;
  const receivedLines = new Map();
  for (const r of po.receipts) for (const l of r.lines) receivedLines.set(l.id, l);
  const moveBy = new Map(po.movements.map((m) => [`${m.refId}:${m.productId}`, m]));

  return (
    <div className="grid gap-4">
      <BackLink />
      <section className="overflow-hidden rounded-2xl border border-emerald-900/15 bg-white dark:bg-[#151918] shadow-sm">
        <header className="flex flex-wrap items-center gap-3 bg-gradient-to-br from-[#0f2a21] via-[#14392c] to-[#1d4d3a] px-5 py-4 text-white">
          <div className="min-w-0 flex-1">
            <div className="flex flex-wrap items-center gap-2"><h1 className="font-mono text-xl font-semibold">{po.number}</h1><PoStatusBadge status={po.status} /></div>
            <p className="mt-0.5 text-[13px] text-emerald-100/80">{s.name}{po.reference ? ` · Ref ${po.reference}` : ''} · created {date(po.createdAt)}{po.expectedAt ? ` · expected ${date(po.expectedAt)}` : ''}</p>
          </div>
          <div className="text-right"><div className="text-[11px] uppercase tracking-wide text-emerald-200/80">Total incl. {terms.tax}</div><div className="text-2xl font-semibold tabular-nums">{money(po.totalCents, cur)}</div></div>
        </header>
        <div className="flex flex-wrap items-center gap-2 border-b border-slate-100 dark:border-white/10 bg-emerald-50/40 dark:bg-emerald-500/10 px-4 py-2.5">
          {canReceive && a.receive && <Button onClick={() => setModal('receive')}><LuPackageCheck className="h-4 w-4" aria-hidden />Receive</Button>}
          {canApprove && a.approve && <Button onClick={() => act.mutate({ fn: 'approve', arg: po.id })} loading={act.isPending && act.variables?.fn === 'approve'}><LuShieldCheck className="h-4 w-4" aria-hidden />Approve</Button>}
          {canApprove && a.send && <Button onClick={() => act.mutate({ fn: 'send', arg: po.id })} loading={act.isPending && act.variables?.fn === 'send'}><LuSend className="h-4 w-4" aria-hidden />Mark as sent</Button>}
          {canManage && a.submit && <Button variant="secondary" onClick={() => act.mutate({ fn: 'submit', arg: po.id })}><LuCircleCheck className="h-4 w-4" aria-hidden />Submit for approval</Button>}
          {canManage && a.edit && <Button variant="secondary" onClick={() => setModal('edit')}><LuPencil className="h-4 w-4" aria-hidden />Edit</Button>}
          {canApprove && a.close && <Button variant="secondary" onClick={() => setModal('close')}><LuLock className="h-4 w-4" aria-hidden />Close order</Button>}
          <span className="flex-1" />
          <Button variant="ghost" onClick={() => printHtml(poToHtml(po, { businessName: ent?.businessName, currency: cur }))}><LuPrinter className="h-4 w-4" aria-hidden />Print / PDF</Button>
          <Button variant="ghost" onClick={() => downloadCsv(`${po.number}.csv`, poToCsv(po, { currency: cur }))}><LuDownload className="h-4 w-4" aria-hidden />Export CSV</Button>
          {canApprove && a.cancel && <Button variant="ghost" className="text-red-600 dark:text-red-400 hover:bg-red-50 dark:hover:bg-red-500/10" onClick={() => setModal('cancel')}><LuBan className="h-4 w-4" aria-hidden />Cancel order</Button>}
        </div>
        {(act.error && !modal) && <div className="px-4 pt-3"><ErrorText error={act.error} /></div>}
        {po.statusNote && <p className="mx-4 mt-3 rounded-xl bg-slate-50 dark:bg-white/[0.03] px-3 py-2 text-[13px] text-slate-600 dark:text-slate-300">{po.status === 'cancelled' ? 'Cancelled' : 'Closed'}: {po.statusNote}</p>}
        <div className="overflow-x-auto p-4">
          <table className="w-full min-w-[640px] text-sm">
            <thead className="border-b text-[11px] uppercase tracking-wide text-slate-500 dark:text-slate-400"><tr>
              <th className="py-2 pr-2 text-left font-medium">Item</th><th className="px-2 py-2 text-right font-medium">Ordered</th><th className="px-2 py-2 text-right font-medium">Received</th>
              <th className="px-2 py-2 text-right font-medium">Due</th><th className="px-2 py-2 text-right font-medium">Unit cost</th><th className="px-2 py-2 text-right font-medium">{terms.tax}</th><th className="py-2 pl-2 text-right font-medium">Amount</th>
            </tr></thead>
            <tbody>
              {po.lines.map((l) => (
                <tr key={l.id} className="border-b border-slate-100 dark:border-white/10 last:border-0">
                  <td className="py-2 pr-2 font-medium text-slate-800 dark:text-slate-100">{l.productName}</td>
                  <td className="px-2 py-2 text-right tabular-nums">{qty(l.quantity)} <span className="text-slate-400">{l.unit}</span></td>
                  <td className="px-2 py-2 text-right tabular-nums text-emerald-700 dark:text-emerald-300">{qty(l.receivedQty)}</td>
                  <td className={`px-2 py-2 text-right font-semibold tabular-nums ${l.remainingQty > 0 && ['ordered', 'partial', 'approved'].includes(po.status) ? 'text-amber-700 dark:text-amber-300' : 'text-slate-400'}`}>{qty(l.remainingQty)}</td>
                  <td className="px-2 py-2 text-right tabular-nums">{money(l.unitCostCents, cur)}</td>
                  <td className="px-2 py-2 text-right tabular-nums text-slate-500 dark:text-slate-400">{l.taxRate ? `${qty(l.taxRate)}% · ${money(l.taxCents, cur)}` : '—'}</td>
                  <td className="py-2 pl-2 text-right tabular-nums">{money(l.totalCents + l.taxCents, cur)}</td>
                </tr>
              ))}
            </tbody>
          </table>
          <dl className="ml-auto mt-3 w-full max-w-xs text-[13px]">
            <div className="flex justify-between"><dt className="text-slate-500 dark:text-slate-400">Subtotal</dt><dd className="tabular-nums">{money(po.subtotalCents, cur)}</dd></div>
            {taxByRate(po.lines).map((t) => <div key={t.rate} className="flex justify-between"><dt className="text-slate-500 dark:text-slate-400">{terms.tax} {qty(t.rate)}%</dt><dd className="tabular-nums">{money(t.cents, cur)}</dd></div>)}
            <div className="mt-1 flex justify-between border-t border-emerald-900/20 pt-1 text-[15px] font-semibold"><dt>Total</dt><dd className="tabular-nums">{money(po.totalCents, cur)}</dd></div>
          </dl>
          {po.notes && <p className="mt-3 text-[13px] text-slate-600 dark:text-slate-300"><span className="font-medium text-slate-800 dark:text-slate-100">Notes:</span> {po.notes}</p>}
        </div>
      </section>

      <div className="grid gap-4 lg:grid-cols-3">
        <section className="rounded-2xl border border-slate-200 dark:border-white/10 bg-white dark:bg-[#151918] p-4 shadow-sm lg:col-span-2">
          <h2 className="mb-2 font-semibold text-slate-900 dark:text-slate-100">Goods received</h2>
          {!po.receipts.length ? <p className="text-sm text-slate-500 dark:text-slate-400">Nothing received yet.</p> : (
            <ol className="grid gap-3">
              {po.receipts.map((r) => (
                <li key={r.id} className="rounded-xl border border-emerald-900/10 bg-emerald-50/40 dark:bg-emerald-500/10 p-3">
                  <div className="flex flex-wrap items-baseline justify-between gap-2"><span className="font-mono text-[13px] font-semibold text-emerald-900 dark:text-emerald-300">{r.number}</span><span className="text-[12px] text-slate-500 dark:text-slate-400">{dateTime(r.createdAt)}{r.supplierInvoiceNo ? ` · Invoice ${r.supplierInvoiceNo}` : ''}</span></div>
                  <ul className="mt-1.5 grid gap-0.5 text-[13px]">
                    {r.lines.map((l) => {
                      const pl = po.lines.find((x) => x.id === l.poLineId);
                      const m = moveBy.get(`${r.id}:${l.productId}`);
                      return <li key={l.id} className="flex flex-wrap justify-between gap-2"><span>+{qty(l.quantity)} {pl?.unit} {pl?.productName}{l.lotNumber ? ` · lot ${l.lotNumber}` : ''}{l.expiresAt ? ` · exp ${date(l.expiresAt)}` : ''}</span><span className="tabular-nums text-slate-500 dark:text-slate-400">@ {money(l.unitCostCents, cur)}{m ? ` · stock now ${qty(m.balanceAfter)}` : ''}</span></li>;
                    })}
                  </ul>
                  {r.note && <p className="mt-1 text-[12px] text-slate-500 dark:text-slate-400">{r.note}</p>}
                </li>
              ))}
            </ol>
          )}
        </section>
        <section className="rounded-2xl border border-slate-200 dark:border-white/10 bg-white dark:bg-[#151918] p-4 text-[13px] shadow-sm">
          <h2 className="mb-2 font-semibold text-slate-900 dark:text-slate-100">Supplier</h2>
          <p className="font-medium text-slate-800 dark:text-slate-100">{s.name}</p>
          {[s.contactName, s.phone, s.email, s.address, s.taxId && `${terms.taxId} ${s.taxId}`, s.paymentTerms && `Terms: ${s.paymentTerms}`].filter(Boolean).map((t) => <p key={t} className="text-slate-600 dark:text-slate-300">{t}</p>)}
          <h2 className="mb-1 mt-4 font-semibold text-slate-900 dark:text-slate-100">Timeline</h2>
          <ul className="grid gap-0.5 text-slate-600 dark:text-slate-300">
            <li>Created {dateTime(po.createdAt)}</li>
            {po.approvedById && <li>Approved</li>}
            {po.sentAt && <li>Sent {dateTime(po.sentAt)}</li>}
            {po.receipts.map((r) => <li key={r.id}>Received {r.number} · {dateTime(r.createdAt)}</li>)}
            {po.closedAt && <li>Closed {dateTime(po.closedAt)}</li>}
            {po.cancelledAt && <li>Cancelled {dateTime(po.cancelledAt)}</li>}
          </ul>
        </section>
      </div>

      {modal === 'receive' && a.receive && <ReceiveModal po={po} busy={receive.isPending} error={receive.error} onClose={close} onSave={(b) => receive.mutate({ id: po.id, ...b })} />}
      {modal === 'edit' && (suppliers.isLoading || products.isLoading ? null : (
        <PoFormModal po={po} suppliers={suppliers.data || []} products={orderables} currency={cur} busy={update.isPending} error={update.error} onClose={close} onSave={(b) => update.mutate({ id: po.id, version: po.version, ...b })} />
      ))}
      {modal === 'cancel' && <ReasonModal title={`Cancel ${po.number}?`} label="Reason" required danger confirmLabel="Cancel order" hint="The order is kept for your records but can't be received any more." busy={act.isPending} error={act.error} onClose={close} onConfirm={(reason) => act.mutate({ fn: 'cancel', arg: { id: po.id, reason } })} />}
      {modal === 'close' && <ReasonModal title={`Close ${po.number}?`} label="Note (optional)" confirmLabel="Close order" hint={po.lines.some((l) => l.remainingQty > 0) ? 'Anything still due will no longer be expected from the supplier.' : 'Everything has arrived. Closing marks the order as finished.'} busy={act.isPending} error={act.error} onClose={close} onConfirm={(note) => act.mutate({ fn: 'close', arg: { id: po.id, note: note || undefined } })} />}
    </div>
  );
}

const BackLink = () => <Link to="/purchasing" className="inline-flex w-fit items-center gap-1 text-[13px] font-medium text-emerald-800 dark:text-emerald-300 hover:underline"><LuArrowLeft className="h-4 w-4" aria-hidden />All purchase orders</Link>;
