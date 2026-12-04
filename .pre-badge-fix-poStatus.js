/** Labels and colours of purchase order statuses (server status → what staff see). */
export const PO_STATUS = {
  draft: { label: 'Draft', badge: 'bg-slate-100 text-slate-700', bar: '#94A3B8' },
  submitted: { label: 'Awaiting approval', badge: 'bg-amber-100 text-amber-800', bar: '#F59E0B' },
  approved: { label: 'Approved', badge: 'bg-sky-100 text-sky-800', bar: '#0EA5E9' },
  ordered: { label: 'Sent', badge: 'bg-indigo-100 text-indigo-800', bar: '#6366F1' },
  partial: { label: 'Part received', badge: 'bg-orange-100 text-orange-800', bar: '#F97316' },
  received: { label: 'Received', badge: 'bg-emerald-100 text-emerald-800', bar: '#10B981' },
  closed: { label: 'Closed', badge: 'bg-emerald-900/10 text-emerald-900', bar: '#14532D' },
  cancelled: { label: 'Cancelled', badge: 'bg-red-100 text-red-700', bar: '#EF4444' },
};
export const statusOf = (s) => PO_STATUS[s] || { label: s, badge: 'bg-slate-100 text-slate-700', bar: '#94A3B8' };

/** Filter chips on the purchase order list: label → statuses (comma list sent to the API). */
export const PO_FILTERS = [
  { key: '', label: 'All' },
  { key: 'draft,submitted', label: 'Drafts' },
  { key: 'approved,ordered,partial', label: 'To receive' },
  { key: 'received,closed', label: 'Done' },
  { key: 'cancelled', label: 'Cancelled' },
];
