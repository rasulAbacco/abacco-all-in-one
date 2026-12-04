import { useState } from 'react';
import { Link } from 'react-router-dom';
import { useAuth } from '../../../../../shared/auth/AuthContext.jsx';
import { Badge, Button, ErrorText, PageHeader, Spinner } from '../../../../../shared/ui/index.jsx';
import { Tabs } from '../../../../../shared/components/Tabs.jsx';
import { usePrebill } from '../../ordering/hooks/usePrebill.js';
import { WaitlistPanel } from '../../reservations/components/WaitlistPanel.jsx';
import { flattenTables, useFloor } from '../hooks/useFloor.js';
import { TableCard } from '../components/TableCard.jsx';
import { FloorCanvas } from '../components/FloorCanvas.jsx';
import { TableActionsModal } from '../components/TableActionsModal.jsx';
import { TABLE_STATUS } from '../components/tableStatus.js';

/** Live table board (grid or floor plan) with seated timers, kitchen state, next bookings and the waitlist. */
export function TablesPage() {
  const { ent, can, hasModule } = useAuth();
  const floor = useFloor();
  const prebill = usePrebill();
  const [areaId, setAreaId] = useState(null);
  const [view, setView] = useState(() => localStorage.getItem('abacco.tables.view') || 'grid');
  const [selected, setSelected] = useState(null);
  if (floor.isLoading) return <Spinner />;
  const areas = floor.data || [];
  const all = flattenTables(areas);
  const area = areas.find((a) => a.id === areaId) || areas[0];
  const tables = all.filter((t) => t.areaId === area?.id);
  const counts = Object.keys(TABLE_STATUS).map((k) => [k, all.filter((t) => t.status === k).length]).filter(([, n]) => n);
  const current = selected ? all.find((t) => t.id === selected) : null;
  const setViewMode = (v) => { setView(v); localStorage.setItem('abacco.tables.view', v); };
  return (
    <div className="grid gap-4 xl:grid-cols-[1fr_320px]">
      <div>
        <PageHeader title="Tables" subtitle={counts.map(([k, n]) => `${n} ${TABLE_STATUS[k].label}`).join(' · ') || 'No tables yet.'}
          actions={<>
            <div className="flex rounded-xl border bg-white dark:bg-[#151918] p-0.5 text-sm">{['grid', 'plan'].map((v) => <button key={v} className={`rounded-lg px-3 py-1 ${view === v ? 'bg-slate-900 text-white dark:bg-white dark:text-slate-900' : ''}`} onClick={() => setViewMode(v)}>{v === 'grid' ? 'Grid' : 'Floor plan'}</button>)}</div>
            {can('food.floor.manage') && <Link to="/floor-plan"><Button variant="secondary">Edit floor plan</Button></Link>}
            <Link to="/pos"><Button>Open POS</Button></Link>
          </>} />
        <ErrorText error={floor.error || prebill.error} />
        {areas.length > 1 && <Tabs tabs={areas.map((a) => ({ key: a.id, label: a.name, badge: a.tables.filter((t) => t.currentOrderId).length || null }))} value={area?.id} onChange={setAreaId} />}
        {!areas.length && <div className="rounded-2xl border border-dashed p-8 text-center text-sm text-slate-500 dark:text-slate-400">No floor areas yet. {can('food.floor.manage') && <Link className="text-[var(--brand)] underline" to="/floor-plan">Create your floor plan</Link>}</div>}
        {view === 'plan' ? (
          <FloorCanvas tables={tables} currency={ent.currency} onSelect={(t) => setSelected(t.id)} selectedId={selected} />
        ) : (
          <div className="grid grid-cols-2 items-center justify-items-center gap-3 sm:grid-cols-3 lg:grid-cols-4 2xl:grid-cols-6">
            {tables.map((t) => <TableCard key={t.id} table={t} currency={ent.currency} onClick={() => setSelected(t.id)} selected={selected === t.id} />)}
          </div>
        )}
        <div className="mt-3 flex flex-wrap gap-2 text-xs">{Object.entries(TABLE_STATUS).map(([k, s]) => <Badge key={k}><span className={`mr-1 inline-block h-2 w-2 rounded-full ${s.dot}`} />{s.label}</Badge>)}</div>
      </div>
      {hasModule('reservations') && <WaitlistPanel tables={all} />}
      {current && <TableActionsModal table={current} tables={all} currency={ent.currency} onClose={() => setSelected(null)} onPrebill={(id) => prebill.mutate(id)} />}
    </div>
  );
}
