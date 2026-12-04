import { useEffect, useRef, useState } from 'react';
import { LuEllipsisVertical, LuEraser, LuHash, LuKeyRound, LuLockOpen, LuLogOut, LuPencil, LuUserCheck, LuUserX } from 'react-icons/lu';

const cx = (...c) => c.filter(Boolean).join(' ');

/** Per-user actions in a small popover menu (closes on outside click or Escape). */
export function UserActionsMenu({ user, onAction, busy }) {
  const [open, setOpen] = useState(false);
  const ref = useRef(null);
  useEffect(() => {
    if (!open) return undefined;
    const close = (e) => { if (e.type === 'keydown' ? e.key === 'Escape' : !ref.current?.contains(e.target)) setOpen(false); };
    document.addEventListener('mousedown', close);
    document.addEventListener('keydown', close);
    return () => { document.removeEventListener('mousedown', close); document.removeEventListener('keydown', close); };
  }, [open]);

  const items = [
    { key: 'edit', label: 'Edit details & role', icon: LuPencil },
    { key: 'password', label: 'Reset password', icon: LuKeyRound },
    { key: 'pin', label: user.hasPin ? 'Change POS PIN' : 'Set POS PIN', icon: LuHash },
    user.hasPin && { key: 'removePin', label: 'Remove POS PIN', icon: LuEraser },
    user.locked && { key: 'unlock', label: 'Unlock account', icon: LuLockOpen },
    user.canSignIn && { key: 'signOut', label: 'Sign out everywhere', icon: LuLogOut },
    'divider',
    user.canSignIn ? { key: 'disable', label: 'Disable sign-in', icon: LuUserX, danger: true } : { key: 'enable', label: 'Enable sign-in', icon: LuUserCheck },
  ].filter(Boolean);

  return (
    <div ref={ref} className="relative">
      <button type="button" aria-haspopup="menu" aria-expanded={open} aria-label={`Actions for ${user.name}`} disabled={busy} onClick={() => setOpen((o) => !o)}
        className={cx('grid h-8 w-8 place-items-center rounded-lg text-slate-500 dark:text-slate-400 transition hover:bg-slate-100 dark:hover:bg-white/10 hover:text-slate-900 dark:hover:text-slate-100 disabled:opacity-50', open && 'bg-slate-100 dark:bg-white/5 text-slate-900 dark:text-slate-100')}>
        <LuEllipsisVertical className="h-4 w-4" aria-hidden />
      </button>
      {open && (
        <div role="menu" className="absolute right-0 top-9 z-30 w-56 overflow-hidden rounded-xl border border-slate-200 dark:border-white/10 bg-white dark:bg-[#151918] py-1 shadow-xl shadow-slate-900/10">
          {items.map((it, i) => (it === 'divider' ? <div key={`d${i}`} className="my-1 h-px bg-slate-100 dark:bg-white/5" /> : (
            <button key={it.key} type="button" role="menuitem" onClick={() => { setOpen(false); onAction(it.key); }}
              className={cx('flex w-full items-center gap-2.5 px-3 py-2 text-left text-[13px] font-medium', it.danger ? 'text-red-600 dark:text-red-400 hover:bg-red-50 dark:hover:bg-red-500/10' : 'text-slate-700 dark:text-slate-200 hover:bg-emerald-50 dark:hover:bg-emerald-500/10 hover:text-emerald-900 dark:hover:text-emerald-300')}>
              <it.icon className={cx('h-4 w-4', it.danger ? 'text-red-500' : 'text-emerald-700/70')} aria-hidden />{it.label}
            </button>
          )))}
        </div>
      )}
    </div>
  );
}
