import { avatarBg, initials, roleTone, userStatus } from '../utils/userStatus.js';

const cx = (...c) => c.filter(Boolean).join(' ');

/** Colours are inline styles so the row always renders correctly, whatever the CSS build picked up. */
export function UserAvatar({ user, size = 'md' }) {
  return (
    <span aria-hidden style={{ background: avatarBg(user), color: '#fff', filter: user.canSignIn ? undefined : 'grayscale(1)', opacity: user.canSignIn ? 1 : 0.6 }}
      className={cx('grid shrink-0 place-items-center rounded-xl font-semibold shadow-sm', size === 'lg' ? 'h-12 w-12 text-base' : 'h-10 w-10 text-sm')}>
      {initials(user.name)}
    </span>
  );
}

export function RoleBadge({ role }) {
  if (!role) return null;
  return <span style={{ ...roleTone(role.key), borderWidth: 1, borderStyle: 'solid' }} className="inline-flex items-center whitespace-nowrap rounded-lg px-2 py-0.5 text-[12px] font-semibold">{role.name}</span>;
}

const PILL = {
  green: { background: '#ecfdf5', color: '#047857', borderColor: '#a7f3d0', dot: '#10b981' },
  amber: { background: '#fffbeb', color: '#92400e', borderColor: '#fde68a', dot: '#f59e0b' },
  red: { background: '#fef2f2', color: '#b91c1c', borderColor: '#fecaca', dot: '#ef4444' },
  slate: { background: '#f1f5f9', color: '#475569', borderColor: '#cbd5e1', dot: '#94a3b8' },
};

export function StatusPill({ user }) {
  const s = userStatus(user);
  const { dot, ...style } = PILL[s.tone];
  return (
    <span data-testid="user-status" style={{ ...style, borderWidth: 1, borderStyle: 'solid' }} className="inline-flex items-center gap-1.5 whitespace-nowrap rounded-full px-2.5 py-0.5 text-[12px] font-medium">
      <span className="h-1.5 w-1.5 rounded-full" style={{ background: dot }} />{s.label}
    </span>
  );
}

/** On/off switch for sign-in. */
export function SignInSwitch({ checked, disabled, onChange, label }) {
  return (
    <button type="button" role="switch" aria-checked={checked} aria-label={label} title={checked ? 'Sign-in on' : 'Sign-in off'} disabled={disabled} onClick={() => onChange(!checked)}
      style={{ background: checked ? '#059669' : '#cbd5e1' }}
      className="relative inline-flex h-5 w-9 shrink-0 items-center rounded-full transition-colors disabled:cursor-not-allowed disabled:opacity-50">
      <span className={cx('inline-block h-4 w-4 rounded-full bg-white dark:bg-[#151918] shadow transition-transform', checked ? 'translate-x-[18px]' : 'translate-x-0.5')} />
    </button>
  );
}
