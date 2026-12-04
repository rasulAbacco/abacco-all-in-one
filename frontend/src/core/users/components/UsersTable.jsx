import { LuClock, LuCrown, LuHash, LuLock, LuMail, LuPhone } from 'react-icons/lu';
import { lastSeen } from '../utils/userStatus.js';
import { RoleBadge, SignInSwitch, StatusPill, UserAvatar } from './UserBits.jsx';
import { UserActionsMenu } from './UserActionsMenu.jsx';

const cx = (...c) => c.filter(Boolean).join(' ');

/** Users of the business: identity, role, sign-in state, POS PIN, last sign-in, and actions. Owner and self are protected. */
export function UsersTable({ users, meId, canManage, busyId, onAction }) {
  return (
    <div className="overflow-hidden rounded-2xl border border-slate-200 dark:border-white/10 bg-white dark:bg-[#151918] shadow-sm">
      <div className="overflow-x-auto">
        <table className="w-full min-w-[860px] text-left text-sm">
          <thead>
            <tr style={{ background: 'linear-gradient(90deg, #0f2a21, #14392c 55%, #1d4d3a)', color: '#d1fae5' }} className="whitespace-nowrap text-[11px] font-semibold uppercase tracking-wider">
              <th className="px-4 py-3">User</th>
              <th className="px-4 py-3">Role</th>
              <th className="px-4 py-3">Status</th>
              <th className="px-4 py-3">POS PIN</th>
              <th className="px-4 py-3">Last sign-in</th>
              <th className="px-4 py-3 text-right">Sign-in</th>
              <th className="w-12 px-2 py-3"><span className="sr-only">Actions</span></th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100 dark:divide-white/10">
            {users.map((u) => {
              const isMe = u.id === meId;
              const protectedRow = u.isOwner || isMe;
              const busy = busyId === u.id;
              return (
                <tr key={u.id} data-testid="user-row" className={cx('group transition-colors hover:bg-emerald-50/40 dark:hover:bg-emerald-500/10', !u.canSignIn && 'bg-slate-50/60 dark:bg-white/[0.03]')}>
                  <td className="px-4 py-3">
                    <div className="flex min-w-0 items-center gap-3">
                      <UserAvatar user={u} />
                      <div className="min-w-0">
                        <div className="flex items-center gap-1.5">
                          <span className={cx('truncate font-semibold', u.canSignIn ? 'text-slate-900 dark:text-slate-100' : 'text-slate-500 dark:text-slate-400')}>{u.name}</span>
                          {u.isOwner && <LuCrown className="h-3.5 w-3.5 shrink-0 text-amber-500" aria-label="Super Admin" />}
                          {isMe && <span className="rounded-md bg-emerald-100 dark:bg-emerald-500/15 px-1.5 py-px text-[10px] font-semibold uppercase text-emerald-800 dark:text-emerald-300">You</span>}
                        </div>
                        <div className="flex flex-wrap items-center gap-x-3 text-[12px] text-slate-500 dark:text-slate-400">
                          <span className="inline-flex min-w-0 items-center gap-1"><LuMail className="h-3 w-3 shrink-0" aria-hidden /><span className="truncate">{u.email}</span></span>
                          {u.phone && <span className="inline-flex items-center gap-1"><LuPhone className="h-3 w-3" aria-hidden />{u.phone}</span>}
                        </div>
                      </div>
                    </div>
                  </td>
                  <td className="px-4 py-3"><RoleBadge role={u.role} /></td>
                  <td className="px-4 py-3"><StatusPill user={u} /></td>
                  <td className="px-4 py-3">
                    {u.hasPin
                      ? <span className="inline-flex items-center gap-1 text-[12px] font-medium text-emerald-700 dark:text-emerald-300"><LuHash className="h-3.5 w-3.5" aria-hidden />Set</span>
                      : <span className="text-[12px] text-slate-400">Not set</span>}
                  </td>
                  <td className="whitespace-nowrap px-4 py-3 text-[12px] text-slate-500 dark:text-slate-400"><span className="inline-flex items-center gap-1"><LuClock className="h-3 w-3" aria-hidden />{lastSeen(u.lastLoginAt)}</span></td>
                  <td className="px-4 py-3 text-right">
                    {protectedRow
                      ? <span title={u.isOwner ? 'The Super Admin is protected' : 'You cannot change your own access'} className="inline-flex items-center gap-1 rounded-lg bg-slate-100 dark:bg-white/5 px-2 py-1 text-[11px] font-medium text-slate-500 dark:text-slate-400"><LuLock className="h-3 w-3" aria-hidden />Protected</span>
                      : <div className="flex justify-end"><SignInSwitch checked={u.canSignIn} disabled={!canManage || busy} label={`${u.name} can sign in`} onChange={(on) => onAction(on ? 'enable' : 'disable', u)} /></div>}
                  </td>
                  <td className="px-2 py-3 text-right">
                    {!protectedRow && canManage && <UserActionsMenu user={u} busy={busy} onAction={(key) => onAction(key, u)} />}
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
    </div>
  );
}
