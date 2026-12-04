import { useMemo, useState } from 'react';
import { useAuth } from '../../../shared/auth/AuthContext.jsx';
import { useApi } from '../../../shared/hooks/useApi.js';
import { date, time } from '../../../shared/utils/format.js';
import { Badge, Button, ErrorText, PageHeader, Spinner, Table } from '../../../shared/ui/index.jsx';
import { shiftsApi } from '../api/shifts.api.js';
import { ShiftModal, ymd } from '../components/ShiftModal.jsx';
import { LEAVE_TYPE, LeaveModal } from '../components/LeaveModal.jsx';

const DAY = 86400000;
const monday = (d) => { const x = new Date(d); x.setHours(0, 0, 0, 0); x.setDate(x.getDate() - ((x.getDay() + 6) % 7)); return x; };
const hours = (s) => (new Date(s.endsAt) - new Date(s.startsAt)) / 3600000;
const LEAVE_TONE = { pending: 'amber', approved: 'green', rejected: 'slate' };

/** Shifts & leave: weekly rota (who works when, hours per person), publish the week, time-off requests and approvals. */
export function ShiftsPage() {
  const { can } = useAuth();
  const canPlan = can('staff.shift.manage');
  const canApprove = can('staff.leave.approve');
  const [tab, setTab] = useState('rota');
  const [week, setWeek] = useState(() => monday(new Date()));
  const days = useMemo(() => Array.from({ length: 7 }, (_, i) => new Date(week.getTime() + i * DAY)), [week]);
  const staff = useApi(() => shiftsApi.staff().catch(() => []), []);
  const shifts = useApi(() => shiftsApi.shifts(ymd(days[0]), ymd(days[6])), [week]);
  const leave = useApi(() => (tab === 'leave' || canApprove ? shiftsApi.leave() : Promise.resolve([])), [tab]);
  const [modal, setModal] = useState(null);
  const [error, setError] = useState(null);
  const people = (staff.data || []).filter((s) => (s.status || 'active') === 'active');
  const nameOf = (id) => people.find((s) => s.id === id)?.name || (staff.data || []).find((s) => s.id === id)?.name || 'Staff';
  const live = (shifts.data || []).filter((s) => s.status !== 'cancelled');
  const cell = (staffId, d) => live.filter((s) => s.staffId === staffId && ymd(new Date(s.startsAt)) === ymd(d));
  const offOn = (staffId, d) => (leave.data || []).find((l) => l.staffId === staffId && l.status === 'approved' && ymd(new Date(l.startsOn)) <= ymd(d) && ymd(new Date(l.endsOn)) >= ymd(d));
  const drafts = live.filter((s) => s.status === 'scheduled');
  const act = async (fn) => { setError(null); try { await fn(); await shifts.reload(); await leave.reload(); } catch (e) { setError(e); } };
  const publish = () => act(async () => { for (const s of drafts) await shiftsApi.updateShift(s.id, { status: 'published' }); });
  const pending = (leave.data || []).filter((l) => l.status === 'pending');
  return (
    <div>
      <PageHeader title="Shifts & leave" subtitle="Plan the week, publish it to the team, and handle time-off requests."
        actions={tab === 'rota' ? (canPlan && <div className="flex gap-2">{drafts.length > 0 && <Button variant="secondary" onClick={publish}>Publish {drafts.length} shift{drafts.length === 1 ? '' : 's'}</Button>}<Button onClick={() => setModal({ kind: 'shift', day: ymd(days[0]) })}>New shift</Button></div>) : <Button onClick={() => setModal({ kind: 'leave' })}>Request time off</Button>} />
      <div className="mb-4 flex gap-1" role="tablist">{[['rota', 'Rota'], ['leave', `Time off${pending.length && canApprove ? ` (${pending.length})` : ''}`]].map(([k, l]) => <button key={k} role="tab" aria-selected={tab === k} className={`rounded-full px-3 py-1 text-sm ${tab === k ? 'bg-slate-900 text-white dark:bg-white dark:text-slate-900' : 'border text-slate-600 dark:border-white/15 dark:text-slate-300'}`} onClick={() => setTab(k)}>{l}</button>)}</div>
      <ErrorText error={error || shifts.error || staff.error} />
      {tab === 'rota' && <>
        <div className="mb-3 flex items-center gap-2 text-sm">
          <Button size="sm" variant="secondary" onClick={() => setWeek(new Date(week.getTime() - 7 * DAY))} aria-label="Previous week">←</Button>
          <span className="font-medium">Week of {date(days[0])}</span>
          <Button size="sm" variant="secondary" onClick={() => setWeek(new Date(week.getTime() + 7 * DAY))} aria-label="Next week">→</Button>
          <Button size="sm" variant="ghost" onClick={() => setWeek(monday(new Date()))}>This week</Button>
          <span className="ml-auto text-slate-500 dark:text-slate-400">{live.length} shift{live.length === 1 ? '' : 's'} · {Math.round(live.reduce((t, s) => t + hours(s), 0) * 10) / 10} h</span>
        </div>
        {shifts.loading || staff.loading ? <Spinner /> : !people.length ? <p className="rounded-2xl border border-dashed p-8 text-center text-sm text-slate-500 dark:text-slate-400">Add staff first (Staff & time), then plan their shifts here.</p> : (
          <div className="overflow-x-auto rounded-2xl border bg-white shadow-sm dark:border-white/10 dark:bg-[#151918]">
            <table className="w-full min-w-[900px] table-fixed text-sm" aria-label="Rota">
              <thead className="border-b text-xs uppercase text-slate-500 dark:text-slate-400"><tr><th className="w-40 px-3 py-2 text-left font-medium">Staff</th>{days.map((d) => <th key={d} className={`px-2 py-2 text-left font-medium ${ymd(d) === ymd(new Date()) ? 'text-[var(--brand)]' : ''}`}>{d.toLocaleDateString([], { weekday: 'short', day: 'numeric' })}</th>)}<th className="w-16 px-2 py-2 text-right font-medium">Hours</th></tr></thead>
              <tbody>{people.map((p) => {
                const mine = live.filter((s) => s.staffId === p.id);
                return (
                  <tr key={p.id} className="border-b align-top last:border-0">
                    <td className="px-3 py-2"><div className="font-medium">{p.name}</div><div className="text-xs text-slate-500 dark:text-slate-400">{p.position || p.role || ''}</div></td>
                    {days.map((d) => {
                      const off = offOn(p.id, d);
                      return (
                        <td key={d} className="px-1.5 py-1.5">
                          <div className="flex min-h-[44px] flex-col gap-1">
                            {off && <span className="rounded-md bg-slate-100 px-1.5 py-1 text-xs text-slate-600 dark:bg-white/10 dark:text-slate-300">Off · {LEAVE_TYPE[off.type]}</span>}
                            {cell(p.id, d).map((s) => (
                              <button key={s.id} type="button" disabled={!canPlan} onClick={() => setModal({ kind: 'shift', shift: s })} aria-label={`Shift ${p.name} ${time(s.startsAt)}`}
                                className={`rounded-md border px-1.5 py-1 text-left text-xs ${s.status === 'published' ? 'border-emerald-300 bg-emerald-50 text-emerald-900 dark:border-emerald-500/40 dark:bg-emerald-500/10 dark:text-emerald-200' : 'border-dashed border-slate-300 bg-white text-slate-700 dark:border-white/20 dark:bg-white/5 dark:text-slate-200'}`}>
                                <div className="font-semibold tabular-nums">{time(s.startsAt)}–{time(s.endsAt)}</div>{s.role && <div className="truncate">{s.role}</div>}
                              </button>))}
                            {canPlan && !off && <button type="button" aria-label={`Add shift ${p.name} ${ymd(d)}`} className="rounded-md px-1.5 py-0.5 text-left text-xs text-slate-500 dark:text-slate-400 hover:bg-slate-50 hover:text-slate-700 dark:hover:bg-white/5 dark:hover:text-slate-200" onClick={() => setModal({ kind: 'shift', day: ymd(d), staffId: p.id })}>+ add</button>}
                          </div>
                        </td>);
                    })}
                    <td className="px-2 py-2 text-right tabular-nums">{Math.round(mine.reduce((t, s) => t + hours(s), 0) * 10) / 10}</td>
                  </tr>);
              })}</tbody>
            </table>
          </div>)}
        <p className="mt-2 text-xs text-slate-500 dark:text-slate-400">Dashed = draft (only managers see it); green = published to the team. Approved time off shows on the day.</p>
      </>}
      {tab === 'leave' && (leave.loading ? <Spinner /> : (
        <div className="rounded-2xl border bg-white p-2 dark:border-white/10 dark:bg-[#151918]">
          <Table rowKey="id" rows={leave.data || []} empty="No time-off requests." columns={[
            { key: 'staff', label: 'Who', render: (l) => nameOf(l.staffId) },
            { key: 'type', label: 'Type', render: (l) => LEAVE_TYPE[l.type] || l.type },
            { key: 'when', label: 'When', render: (l) => `${date(l.startsOn)} – ${date(l.endsOn)}` },
            { key: 'reason', label: 'Reason', render: (l) => l.reason || '' },
            { key: 'status', label: 'Status', render: (l) => <Badge tone={LEAVE_TONE[l.status]}>{l.status}</Badge> },
            { key: 'act', label: '', align: 'right', render: (l) => (canApprove && l.status === 'pending' ? <div className="flex justify-end gap-1"><Button size="sm" variant="secondary" onClick={() => act(() => shiftsApi.decideLeave(l.id, 'rejected'))}>Decline</Button><Button size="sm" onClick={() => act(() => shiftsApi.decideLeave(l.id, 'approved'))}>Approve</Button></div> : null) },
          ]} />
        </div>))}
      {modal?.kind === 'shift' && <ShiftModal shift={modal.shift} staff={people} day={modal.day} staffId={modal.staffId} onClose={() => setModal(null)}
        onSave={async (b) => { if (modal.shift) await shiftsApi.updateShift(modal.shift.id, b); else await shiftsApi.createShift(b); setModal(null); await shifts.reload(); }}
        onCancelShift={async () => { await shiftsApi.updateShift(modal.shift.id, { status: 'cancelled' }); setModal(null); await shifts.reload(); }} />}
      {modal?.kind === 'leave' && <LeaveModal staff={people} canForOthers={canApprove} onClose={() => setModal(null)} onSave={async (b) => { await shiftsApi.requestLeave(b); setModal(null); setTab('leave'); await leave.reload(); }} />}
    </div>
  );
}
