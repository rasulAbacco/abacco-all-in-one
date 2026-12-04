import { statusOf } from '../utils/poStatus.js';

export function PoStatusBadge({ status, className = '' }) {
  const s = statusOf(status);
  return <span className={`inline-flex items-center rounded-full px-2 py-0.5 text-[11px] font-semibold ${s.badge} ${className}`}>{s.label}</span>;
}
