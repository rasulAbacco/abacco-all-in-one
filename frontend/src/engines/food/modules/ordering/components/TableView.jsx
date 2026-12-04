import { useState } from 'react';
import { money } from '../../../../../shared/utils/format.js';
import { Icon } from '../../../../../shared/ui/icons.jsx';
import { POS_TABLE_STATES, elapsedLabel, posTableState } from '../../tables/components/tableStatus.js';
import { tableShape } from '../../tables/components/tableShape.js';

const LEGEND = ['blank', 'running', 'kot', 'printed', 'paid'];
const TYPE_LABEL = { TAKEAWAY: 'Takeaway', DELIVERY: 'Delivery', TAB: 'Tabs', PICKUP: 'Pickup', COUNTER: 'Counter' };
const TYPE_ICON = { TAKEAWAY: 'bag', DELIVERY: 'bike', PICKUP: 'bag', TAB: 'user', COUNTER: 'bag' };
const minutesSince = (d) => (d ? (Date.now() - new Date(d).getTime()) / 60000 : null);

export const toolBtn = 'inline-flex h-9 items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 text-sm font-medium text-slate-700 hover:bg-slate-50 dark:border-white/10 dark:bg-white/5 dark:text-slate-200 dark:hover:bg-white/10';
export const primaryBtn = 'inline-flex h-9 items-center gap-1.5 rounded-lg bg-[var(--brand)] px-3 text-sm font-semibold text-white shadow-sm hover:brightness-110 disabled:opacity-50';
const TILE = 'relative flex h-[88px] flex-col items-center border px-1.5 pt-1.5 text-center transition hover:shadow-md focus-visible:outline-2';
// Same shapes as the Tables board and floor plan, kept small: long tables (rectangle, booth, bar) get a wider tile.
const TILE_WIDTH = { rect: 'w-[140px]', booth: 'w-[140px]', bar: 'w-[160px]' };

/** One small table tile: seated time, table name, running amount; print / view buttons when a bill is open. */
function TableTile({ table, currency, onOpen, onPrint, onView, printing }) {
  const state = posTableState(table);
  const st = POS_TABLE_STATES[state];
  const o = table.order;
  return (
    <div className={`${TILE} ${TILE_WIDTH[table.shape] || 'w-[92px]'} ${tableShape(table.shape).outline} ${st.tile}`} data-state={state} data-shape={table.shape || 'square'}>
      <button type="button" data-table={table.name} onClick={() => onOpen(table)} className={`absolute inset-0 ${tableShape(table.shape).outline.split(' ')[0]}`} aria-label={`Table ${table.name}, ${st.label}${o ? `, ${money(o.totalCents, currency)}` : ''}`} />
      {o ? (
        <>
          <span className="text-[10px] font-medium tabular-nums opacity-80">{elapsedLabel(table.seatedMinutes)}</span>
          <span className="text-[13px] font-bold leading-tight">{table.name}</span>
          <span className="text-[11px] font-semibold tabular-nums">{money(o.totalCents, currency)}</span>
          <span className="relative mt-auto mb-1.5 flex gap-1">
            <button type="button" title="Print guest check" aria-label={`Print check for table ${table.name}`} disabled={printing} onClick={() => onPrint(o.id)} className="grid h-6 w-6 place-items-center rounded-md border border-current/30 bg-white/70 hover:bg-white disabled:opacity-40 dark:bg-black/20 dark:hover:bg-black/40"><Icon name="print" className="h-3.5 w-3.5" /></button>
            <button type="button" title="Table actions (move, merge, bill)" aria-label={`Actions for table ${table.name}`} onClick={() => onView(table)} className="grid h-6 w-6 place-items-center rounded-md border border-current/30 bg-white/70 hover:bg-white dark:bg-black/20 dark:hover:bg-black/40"><Icon name="eye" className="h-3.5 w-3.5" /></button>
          </span>
        </>
      ) : (
        <>
          <span className="mt-1 text-[13px] font-bold">{table.name}</span>
          <span className="text-[10px] opacity-70">{table.capacity} seats</span>
          {state === 'reserved' && <span className="mt-auto mb-1.5 text-[10px] font-semibold uppercase tracking-wide">Reserved</span>}
          {state === 'paid' && <span className="mt-auto mb-1.5 text-[10px] font-semibold uppercase tracking-wide">To clear</span>}
        </>
      )}
    </div>
  );
}

/** A running takeaway / delivery / tab bill. */
function OrderTile({ order, currency, onOpen }) {
  const sent = order.status !== 'HELD';
  const st = POS_TABLE_STATES[sent ? 'kot' : 'running'];
  return (
    <button type="button" onClick={() => onOpen(order)} className={`${TILE} ${st.tile}`} data-order={order.number}>
      <span className="text-[10px] font-medium tabular-nums opacity-80">{elapsedLabel(minutesSince(order.createdAt))}</span>
      <span className="w-full truncate text-[12px] font-bold leading-tight">{order.holdLabel || order.customerName || order.number}</span>
      <span className="text-[11px] font-semibold tabular-nums">{money(order.totalCents, currency)}</span>
      <span className="mt-auto mb-1.5 font-mono text-[9px] opacity-70">{order.number}</span>
    </button>
  );
}

function NewTile({ type, onNew }) {
  return (
    <button type="button" onClick={() => onNew(type)} className={`${TILE} justify-center border-dashed border-slate-300 bg-white text-slate-500 hover:border-[var(--brand)] hover:text-[var(--brand)] dark:border-white/15 dark:bg-white/[0.02] dark:text-slate-400`}>
      <Icon name="plus" className="h-4 w-4" />
      <span className="mt-1 text-[11px] leading-tight">New {TYPE_LABEL[type]?.toLowerCase() || type.toLowerCase()}</span>
    </button>
  );
}

function Section({ title, count, children }) {
  return (
    <section className="mb-5">
      <h2 className="mb-2 flex items-baseline gap-2 text-[13px] font-semibold text-slate-800 dark:text-slate-200">{title}{count !== undefined && <span className="text-xs font-medium text-slate-400">{count}</span>}</h2>
      <div className="flex flex-wrap gap-2">{children}</div>
    </section>
  );
}

/**
 * POS entry screen for restaurants: every table grouped by floor area, colour-coded by state, with the running
 * takeaway / delivery / tab bills below. Tap a table to take its order.
 */
export function TableView({ areas, tables, openOrders = [], orderTypes, currency, canManageFloor, canMove, hasReservations, onOpenTable, onOpenOrder, onNew, onPrint, printingId, onView, onMove, onRefresh, refreshing, onAddTable, onReservations }) {
  const [moving, setMoving] = useState(false);
  const counts = Object.fromEntries(LEGEND.map((k) => [k, 0]));
  for (const t of tables) { const k = posTableState(t); if (k in counts) counts[k] += 1; }
  const otherTypes = orderTypes.filter((t) => t !== 'DINE_IN');
  const open = (t) => {
    if (moving) { if (t.order) { setMoving(false); onMove(t); } return; }
    if (!t.order && ['RESERVED', 'CLEANING'].includes(t.status)) onView(t); else onOpenTable(t);
  };
  return (
    <div className="min-h-0 flex-1 overflow-y-auto px-5 py-4">
      <div className="mb-3 flex flex-wrap items-center gap-2">
        <h1 className="mr-auto text-lg font-bold tracking-tight">Table View</h1>
        <button type="button" className={`${toolBtn} w-9 justify-center px-0`} onClick={onRefresh} aria-label="Refresh tables" title="Refresh"><Icon name="refresh" className={`h-4 w-4 ${refreshing ? 'animate-spin' : ''}`} /></button>
        {canManageFloor && <button type="button" className={primaryBtn} onClick={onAddTable}><Icon name="plus" />Add table</button>}
        {otherTypes.filter((t) => t === 'DELIVERY' || t === 'TAKEAWAY').map((t) => <button type="button" key={t} className={toolBtn} onClick={() => onNew(t)}><Icon name={TYPE_ICON[t]} />{TYPE_LABEL[t]}</button>)}
      </div>
      <div className="mb-4 flex flex-wrap items-center gap-2">
        {hasReservations && <button type="button" className={`${primaryBtn} h-8 text-xs`} onClick={onReservations}><Icon name="calendar" className="h-3.5 w-3.5" />Table reservation</button>}
        {canMove && <button type="button" aria-pressed={moving} className={`${toolBtn} h-8 text-xs ${moving ? '!border-amber-400 !bg-amber-50 dark:bg-amber-500/10 !text-amber-800 dark:text-amber-300 dark:!bg-amber-500/15 dark:!text-amber-200' : ''}`} onClick={() => setMoving((m) => !m)}><Icon name="move" className="h-3.5 w-3.5" />{moving ? 'Tap the table to move from… (tap here to cancel)' : 'Move KOT / items'}</button>}
        <ul className="ml-auto flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-slate-500 dark:text-slate-400" aria-label="Table status">
          {LEGEND.map((k) => <li key={k} className="flex items-center gap-1.5"><span className={`h-2.5 w-2.5 rounded-full ${POS_TABLE_STATES[k].dot}`} />{POS_TABLE_STATES[k].label} Table<b className="ml-0.5 font-semibold text-slate-800 tabular-nums dark:text-slate-100">{counts[k]}</b></li>)}
        </ul>
      </div>
      {!areas.length && (
        <div className="mb-5 rounded-lg border border-dashed border-slate-300 bg-white p-6 text-center text-sm text-slate-500 dark:text-slate-400 dark:border-white/15 dark:bg-white/[0.02]">
          No tables are set up for this business yet.{canManageFloor ? <> <button type="button" className="font-semibold text-[var(--brand)] hover:underline" onClick={onAddTable}>Add tables</button> to take dine-in orders.</> : ' Ask a manager to add tables in Floor plan.'}
        </div>
      )}
      {areas.map((a) => (
        <Section key={a.id} title={a.name}>
          {a.tables.map((t) => <TableTile key={t.id} table={t} currency={currency} onOpen={open} onPrint={onPrint} onView={onView} printing={printingId === t.order?.id} />)}
          {!a.tables.length && <p className="text-xs text-slate-400">No tables in this area yet.</p>}
        </Section>
      ))}
      {otherTypes.map((type) => {
        const list = openOrders.filter((o) => o.orderType === type && !o.tableId);
        return (
          <Section key={type} title={TYPE_LABEL[type] || type} count={list.length}>
            {list.map((o) => <OrderTile key={o.id} order={o} currency={currency} onOpen={onOpenOrder} />)}
            <NewTile type={type} onNew={onNew} />
          </Section>
        );
      })}
    </div>
  );
}
