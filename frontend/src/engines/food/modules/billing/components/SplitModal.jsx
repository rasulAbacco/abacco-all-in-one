import { useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { Button, ErrorText, Modal } from '../../../../../shared/ui/index.jsx';
import { Tabs } from '../../../../../shared/components/Tabs.jsx';
import { money } from '../../../../../shared/utils/format.js';
import { billingApi } from '../api/billing.api.js';

/**
 * Split the bill three ways: move chosen items to a new bill, one bill per seat, or equal shares (each share is
 * then paid on its own from the tender screen; the bill stays one order).
 */
export function SplitModal({ order, lines, currency, busy, error, onClose, onItems, onSeats, onShare }) {
  const seats = new Set(lines.map((l) => l.seat || 0));
  const [tab, setTab] = useState(order.paidCents > 0 ? 'equal' : 'items');
  const [ids, setIds] = useState([]);
  const [ways, setWays] = useState(2);
  const due = order.totalCents - order.paidCents;
  const shares = useQuery({ queryKey: ['orders', order.id, 'split-equal', ways, due], queryFn: () => billingApi.splitEqual({ id: order.id, ways }), enabled: tab === 'equal' && ways >= 2 });
  const footer = tab === 'items'
    ? <Button disabled={!ids.length || ids.length === lines.length} loading={busy} onClick={() => onItems(ids)}>Split {ids.length || ''} items</Button>
    : tab === 'seat' ? <Button disabled={seats.size < 2} loading={busy} onClick={onSeats}>One bill per seat</Button> : null;
  return (
    <Modal open wide title="Split bill" onClose={onClose} footer={footer}>
      <Tabs value={tab} onChange={setTab} tabs={[{ key: 'items', label: 'By items', disabled: order.paidCents > 0 }, { key: 'seat', label: 'By seat', disabled: order.paidCents > 0 }, { key: 'equal', label: 'Equal shares' }]} />
      <div className="mt-3">
        {tab === 'items' && <div className="grid gap-1">{lines.map((l) => <label key={l.id} className="flex items-center gap-2 text-sm"><input type="checkbox" checked={ids.includes(l.id)} onChange={(e) => setIds(e.target.checked ? [...ids, l.id] : ids.filter((x) => x !== l.id))} />{Number(l.quantity)} × {l.name}{l.seat ? <span className="text-xs text-slate-500 dark:text-slate-400">seat {l.seat}</span> : null}<span className="ml-auto tabular-nums">{money(l.totalCents, currency)}</span></label>)}</div>}
        {tab === 'seat' && <p className="text-sm text-slate-600 dark:text-slate-300">{seats.size < 2 ? 'Items need at least two different seats. Set seats on the POS when ordering.' : `Creates one bill per seat (${[...seats].map((s) => (s ? `seat ${s}` : 'shared')).join(', ')}). Shared items stay on this bill.`}</p>}
        {tab === 'equal' && (
          <div>
            <label className="text-sm">Split {money(due, currency)} into <input type="number" min="2" max="50" className="w-16 rounded border px-2 py-1" value={ways} onChange={(e) => setWays(Math.max(2, Math.min(50, Number(e.target.value) || 2)))} /> shares</label>
            <ul className="mt-3 grid gap-2 sm:grid-cols-2">{(shares.data?.shares || []).map((s) => <li key={s.label} className="flex items-center justify-between rounded-xl border px-3 py-2 text-sm"><span>Share {s.label}</span><Button size="sm" onClick={() => onShare(s.amountCents)}>Pay {money(s.amountCents, currency)}</Button></li>)}</ul>
            <ErrorText error={shares.error} />
          </div>
        )}
        <ErrorText error={error} />
      </div>
    </Modal>
  );
}
