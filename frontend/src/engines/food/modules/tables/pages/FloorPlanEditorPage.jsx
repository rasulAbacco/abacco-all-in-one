import { useEffect, useMemo, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { Button, Card, ErrorText, Input, PageHeader, Select, Spinner } from '../../../../../shared/ui/index.jsx';
import { Field, SelectField } from '../../../../../shared/components/Field.jsx';
import { Tabs } from '../../../../../shared/components/Tabs.jsx';
import { tablesApi } from '../api/tables.api.js';
import { useFloor, useFloorMutation } from '../hooks/useFloor.js';
import { areaFormSchema, tableFormSchema } from '../validation/tables.schema.js';
import { SHAPE_OPTIONS, tableBox, tableShape } from '../components/tableShape.js';
import { Icon } from '../../../../../shared/ui/icons.jsx';

const GRID = 10;
const snap = (n) => Math.max(0, Math.round(n / GRID) * GRID);
const GEO = ['posX', 'posY', 'width', 'height', 'rotation', 'shape', 'capacity', 'areaId'];

/** Drag-and-drop floor plan editor: move, resize and rotate tables, add areas and tables, save in one go. */
export function FloorPlanEditorPage() {
  const floor = useFloor({ live: false });
  const [areaId, setAreaId] = useState(null);
  const [edits, setEdits] = useState({}); // tableId → changed geometry
  const [selected, setSelected] = useState(null);
  const drag = useRef(null);
  const save = useFloorMutation((tables) => tablesApi.saveLayout(tables), { onSuccess: () => setEdits({}) });
  const createArea = useFloorMutation(tablesApi.createArea, { onSuccess: (a) => setAreaId(a.id) });
  const createTable = useFloorMutation(tablesApi.createTable, { onSuccess: (t) => setSelected(t.id) });
  const updateTable = useFloorMutation(tablesApi.updateTable);
  const areas = floor.data || [];
  const area = areas.find((a) => a.id === areaId) || areas[0];
  const tables = useMemo(() => (area?.tables || []).map((t) => ({ ...t, ...edits[t.id] })), [area, edits]);
  const sel = tables.find((t) => t.id === selected);
  const dirty = Object.keys(edits).length;

  useEffect(() => {
    const warn = (e) => { if (dirty) { e.preventDefault(); e.returnValue = ''; } };
    window.addEventListener('beforeunload', warn);
    return () => window.removeEventListener('beforeunload', warn);
  }, [dirty]);

  const patch = (id, p) => setEdits((e) => ({ ...e, [id]: { ...e[id], ...p } }));
  const onPointerDown = (e, t) => {
    e.preventDefault(); e.currentTarget.setPointerCapture(e.pointerId);
    setSelected(t.id);
    drag.current = { id: t.id, x: e.clientX, y: e.clientY, posX: t.posX, posY: t.posY };
  };
  const onPointerMove = (e) => {
    const d = drag.current; if (!d) return;
    patch(d.id, { posX: snap(d.posX + e.clientX - d.x), posY: snap(d.posY + e.clientY - d.y) });
  };
  const onPointerUp = () => { drag.current = null; };
  const nudge = (dx, dy) => sel && patch(sel.id, { posX: snap(sel.posX + dx), posY: snap(sel.posY + dy) });
  const saveAll = () => save.mutate(Object.entries(edits).map(([id, g]) => {
    const t = tables.find((x) => x.id === id) || areas.flatMap((a) => a.tables).find((x) => x.id === id);
    const full = { ...t, ...g };
    return { id, ...Object.fromEntries(GEO.filter((k) => full[k] !== undefined && full[k] !== null).map((k) => [k, full[k]])) };
  }));

  if (floor.isLoading) return <Spinner />;
  const w = Math.max(900, ...tables.map((t) => t.posX + t.width + 40));
  const h = Math.max(520, ...tables.map((t) => t.posY + t.height + 40));
  return (
    <div>
      <PageHeader title="Floor plan" subtitle="Drag tables to place them. Arrow buttons nudge the selected table. Save when done."
        actions={<><Link to="/tables"><Button variant="secondary">Back to tables</Button></Link><Button disabled={!dirty} loading={save.isPending} onClick={saveAll}>Save layout{dirty ? ` (${dirty})` : ''}</Button></>} />
      <ErrorText error={floor.error || save.error || createArea.error || createTable.error || updateTable.error} />
      <Tabs tabs={areas.map((a) => ({ key: a.id, label: a.name, badge: a.tables.length }))} value={area?.id} onChange={(k) => { setAreaId(k); setSelected(null); }} />
      <div className="grid gap-4 xl:grid-cols-[1fr_300px]">
        <div className="overflow-auto rounded-2xl border bg-[radial-gradient(circle,#cbd5e1_1px,transparent_1px)] [background-size:20px_20px]" onPointerMove={onPointerMove} onPointerUp={onPointerUp}>
          <div className="relative touch-none select-none" style={{ width: w, height: h }} onPointerDown={(e) => { if (e.target === e.currentTarget) setSelected(null); }}>
            {tables.map((t) => (
              <div key={t.id} role="button" tabIndex={0} aria-label={`Table ${t.name}`} onPointerDown={(e) => onPointerDown(e, t)}
                data-shape={t.shape || 'square'}
                className={`absolute flex cursor-move items-center justify-center overflow-hidden border-2 bg-white p-1 text-center text-sm font-semibold shadow dark:bg-[#151918] ${tableShape(t.shape).outline} ${selected === t.id ? 'border-[var(--brand)] ring-2 ring-[var(--brand)]' : 'border-slate-400'} ${edits[t.id] ? 'bg-amber-50 dark:bg-amber-500/10' : ''}`}
                style={{ ...tableBox(t), transform: `rotate(${t.rotation}deg)` }}>
                <span className="flex max-w-full flex-col items-center leading-tight" style={{ transform: `rotate(-${t.rotation}deg)` }}><span className="max-w-full truncate">{t.name}</span><span className="text-xs font-normal text-slate-500 dark:text-slate-400">{t.capacity} seats</span></span>
              </div>
            ))}
          </div>
        </div>
        <div className="space-y-4">
          {sel ? <TableInspector key={sel.id} table={sel} areas={areas} onChange={(p) => patch(sel.id, p)} onNudge={nudge} onRemove={() => updateTable.mutate({ id: sel.id, isActive: false }, { onSuccess: () => setSelected(null) })} onRename={(name) => updateTable.mutate({ id: sel.id, name })} /> : <p className="rounded-xl bg-white dark:bg-[#151918] p-3 text-sm text-slate-500 dark:text-slate-400">Select a table to resize, rotate or rename it.</p>}
          {area && <AddTableCard areas={areas} areaId={area.id} existing={tables.length} onCreate={(v) => createTable.mutate(v)} busy={createTable.isPending} />}
          <AddAreaCard onCreate={(v) => createArea.mutate(v)} busy={createArea.isPending} />
        </div>
      </div>
    </div>
  );
}

function TableInspector({ table, areas, onChange, onNudge, onRemove, onRename }) {
  const [name, setName] = useState(table.name);
  const num = (k, v, min, max) => onChange({ [k]: Math.min(max, Math.max(min, Number(v) || 0)) });
  return (
    <Card title={`Table ${table.name}`}>
      <div className="space-y-3">
        <div className="flex items-end gap-2"><Input label="Name" value={name} onChange={(e) => setName(e.target.value)} /><Button size="sm" variant="secondary" disabled={!name.trim() || name === table.name} onClick={() => onRename(name.trim())}>Rename</Button></div>
        <div className="grid grid-cols-2 gap-2">
          <Input label="Seats" type="number" min="1" max="50" value={table.capacity} onChange={(e) => num('capacity', e.target.value, 1, 50)} />
          <Select label="Shape" value={table.shape} onChange={(e) => onChange({ shape: e.target.value, ...tableShape(e.target.value).size })} options={SHAPE_OPTIONS} />
          {table.shape === 'round' ? (
            // A round table is a circle: one size for both, starting from the circle it is drawn as now.
            <Input label="Size" type="number" min="40" max="600" step="10" value={Math.min(table.width, table.height)} onChange={(e) => { const v = Math.min(600, Math.max(40, Number(e.target.value) || 0)); onChange({ width: v, height: v }); }} />
          ) : <>
            <Input label="Width" type="number" min="40" max="600" step="10" value={table.width} onChange={(e) => num('width', e.target.value, 40, 600)} />
            <Input label="Height" type="number" min="40" max="600" step="10" value={table.height} onChange={(e) => num('height', e.target.value, 40, 600)} />
          </>}
          <Input label="Rotation °" type="number" min="0" max="359" step="15" value={table.rotation} onChange={(e) => num('rotation', e.target.value, 0, 359)} />
          <Select label="Area" value={table.areaId} onChange={(e) => onChange({ areaId: e.target.value })} options={areas.map((a) => ({ value: a.id, label: a.name }))} />
        </div>
        <div className="flex gap-1">{[['left', 'arrowLeft', -GRID, 0], ['up', 'arrowUp', 0, -GRID], ['down', 'arrowDown', 0, GRID], ['right', 'arrowRight', GRID, 0]].map(([l, icon, dx, dy]) => <Button key={l} size="sm" variant="secondary" aria-label={`Nudge ${l}`} title={`Nudge ${l}`} onClick={() => onNudge(dx, dy)}><Icon name={icon} /></Button>)}</div>
        <Button size="sm" variant="danger" disabled={!!table.currentOrderId} onClick={onRemove}>Remove table</Button>
        {table.currentOrderId && <p className="text-xs text-slate-500 dark:text-slate-400">Close the open bill before removing this table.</p>}
      </div>
    </Card>
  );
}

function AddTableCard({ areas, areaId, existing, onCreate, busy }) {
  const form = useForm({ resolver: zodResolver(tableFormSchema), defaultValues: { name: '', capacity: 4, shape: 'square', areaId } });
  useEffect(() => { form.setValue('areaId', areaId); }, [areaId, form]);
  return (
    <Card title="Add table">
      <form className="grid grid-cols-2 gap-2" onSubmit={form.handleSubmit((v) => { onCreate({ ...v, ...tableShape(v.shape).size, posX: 20 + (existing % 4) * 260, posY: 20 + Math.floor(existing / 4) * 140 }); form.reset({ name: '', capacity: v.capacity, shape: v.shape, areaId }); })}>
        <Field form={form} name="name" label="Name" />
        <Field form={form} name="capacity" label="Seats" type="number" />
        <SelectField form={form} name="shape" label="Shape" options={SHAPE_OPTIONS} />
        <SelectField form={form} name="areaId" label="Area" options={areas.map((a) => ({ value: a.id, label: a.name }))} />
        <Button type="submit" className="col-span-2" loading={busy}>Add table</Button>
      </form>
    </Card>
  );
}

function AddAreaCard({ onCreate, busy }) {
  const form = useForm({ resolver: zodResolver(areaFormSchema), defaultValues: { name: '' } });
  return (
    <Card title="Add area">
      <form className="flex items-end gap-2" onSubmit={form.handleSubmit((v) => { onCreate(v); form.reset(); })}>
        <Field form={form} name="name" label="Name" placeholder="Patio, Bar, Upstairs…" />
        <Button type="submit" loading={busy}>Add</Button>
      </form>
    </Card>
  );
}
