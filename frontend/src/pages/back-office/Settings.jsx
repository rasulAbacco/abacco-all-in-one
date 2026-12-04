import { useState } from 'react';
import { api } from '../../shared/api/client.js';
import { useAuth } from '../../shared/auth/AuthContext.jsx';
import { useApi } from '../../shared/hooks/useApi.js';
import { Badge, Button, Card, ErrorText, Input, PageHeader, Spinner, Table } from '../../shared/ui/index.jsx';
import { ResourcePage } from './ResourcePage.jsx';
import { bridge } from '../../shared/bridge/bridge.js';
import { dateTime } from '../../shared/utils/format.js';

const SECTIONS = [
  { key: 'business', label: 'Business', perm: 'settings.business.manage' }, { key: 'pos', label: 'POS & receipts', perm: 'settings.business.manage' },
  { key: 'tax', label: 'Tax', perm: 'tax.rate.manage' }, { key: 'payments', label: 'Payment methods', perm: 'settings.business.manage' },
  { key: 'registers', label: 'Registers', perm: 'settings.business.manage', module: 'cash' }, { key: 'devices', label: 'Devices', perm: 'devices.device.manage', module: 'devices' }, { key: 'modules', label: 'Modules', perm: 'settings.business.manage' },
];
const REGISTERS = { title: 'Registers', singular: 'register', endpoint: '/cash/registers', createPerm: 'settings.business.manage', columns: [{ key: 'name', label: 'Name' }, { key: 'code', label: 'Code' }, { key: 'isActive', label: 'Active', render: (r) => (r.isActive ? 'Yes' : '') }], fields: [{ key: 'name', label: 'Name', required: true }, { key: 'code', label: 'Code' }, { key: 'isActive', label: 'Active', type: 'checkbox' }], defaults: { isActive: true }, toUpdate: ({ name, code, isActive }) => ({ name, code, isActive }) };

/** Business profile, POS/receipt settings, tax rates, payment methods, registers and module toggles. */
export function Settings() {
  const { can, hasModule } = useAuth();
  const sections = SECTIONS.filter((s) => can(s.perm) && (!s.module || hasModule(s.module)));
  const [sec, setSec] = useState(sections[0]?.key);
  return (
    <div>
      <PageHeader title="Settings" />
      <div className="mb-4 flex flex-wrap gap-1" role="tablist">{sections.map((s) => <button key={s.key} role="tab" aria-selected={sec === s.key} className={`rounded-full px-3 py-1 text-sm ${sec === s.key ? 'bg-slate-900 text-white dark:bg-white dark:text-slate-900' : 'bg-white dark:bg-[#151918] border'}`} onClick={() => setSec(s.key)}>{s.label}</button>)}</div>
      {sec === 'business' && <BusinessForm />}
      {sec === 'pos' && <PosSettings />}
      {sec === 'tax' && <TaxSettings />}
      {sec === 'payments' && <PaymentMethods />}
      {sec === 'registers' && <ResourcePage config={REGISTERS} />}
      {sec === 'devices' && <Devices />}
      {sec === 'modules' && <Modules />}
    </div>
  );
}

function useSaver(after) {
  const [error, setError] = useState(null);
  const [busy, setBusy] = useState(false);
  const [saved, setSaved] = useState(false);
  const save = async (fn) => { setBusy(true); setError(null); setSaved(false); try { await fn(); setSaved(true); await after?.(); } catch (e) { setError(e); } finally { setBusy(false); } };
  return { error, busy, saved, save };
}

function BusinessForm() {
  const { reloadEntitlements } = useAuth();
  const b = useApi(() => api.get('/business').then((r) => r.data), []);
  const [v, setV] = useState(null);
  const s = useSaver(reloadEntitlements);
  if (b.loading) return <Spinner />;
  const val = v || b.data || {};
  const f = (k) => ({ value: val[k] ?? '', onChange: (e) => setV({ ...val, [k]: e.target.value }) });
  return (
    <Card title="Business profile" className="max-w-2xl">
      <div className="grid gap-3 sm:grid-cols-2">
        <Input label="Name" {...f('name')} /><Input label="Legal name" {...f('legalName')} />
        <Input label="Email" type="email" {...f('email')} /><Input label="Phone" {...f('phone')} />
        <Input label="Tax ID" {...f('taxId')} /><Input label="Time zone" {...f('timezone')} hint="IANA name, e.g. America/New_York" />
      </div>
      <ErrorText error={s.error || b.error} />
      <div className="mt-3 flex items-center gap-3"><Button loading={s.busy} onClick={() => s.save(() => api.patch('/business', { name: val.name, legalName: val.legalName || null, email: val.email || null, phone: val.phone || null, taxId: val.taxId || null, timezone: val.timezone }))}>Save</Button>{s.saved && <span className="text-sm text-green-700 dark:text-green-300">Saved</span>}</div>
    </Card>
  );
}

function PosSettings() {
  const { ent, reloadEntitlements } = useAuth();
  const st = ent.settings || {};
  const [v, setV] = useState({ serviceChargeRate: st.serviceChargeRate ?? 0, maxDiscountPercent: st.maxDiscountPercent ?? 100, roundingIncrementCents: st.roundingIncrementCents ?? 1, pricesIncludeTax: !!st.pricesIncludeTax, receiptHeader: st.receiptHeader || '', receiptFooter: st.receiptFooter || '', orderPrefix: st.orderPrefix || '', requireCashSession: st.requireCashSession ?? true });
  const s = useSaver(reloadEntitlements);
  const num = (k) => ({ type: 'number', value: v[k], onChange: (e) => setV({ ...v, [k]: e.target.value }) });
  return (
    <Card title="POS & receipts" className="max-w-2xl">
      <div className="grid gap-3 sm:grid-cols-2">
        <Input label="Service charge %" min="0" max="30" step="0.5" {...num('serviceChargeRate')} hint="Dine-in and tabs only" />
        <Input label="Max discount % without manager" min="0" max="100" {...num('maxDiscountPercent')} />
        <Input label="Cash rounding (cents)" min="1" max="100" {...num('roundingIncrementCents')} />
        <Input label="Bill number prefix" value={v.orderPrefix} onChange={(e) => setV({ ...v, orderPrefix: e.target.value.toUpperCase() })} />
        <Input label="Receipt header" value={v.receiptHeader} onChange={(e) => setV({ ...v, receiptHeader: e.target.value })} />
        <Input label="Receipt footer" value={v.receiptFooter} onChange={(e) => setV({ ...v, receiptFooter: e.target.value })} />
        <label className="flex items-center gap-2 text-sm"><input type="checkbox" checked={v.pricesIncludeTax} onChange={(e) => setV({ ...v, pricesIncludeTax: e.target.checked })} /> Prices include tax</label>
        <label className="flex items-center gap-2 text-sm"><input type="checkbox" checked={v.requireCashSession} onChange={(e) => setV({ ...v, requireCashSession: e.target.checked })} /> Require an open till to sell</label>
      </div>
      <ErrorText error={s.error} />
      <div className="mt-3 flex items-center gap-3"><Button loading={s.busy} onClick={() => s.save(() => api.patch('/business/settings', { serviceChargeRate: Number(v.serviceChargeRate), maxDiscountPercent: Number(v.maxDiscountPercent), roundingIncrementCents: Number(v.roundingIncrementCents), pricesIncludeTax: v.pricesIncludeTax, receiptHeader: v.receiptHeader || null, receiptFooter: v.receiptFooter || null, ...(v.orderPrefix ? { orderPrefix: v.orderPrefix } : {}), data: { requireCashSession: v.requireCashSession } }))}>Save</Button>{s.saved && <span className="text-sm text-green-700 dark:text-green-300">Saved</span>}</div>
    </Card>
  );
}

function TaxSettings() {
  const t = useApi(() => api.get('/tax').then((r) => r.data), []);
  const [n, setN] = useState({ name: '', code: '', rate: '' });
  const s = useSaver(t.reload);
  if (t.loading) return <Spinner />;
  return (
    <div className="grid gap-4 lg:grid-cols-2">
      <Card title="Tax rates">
        <Table rows={t.data?.rates || []} columns={[{ key: 'name', label: 'Name' }, { key: 'code', label: 'Code' }, { key: 'rate', label: 'Rate', align: 'right', render: (r) => `${Number(r.rate)}%` }, { key: 'isActive', label: '', render: (r) => <button className="text-xs underline" onClick={() => s.save(() => api.patch(`/tax/rates/${r.id}`, { isActive: !r.isActive }))}>{r.isActive ? 'Disable' : 'Enable'}</button> }]} />
        <div className="mt-3 grid grid-cols-3 gap-2"><Input label="Name" value={n.name} onChange={(e) => setN({ ...n, name: e.target.value })} /><Input label="Code" value={n.code} onChange={(e) => setN({ ...n, code: e.target.value.toUpperCase() })} /><Input label="Rate %" type="number" step="0.001" value={n.rate} onChange={(e) => setN({ ...n, rate: e.target.value })} /></div>
        <Button className="mt-2" variant="secondary" loading={s.busy} disabled={!n.name || !n.code || n.rate === ''} onClick={() => s.save(async () => { await api.post('/tax/rates', { name: n.name, code: n.code, rate: Number(n.rate) }); setN({ name: '', code: '', rate: '' }); })}>Add rate</Button>
        <ErrorText error={s.error || t.error} />
      </Card>
      <Card title="Tax groups"><Table rows={t.data?.groups || []} columns={[{ key: 'name', label: 'Group' }, { key: 'rates', label: 'Rates', render: (g) => (g.rates || []).map((r) => `${r.code} ${Number(r.rate)}%`).join(' + ') }, { key: 'isDefault', label: '', render: (g) => (g.isDefault ? <Badge tone="green">default</Badge> : null) }]} /></Card>
    </div>
  );
}

function PaymentMethods() {
  const m = useApi(() => api.get('/payments/methods').then((r) => r.data), []);
  const s = useSaver(m.reload);
  if (m.loading) return <Spinner />;
  return (
    <Card title="Payment methods" className="max-w-xl">
      <Table rowKey="method" rows={m.data || []} columns={[{ key: 'label', label: 'Method', render: (r) => r.label || r.method }, { key: 'provider', label: 'Provider' }, { key: 'isActive', label: 'On', render: (r) => <input type="checkbox" aria-label={`Accept ${r.label || r.method}`} checked={r.isActive} onChange={(e) => s.save(() => api.put(`/payments/methods/${r.method}`, { isActive: e.target.checked }))} /> }]} />
      <ErrorText error={s.error || m.error} />
    </Card>
  );
}

function Modules() {
  const { reloadEntitlements } = useAuth();
  const m = useApi(() => api.get('/business/modules').then((r) => r.data), []);
  const s = useSaver(async () => { await m.reload(); await reloadEntitlements(); });
  if (m.loading) return <Spinner />;
  return (
    <Card title="Modules" className="max-w-3xl">
      <p className="mb-3 text-sm text-slate-500 dark:text-slate-400">Turn features on or off for this business. Modules outside your plan need an upgrade.</p>
      <Table rowKey="key" rows={m.data || []} columns={[{ key: 'name', label: 'Module' }, { key: 'state', label: '', render: (r) => (r.always ? <Badge>always on</Badge> : !r.inPlan ? <Badge tone="amber">upgrade</Badge> : null) },
        { key: 'enabled', label: 'On', render: (r) => <input type="checkbox" aria-label={`Enable ${r.name}`} disabled={r.always || (!r.inPlan && !r.enabled) || s.busy} checked={r.enabled} onChange={(e) => s.save(() => api.put(`/business/modules/${r.key}`, { enabled: e.target.checked }))} /> }]} />
      <ErrorText error={s.error || m.error} />
    </Card>
  );
}

/** Devices and the local Device Bridge (printers, drawer, scale). Pairing: create a device → one-time code → Bridge. */
function Devices() {
  const list = useApi(() => api.get('/devices').then((r) => r.data), []);
  const st = useApi(() => bridge.status().catch((e) => ({ error: e })), []);
  const [name, setName] = useState('Till bridge');
  const s = useSaver(async () => { await list.reload(); await st.reload(); });
  const pairHere = () => s.save(async () => {
    const d = await api.post('/devices', { name, kind: 'bridge' });
    await bridge.pair(d.data.pairingCode);
  });
  const b = st.data;
  return (
    <div className="grid gap-4 lg:grid-cols-2">
      <Card title="This computer's Bridge">
        {st.loading ? <Spinner /> : b?.error ? (
          <p className="text-sm text-slate-600 dark:text-slate-300">{b.error.message} Install and start the Abacco Bridge app, then open <a className="underline" href={`${bridge.url}/status`} target="_blank" rel="noreferrer">{bridge.url}</a> once to trust its certificate.</p>
        ) : (
          <div className="space-y-2 text-sm">
            <p>Version {b.version} · {b.paired && bridge.isPaired() ? <Badge tone="green">paired with {b.business?.name}</Badge> : <Badge tone="amber">not paired in this browser</Badge>}</p>
            <p className="text-slate-600 dark:text-slate-300">Receipt printer: {b.receiptPrinter || 'none'} · Kitchen printer: {b.kitchenPrinter || 'none'} · Scale: {b.scale || 'none'}</p>
            {b.paired && bridge.isPaired() ? <div className="flex gap-2"><Button variant="secondary" onClick={() => s.save(() => bridge.printReceipt({ number: 'TEST', lines: [{ name: 'Test print', quantity: 1, totalCents: 0 }], subtotalCents: 0, taxCents: 0, totalCents: 0 }, {}))}>Test print</Button><Button variant="secondary" onClick={() => s.save(() => bridge.unpair())}>Unpair</Button></div>
              : <div className="flex items-end gap-2"><Input label="Device name" value={name} onChange={(e) => setName(e.target.value)} /><Button loading={s.busy} onClick={pairHere}>Pair this Bridge</Button></div>}
          </div>)}
        <ErrorText error={s.error} />
      </Card>
      <Card title="Paired devices">
        <Table rows={list.data || []} columns={[{ key: 'name', label: 'Name' }, { key: 'kind', label: 'Kind' }, { key: 'lastSeenAt', label: 'Last seen', render: (d) => dateTime(d.lastSeenAt) }, { key: 'isActive', label: '', render: (d) => (d.isActive ? <button className="text-xs text-red-600 dark:text-red-400 underline" onClick={() => s.save(() => api.patch(`/devices/${d.id}`, { isActive: false }))}>Revoke</button> : <Badge>revoked</Badge>) }]} empty="No devices yet." />
      </Card>
    </div>
  );
}
