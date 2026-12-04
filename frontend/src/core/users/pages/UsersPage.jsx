import { useEffect, useState } from 'react';
import { LuCircleCheck, LuHash, LuSearch, LuShieldCheck, LuUserPlus, LuUsers, LuUserX } from 'react-icons/lu';
import { useAuth } from '../../../shared/auth/AuthContext.jsx';
import { Button, ErrorText, PageHeader, Spinner } from '../../../shared/ui/index.jsx';
import { usersApi } from '../api/users.api.js';
import { useRoles, useUserMutation, useUsers } from '../hooks/useUsers.js';
import { UsersTable } from '../components/UsersTable.jsx';
import { UserFormModal } from '../components/UserFormModal.jsx';
import { ConfirmModal, PinModal, ResetPasswordModal } from '../components/SecretModals.jsx';

const cx = (...c) => c.filter(Boolean).join(' ');

/** What each confirm-style action does and says. */
const CONFIRM = {
  disable: { title: (u) => `Disable sign-in for ${u.name}?`, body: (u) => `${u.name} is signed out now and cannot sign in or use a POS PIN until you turn sign-in back on. Their sales and records are kept.`, label: 'Disable sign-in', danger: true, done: (u) => `${u.name} can no longer sign in.` },
  signOut: { title: (u) => `Sign ${u.name} out everywhere?`, body: () => 'Every open session on every device ends. They can sign in again with their password.', label: 'Sign out everywhere', done: (u) => `${u.name} was signed out on all devices.` },
  removePin: { title: (u) => `Remove the POS PIN for ${u.name}?`, body: () => 'They will not be able to switch in on the till with a PIN until a new one is set.', label: 'Remove PIN', danger: true, done: (u) => `POS PIN removed for ${u.name}.` },
};

/** Users & roles: who can sign in to this business, their role, POS PIN and access, with per-user actions. */
export function UsersPage() {
  const { can, user: me, ent } = useAuth();
  const canManage = can('users.user.manage');
  const list = useUsers();
  const roles = useRoles();
  const [q, setQ] = useState('');
  const [roleFilter, setRoleFilter] = useState('');
  const [show, setShow] = useState('');
  const [dialog, setDialog] = useState(null);
  const [notice, setNotice] = useState(null);
  const [actionError, setActionError] = useState(null);

  useEffect(() => { if (!notice) return undefined; const t = setTimeout(() => setNotice(null), 4000); return () => clearTimeout(t); }, [notice]);

  const finish = (msg) => () => { setDialog(null); setActionError(null); setNotice(msg); };
  const save = useUserMutation((b) => (dialog?.user ? usersApi.update({ id: dialog.user.id, ...b }) : usersApi.create(b)), { onSuccess: (r) => finish(dialog?.user ? `${r.name} was updated.` : `${r.name} was added.`)() });
  const status = useUserMutation(usersApi.setStatus, { onError: setActionError });
  const password = useUserMutation(usersApi.resetPassword, { onSuccess: (r) => finish(`Password reset for ${r.name}. Share the new password with them privately.`)() });
  const pin = useUserMutation(usersApi.update, { onSuccess: (r) => finish(`POS PIN saved for ${r.name}.`)() });
  const unlock = useUserMutation(usersApi.unlock, { onError: setActionError, onSuccess: (r) => setNotice(`${r.name} is unlocked and can sign in again.`) });
  const signOut = useUserMutation(usersApi.signOut);
  const removePin = useUserMutation((id) => usersApi.update({ id, pin: null }));

  const rows = list.data || [];
  const needle = q.trim().toLowerCase();
  const visible = rows.filter((u) => (!roleFilter || u.role?.id === roleFilter)
    && (show === '' || (show === 'active' ? u.canSignIn : !u.canSignIn))
    && (!needle || [u.name, u.email, u.phone, u.role?.name].some((v) => v && v.toLowerCase().includes(needle))));
  const stats = { total: rows.length, active: rows.filter((u) => u.canSignIn).length, off: rows.filter((u) => !u.canSignIn).length, pins: rows.filter((u) => u.hasPin).length };
  const roleOptions = (roles.data || []).filter((r) => rows.some((u) => u.role?.id === r.id));

  function onAction(key, u) {
    setActionError(null);
    if (key === 'enable') status.mutate({ id: u.id, isActive: true }, { onSuccess: () => setNotice(`${u.name} can sign in again.`) });
    else if (key === 'unlock') unlock.mutate(u.id);
    else setDialog({ kind: key, user: u });
  }

  const confirmMut = { disable: status, signOut, removePin }[dialog?.kind];
  const runConfirm = () => {
    const u = dialog.user; const c = CONFIRM[dialog.kind];
    const vars = dialog.kind === 'disable' ? { id: u.id, isActive: false } : u.id;
    confirmMut.mutate(vars, { onSuccess: finish(c.done(u)) });
  };
  const busyId = status.isPending ? status.variables?.id : unlock.isPending ? unlock.variables : null;

  if (list.isLoading) return <div className="grid h-64 place-items-center"><Spinner /></div>;
  return (
    <div>
      <PageHeader title="Users & roles" subtitle={`People who can sign in to ${ent?.businessName || 'this business'}: their role, POS PIN and access.`}
        actions={canManage && <Button onClick={() => setDialog({ kind: 'form' })}><LuUserPlus className="h-4 w-4" aria-hidden />Add user</Button>} />

      {notice && <div role="status" className="mb-3 flex items-center gap-2 rounded-xl bg-emerald-50 dark:bg-emerald-500/10 px-3 py-2 text-sm font-medium text-emerald-800 dark:text-emerald-300 ring-1 ring-emerald-600/20"><LuCircleCheck className="h-4 w-4" aria-hidden />{notice}</div>}
      <div className="mb-3"><ErrorText error={list.error || (!dialog && actionError)} /></div>

      <div className="mb-4 grid grid-cols-2 gap-3 lg:grid-cols-4">
        <StatTile icon={LuUsers} label="Users" value={stats.total} />
        <StatTile icon={LuShieldCheck} label="Can sign in" value={stats.active} tone="green" />
        <StatTile icon={LuUserX} label="Sign-in off" value={stats.off} tone={stats.off ? 'slate' : 'muted'} />
        <StatTile icon={LuHash} label="With POS PIN" value={stats.pins} />
      </div>

      <div className="mb-3 flex flex-wrap items-center gap-2 rounded-2xl border border-slate-200 dark:border-white/10 bg-white dark:bg-[#151918] p-2.5 shadow-sm">
        <label className="relative min-w-[220px] flex-1">
          <span className="sr-only">Search users</span>
          <LuSearch aria-hidden className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
          <input type="search" value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search by name, email, phone or role" className="h-10 w-full rounded-xl border border-slate-200 dark:border-white/10 bg-slate-50 dark:bg-white/[0.03] pl-9 pr-3 text-[13px] outline-none focus:border-emerald-600 focus:bg-white dark:focus:bg-[#151918] focus:ring-2 focus:ring-emerald-600/20" />
        </label>
        <select aria-label="Filter by role" value={roleFilter} onChange={(e) => setRoleFilter(e.target.value)} className="h-10 rounded-xl border border-slate-200 dark:border-white/10 bg-slate-50 dark:bg-white/[0.03] px-3 text-[13px] outline-none focus:border-emerald-600">
          <option value="">All roles</option>
          {roleOptions.map((r) => <option key={r.id} value={r.id}>{r.name}</option>)}
        </select>
        <div className="flex gap-1 rounded-xl bg-slate-100 dark:bg-white/5 p-1">
          {[['', 'All'], ['active', 'Active'], ['off', 'Sign-in off']].map(([v, l]) => (
            <button key={l} type="button" aria-pressed={show === v} onClick={() => setShow(v)} className={cx('rounded-lg px-3 py-1.5 text-[13px] font-medium', show === v ? 'bg-white dark:bg-[#151918] text-slate-900 dark:text-slate-100 shadow-sm' : 'text-slate-500 dark:text-slate-400 hover:text-slate-800 dark:hover:text-slate-100')}>{l}</button>
          ))}
        </div>
      </div>

      {!visible.length ? (
        <div className="rounded-2xl border border-dashed border-slate-300 dark:border-white/15 bg-white dark:bg-[#151918] p-10 text-center text-sm text-slate-500 dark:text-slate-400">{rows.length ? 'No users match.' : 'No users yet. Add the people who work here.'}</div>
      ) : (
        <UsersTable users={visible} meId={me?.id} canManage={canManage} busyId={busyId} onAction={onAction} />
      )}
      <p className="mt-3 text-xs text-slate-500 dark:text-slate-400">The Super Admin and your own account are protected here. Change your own password and PIN from your profile menu.</p>

      {dialog?.kind === 'form' && <UserFormModal roles={roles.data || []} busy={save.isPending} error={save.error} onClose={() => setDialog(null)} onSave={(b) => save.mutate(b)} />}
      {dialog?.kind === 'edit' && <UserFormModal user={dialog.user} roles={roles.data || []} busy={save.isPending} error={save.error} onClose={() => { save.reset(); setDialog(null); }}
        onSave={(b) => (Object.keys(b).length ? save.mutate(b) : setDialog(null))} />}
      {dialog?.kind === 'password' && <ResetPasswordModal user={dialog.user} busy={password.isPending} error={password.error} onClose={() => { password.reset(); setDialog(null); }} onSave={(b) => password.mutate({ id: dialog.user.id, ...b })} />}
      {dialog?.kind === 'pin' && <PinModal user={dialog.user} busy={pin.isPending} error={pin.error} onClose={() => { pin.reset(); setDialog(null); }} onSave={(p) => pin.mutate({ id: dialog.user.id, pin: p })} />}
      {CONFIRM[dialog?.kind] && (
        <ConfirmModal title={CONFIRM[dialog.kind].title(dialog.user)} body={CONFIRM[dialog.kind].body(dialog.user)} confirmLabel={CONFIRM[dialog.kind].label} danger={CONFIRM[dialog.kind].danger}
          busy={confirmMut.isPending} error={confirmMut.error} onClose={() => { confirmMut.reset(); setDialog(null); }} onConfirm={runConfirm} />
      )}
    </div>
  );
}

const TONES = { green: { background: '#059669', color: '#fff' }, slate: { background: '#334155', color: '#fff' }, muted: { background: '#f1f5f9', color: '#64748b' }, default: { background: '#ecfdf5', color: '#047857' } };
function StatTile({ icon: I, label, value, tone = 'default' }) {
  return (
    <div className="flex items-center gap-3 rounded-2xl border border-slate-200 dark:border-white/10 bg-white dark:bg-[#151918] p-4 shadow-sm">
      <span style={TONES[tone]} className="grid h-10 w-10 shrink-0 place-items-center rounded-xl"><I className="h-5 w-5" aria-hidden /></span>
      <div><div className="text-[11px] font-medium uppercase tracking-wide text-slate-500 dark:text-slate-400">{label}</div><div className="text-2xl font-semibold tabular-nums text-slate-900 dark:text-slate-100">{value}</div></div>
    </div>
  );
}
