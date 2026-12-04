/** Labels and colours of purchase order statuses (server status → what staff see). */
export const PO_STATUS = {
  draft: { label: 'Draft', badge: 'bg-slate-100 dark:bg-white/5 text-slate-700 dark:text-slate-200', bar: '#94A3B8' },
  submitted: { label: 'Awaiting approval', badge: 'bg-amber-100 dark:bg-amber-500/15 text-amber-800 dark:text-amber-300', bar: '#F59E0B' },
  approved: { label: 'Approved', badge: 'bg-sky-100 dark:bg-sky-500/15 text-sky-800 dark:text-sky-300', bar: '#0EA5E9' },
  ordered: { label: 'Sent', badge: 'bg-indigo-100 dark:bg-indigo-500/15 text-indigo-800 dark:text-indigo-300', bar: '#6366F1' },
  partial: { label: 'Part received', badge: 'bg-orange-100 dark:bg-orange-500/15 text-orange-800 dark:text-orange-300', bar: '#F97316' },
  received: { label: 'Received', badge: 'bg-emerald-100 dark:bg-emerald-500/15 text-emerald-800 dark:text-emerald-300', bar: '#10B981' },
  closed: { label: 'Closed', badge: 'bg-slate-200 dark:bg-white/10 text-slate-800 dark:text-slate-100', bar: '#14532D' },
  cancelled: { label: 'Cancelled', badge: 'bg-red-100 dark:bg-red-500/15 text-red-700 dark:text-red-300', bar: '#EF4444' },
};
export const statusOf = (s) => PO_STATUS[s] || { label: s, badge: 'bg-slate-100 dark:bg-white/5 text-slate-700 dark:text-slate-200', bar: '#94A3B8' };

/** Filter chips on the purchase order list: label → statuses (comma list sent to the API). */
export const PO_FILTERS = [
  { key: '', label: 'All' },
  { key: 'draft,submitted', label: 'Drafts' },
  { key: 'approved,ordered,partial', label: 'To receive' },
  { key: 'received,closed', label: 'Done' },
  { key: 'cancelled', label: 'Cancelled' },
];
