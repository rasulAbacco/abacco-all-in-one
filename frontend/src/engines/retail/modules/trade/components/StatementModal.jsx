import { useState } from 'react';
import { useAuth } from '../../../../../shared/auth/AuthContext.jsx';
import { Button, ErrorText, Input, Modal, Spinner, Stat, Table } from '../../../../../shared/ui/index.jsx';
import { date, money } from '../../../../../shared/utils/format.js';
import { useStatement } from '../hooks/useTrade.js';
import { printDocument, esc } from '../utils/print.js';
import { StandingBadge } from './StandingBadge.jsx';

const AGE = [['current', 'Not yet due'], ['d30', '1–30 days'], ['d60', '31–60 days'], ['d90', '61–90 days'], ['d90plus', 'Over 90 days']];
const monthStart = () => { const d = new Date(); return new Date(Date.UTC(d.getFullYear(), d.getMonth() - 2, 1)).toISOString().slice(0, 10); };

/** Account statement: bills on account and payments with the running balance, and what is owed by age. Printable. */
export function StatementModal({ account, onClose }) {
  const { ent } = useAuth();
  const [range, setRange] = useState({ from: monthStart(), to: new Date().toISOString().slice(0, 10) });
  const q = useStatement({ customerId: account.customerId, ...range });
  const s = q.data;
  const m = (c) => money(c, ent.currency);
  const print = () => printDocument(`Statement ${account.name}`, `
    <h1>${esc(ent.businessName)}</h1><h2>Statement of account</h2>
    <p><strong>${esc(account.company || account.name)}</strong>${account.taxId ? `<br/>Tax ID ${esc(account.taxId)}` : ''}<br/>${esc(range.from)} to ${esc(range.to)} · Terms ${account.termsDays} days</p>
    <table><thead><tr><th>Date</th><th>Details</th><th class="r">Charges</th><th class="r">Payments</th><th class="r">Balance</th></tr></thead><tbody>
    <tr><td></td><td>Balance brought forward</td><td></td><td></td><td class="r">${m(s.openingBalanceCents)}</td></tr>
    ${s.entries.map((e) => `<tr><td>${esc(date(e.at))}</td><td>${esc(e.invoiceNumber ? `Invoice ${e.invoiceNumber}` : e.note || e.type)}</td><td class="r">${e.chargeCents ? m(e.chargeCents) : ''}</td><td class="r">${e.paymentCents ? m(e.paymentCents) : ''}</td><td class="r">${m(e.balanceCents)}</td></tr>`).join('')}
    </tbody></table>
    <p class="r"><strong>Balance due ${m(s.closingBalanceCents)}</strong></p>
    <table><tr>${AGE.map(([, l]) => `<th class="r">${l}</th>`).join('')}</tr><tr>${AGE.map(([k]) => `<td class="r">${m(s.ageing[k])}</td>`).join('')}</tr></table>`);
  return (
    <Modal open wide title={`Statement: ${account.name}`} onClose={onClose} footer={<><Button variant="secondary" onClick={onClose}>Close</Button><Button disabled={!s} onClick={print}>Print statement</Button></>}>
      <div className="mb-3 flex flex-wrap items-end gap-3">
        <Input label="From" type="date" value={range.from} onChange={(e) => setRange({ ...range, from: e.target.value })} />
        <Input label="To" type="date" value={range.to} onChange={(e) => setRange({ ...range, to: e.target.value })} />
        <StandingBadge account={account} />
      </div>
      {q.isLoading && <Spinner />}
      <ErrorText error={q.error} />
      {s && (
        <>
          <div className="mb-3 grid gap-3 sm:grid-cols-5">{AGE.map(([k, l]) => <Stat key={k} label={l} value={m(s.ageing[k])} />)}</div>
          <Table rows={[{ id: 'open', at: null, note: 'Balance brought forward', chargeCents: 0, paymentCents: 0, balanceCents: s.openingBalanceCents }, ...s.entries]} columns={[
            { key: 'at', label: 'Date', render: (r) => (r.at ? date(r.at) : '') },
            { key: 'note', label: 'Details', render: (r) => (r.invoiceNumber ? `Invoice ${r.invoiceNumber}` : r.note || r.type) },
            { key: 'chargeCents', label: 'Charges', align: 'right', render: (r) => (r.chargeCents ? m(r.chargeCents) : '') },
            { key: 'paymentCents', label: 'Payments', align: 'right', render: (r) => (r.paymentCents ? m(r.paymentCents) : '') },
            { key: 'balanceCents', label: 'Balance', align: 'right', render: (r) => m(r.balanceCents) },
          ]} />
          <p className="mt-3 text-right font-semibold">Balance due {m(s.closingBalanceCents)}</p>
        </>
      )}
    </Modal>
  );
}
