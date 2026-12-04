import { useState } from 'react';
import { api } from '../../shared/api/client.js';
import { useAuth } from '../../shared/auth/AuthContext.jsx';
import { useApi } from '../../shared/hooks/useApi.js';
import { dateTime, money, minutesSince } from '../../shared/utils/format.js';
import { Button, Card, ErrorText, Input, PageHeader, Spinner, Table } from '../../shared/ui/index.jsx';
import { ResourcePage } from './ResourcePage.jsx';

const STAFF_RESOURCE = {
  title: 'Team', singular: 'team member', endpoint: '/staff', createPerm: 'staff.staff.manage',
  columns: [{ key: 'name', label: 'Name' }, { key: 'position', label: 'Position' }, { key: 'hourlyRateCents', label: 'Hourly rate', money: true }, { key: 'status', label: 'Status' }],
  fields: [{ key: 'name', label: 'Name', required: true }, { key: 'position', label: 'Position' }, { key: 'employeeCode', label: 'Employee code' }, { key: 'phone', label: 'Phone' }, { key: 'email', label: 'Email', type: 'email' }, { key: 'hourlyRateCents', label: 'Hourly rate', type: 'money' }, { key: 'hiredAt', label: 'Hired on', type: 'date' }, { key: 'status', label: 'Status', type: 'select', options: [{ value: 'active', label: 'Active' }, { value: 'inactive', label: 'Inactive' }] }],
  defaults: { status: 'active' },
  toUpdate: ({ name, position, employeeCode, phone, email, hourlyRateCents, hiredAt, status }) => ({ name, position, employeeCode, phone, email, hourlyRateCents, hiredAt: hiredAt ? String(hiredAt).slice(0, 10) : null, status }),
};

/** Time clock for the signed-in staff member, timesheet for managers, and the team list. */
export function Staff() {
  const { ent, can } = useAuth();
  const status = useApi(() => api.get('/staff/time/status').then((r) => r.data), []);
  const today = new Date().toISOString().slice(0, 10);
  const [range, setRange] = useState({ from: today.slice(0, 8) + '01', to: today });
  const sheet = useApi(() => (can('staff.time.manage') ? api.get('/staff/timesheet', { query: range }).then((r) => r.data) : Promise.resolve(null)), [range.from, range.to]);
  const [tips, setTips] = useState('');
  const [error, setError] = useState(null);
  const [busy, setBusy] = useState(false);
  const act = async (path, body) => { setBusy(true); setError(null); try { await api.post(path, body, { idempotent: true }); status.reload(); sheet.reload(); } catch (e) { setError(e); } finally { setBusy(false); } };
  const open = status.data?.openEntry;
  return (
    <div className="space-y-6">
      <PageHeader title="Staff & time" />
      <Card title="Time clock" className="max-w-lg">
        {status.loading ? <Spinner /> : !status.data?.staff ? <p className="text-sm text-slate-500 dark:text-slate-400">Your user is not linked to a staff profile yet. Ask a manager to link it.</p> : (
          <div className="space-y-3">
            <p className="text-sm">{status.data.staff.name} · {open ? <>clocked in at {dateTime(open.clockInAt)} ({Math.floor(minutesSince(open.clockInAt) / 60)} h {minutesSince(open.clockInAt) % 60} min)</> : 'clocked out'}</p>
            {open ? <div className="flex items-end gap-2"><Input label="Tips declared" inputMode="decimal" value={tips} onChange={(e) => setTips(e.target.value)} /><Button variant="secondary" loading={busy} onClick={() => act('/staff/time/break', { })}>Break</Button><Button variant="danger" loading={busy} onClick={() => act('/staff/time/clock-out', { tipsDeclaredCents: Math.round(Number(tips || 0) * 100) })}>Clock out</Button></div>
              : <Button loading={busy} onClick={() => act('/staff/time/clock-in', {})}>Clock in</Button>}
          </div>)}
        <ErrorText error={error || status.error} />
      </Card>
      {can('staff.time.manage') && (
        <Card title="Timesheet" actions={<div className="flex gap-2"><Input type="date" aria-label="From" value={range.from} onChange={(e) => setRange({ ...range, from: e.target.value })} /><Input type="date" aria-label="To" value={range.to} onChange={(e) => setRange({ ...range, to: e.target.value })} /></div>}>
          {sheet.loading ? <Spinner /> : <Table rowKey="staffId" rows={sheet.data?.rows || []} columns={[
            { key: 'name', label: 'Name' }, { key: 'hours', label: 'Hours', align: 'right' }, { key: 'orders', label: 'Orders', align: 'right' },
            { key: 'salesCents', label: 'Sales', align: 'right', render: (r) => money(r.salesCents, ent.currency) },
            { key: 'tipsDeclaredCents', label: 'Tips', align: 'right', render: (r) => money(r.tipsDeclaredCents, ent.currency) },
            { key: 'laborCostCents', label: 'Labour cost', align: 'right', render: (r) => money(r.laborCostCents, ent.currency) }]} empty="No time recorded in this range." />}
        </Card>)}
      {can('staff.staff.view') && <ResourcePage config={STAFF_RESOURCE} />}
    </div>
  );
}
