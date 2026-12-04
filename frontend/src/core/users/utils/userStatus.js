/** Sign-in state shown on each user row, most important first. */
export function userStatus(u) {
  if (!u.canSignIn) return { key: 'disabled', label: 'Sign-in off', tone: 'slate' };
  if (u.locked) return { key: 'locked', label: 'Locked', tone: 'red' };
  if (u.mustChangePassword) return { key: 'pending', label: 'Must change password', tone: 'amber' };
  return { key: 'active', label: 'Active', tone: 'green' };
}

/** "Just now", "5 min ago", "3 h ago", "2 days ago", then the date. */
export function lastSeen(d, now = Date.now()) {
  if (!d) return 'Never';
  const mins = Math.floor((now - new Date(d).getTime()) / 60000);
  if (mins < 1) return 'Just now';
  if (mins < 60) return `${mins} min ago`;
  if (mins < 1440) return `${Math.floor(mins / 60)} h ago`;
  if (mins < 10080) { const days = Math.floor(mins / 1440); return `${days} day${days > 1 ? 's' : ''} ago`; }
  return new Date(d).toLocaleDateString();
}

export const initials = (name = '') => name.trim().split(/\s+/).slice(0, 2).map((w) => w[0]?.toUpperCase() || '').join('') || '?';

/** Role badge colours as plain CSS values, so they render even if the Tailwind class scan misses a file. */
const ROLE_TONES = [
  { background: '#e0f2fe', color: '#075985', borderColor: '#7dd3fc' },
  { background: '#fef3c7', color: '#92400e', borderColor: '#fcd34d' },
  { background: '#ede9fe', color: '#5b21b6', borderColor: '#c4b5fd' },
  { background: '#ccfbf1', color: '#115e59', borderColor: '#5eead4' },
  { background: '#ffe4e6', color: '#9f1239', borderColor: '#fda4af' },
  { background: '#e0e7ff', color: '#3730a3', borderColor: '#a5b4fc' },
];
const FIXED = {
  OWNER: { background: '#14392c', color: '#ecfdf5', borderColor: '#14392c' },
  ADMIN: { background: '#d1fae5', color: '#065f46', borderColor: '#6ee7b7' },
};

/** Stable badge colour per role key. */
export function roleTone(key = '') {
  if (FIXED[key]) return FIXED[key];
  let h = 0;
  for (const c of key) h = (h * 31 + c.charCodeAt(0)) % 997;
  return ROLE_TONES[h % ROLE_TONES.length];
}

/** Avatar gradient per user (owner gets the dark sidebar green). */
const AVATARS = [['#059669', '#065f46'], ['#0d9488', '#065f46'], ['#16a34a', '#115e59'], ['#10b981', '#0f766e'], ['#047857', '#14392c']];
export const avatarBg = (u) => {
  const [a, b] = u.isOwner ? ['#1d4d3a', '#0b1c16'] : AVATARS[(u.name?.length || 0) % AVATARS.length];
  return `linear-gradient(135deg, ${a}, ${b})`;
};
