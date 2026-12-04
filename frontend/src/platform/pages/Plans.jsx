import { useState } from 'react';
import { papi } from '../platformApi.js';
import { usePlatform } from '../PlatformApp.jsx';
import { useApi } from '../../shared/hooks/useApi.js';
import { MODULES } from '../../shared/config/modules.js';
import { money, toCentsInput } from '../../shared/utils/format.js';
import { Badge, Button, ErrorText, Input, Modal, PageHeader, Select, Spinner, Table } from '../../shared/ui/index.jsx';

const ENGINES = ['food', 'retail', 'health', 'special'];

/** Plans are data, not code: price, trial, limits and the module list a subscription unlocks. */
export function Plans() {
  const { can } = usePlatform();
  const list = useApi(() => papi.get('/plans', { query: { archived: 'true' } }).then((r) => r.data), []);
  const [edit, setEdit] = useState(null);
  return (
    <div>
      <PageHeader title="Plans" actions={can('plans.manage') && <Button onClick={() => setEdit({ engines: [], modules: [], currency: 'USD', trialDays: 14, maxUsers: 5, maxBranches: 1, maxDevices: 3, maxStorageMb: 1024, visibility: 'public' })}>New plan</Button>} />
      <ErrorText error={list.error} />
      {list.loading ? <Spinner /> : <Table rows={list.data || []} onRowClick={can('plans.manage') ? setEdit : undefined} columns={[
        { key: 'name', label: 'Plan', render: (p) => <>{p.name} {p.isArchived && <Badge>archived</Badge>}{p.isTrial && <Badge tone="blue">trial</Badge>}</> }, { key: 'key', label: 'Key' },
        { key: 'engines', label: 'Engines', render: (p) => (p.engines?.length ? p.engines.join(', ') : 'all') },
        { key: 'price', label: 'Monthly / yearly', align: 'right', render: (p) => `${money(p.monthlyPriceCents, p.currency)} / ${money(p.yearlyPriceCents, p.currency)}` },
        { key: 'limits', label: 'Users · branches · devices', render: (p) => `${p.maxUsers} · ${p.maxBranches} · ${p.maxDevices}` },
        { key: 'activeSubscriptions', label: 'Subscribers', align: 'right' }]} />}
      {edit && <PlanForm plan={edit} onClose={() => setEdit(null)} onDone={() => { setEdit(null); list.reload(); }} />}
    </div>
  );
}

function PlanForm({ plan, onClose, onDone }) {
  const [v, setV] = useState({ ...plan, monthly: plan.monthlyPriceCents != null ? (plan.monthlyPriceCents / 100).toFixed(2) : '', yearly: plan.yearlyPriceCents != null ? (plan.yearlyPriceCents / 100).toFixed(2) : '' });
  const [error, setError] = useState(null);
  const [busy, setBusy] = useState(false);
  const toggle = (k, x) => setV({ ...v, [k]: v[k].includes(x) ? v[k].filter((y) => y !== x) : [...v[k], x] });
  const save = async () => {
    setBusy(true); setError(null);
    const body = { name: v.name, description: v.description || null, engines: v.engines, businessTypes: v.businessTypes || [], monthlyPriceCents: toCentsInput(v.monthly || '0'), yearlyPriceCents: toCentsInput(v.yearly || '0'), currency: v.currency, trialDays: Number(v.trialDays), isTrial: !!v.isTrial, modules: v.modules, maxUsers: Number(v.maxUsers), maxBranches: Number(v.maxBranches), maxDevices: Number(v.maxDevices), maxStorageMb: Number(v.maxStorageMb), visibility: v.visibility };
    try { if (plan.id) await papi.patch(`/plans/${plan.id}`, { ...body, isArchived: !!v.isArchived }); else await papi.post('/plans', { key: v.key, ...body }); onDone(); } catch (e) { setError(e); } finally { setBusy(false); }
  };
  const f = (k, t) => ({ value: v[k] ?? '', type: t, onChange: (e) => setV({ ...v, [k]: e.target.value }) });
  const visibleModules = Object.entries(MODULES).filter(([, m]) => !m.always && (!m.engine || !v.engines.length || v.engines.includes(m.engine)));
  return (
    <Modal open wide title={plan.id ? `Edit ${plan.name}` : 'New plan'} onClose={onClose} footer={<Button loading={busy} disabled={!v.name || (!plan.id && !v.key) || !v.modules.length} onClick={save}>Save</Button>}>
      <div className="grid gap-3 sm:grid-cols-3">
        {!plan.id && <Input label="Key" {...f('key')} hint="lowercase, e.g. retail-pro" />}
        <Input label="Name" {...f('name')} /><Input label="Monthly price" inputMode="decimal" {...f('monthly')} /><Input label="Yearly price" inputMode="decimal" {...f('yearly')} />
        <Input label="Currency" {...f('currency')} /><Input label="Trial days" {...f('trialDays', 'number')} />
        <Input label="Max users" {...f('maxUsers', 'number')} /><Input label="Max branches" {...f('maxBranches', 'number')} /><Input label="Max devices" {...f('maxDevices', 'number')} />
        <Input label="Storage (MB)" {...f('maxStorageMb', 'number')} />
        <Select label="Visibility" {...f('visibility')} options={[{ value: 'public', label: 'Public' }, { value: 'private', label: 'Private (sales only)' }]} />
        <label className="mt-6 flex items-center gap-2 text-sm"><input type="checkbox" checked={!!v.isTrial} onChange={(e) => setV({ ...v, isTrial: e.target.checked })} /> Trial plan</label>
        {plan.id && <label className="flex items-center gap-2 text-sm"><input type="checkbox" checked={!!v.isArchived} onChange={(e) => setV({ ...v, isArchived: e.target.checked })} /> Archived (no new subscriptions)</label>}
      </div>
      <fieldset className="mt-3"><legend className="mb-1 text-sm font-medium">Engines (none = all)</legend><div className="flex flex-wrap gap-2">{ENGINES.map((e) => <label key={e} className="flex items-center gap-1 text-sm"><input type="checkbox" checked={v.engines.includes(e)} onChange={() => toggle('engines', e)} />{e}</label>)}</div></fieldset>
      <fieldset className="mt-3"><legend className="mb-1 text-sm font-medium">Modules</legend><div className="grid grid-cols-2 gap-1 sm:grid-cols-3">{visibleModules.map(([k, m]) => <label key={k} className="flex items-center gap-1 text-sm"><input type="checkbox" checked={v.modules.includes(k)} onChange={() => toggle('modules', k)} />{m.name}</label>)}</div></fieldset>
      <ErrorText error={error} />
    </Modal>
  );
}
