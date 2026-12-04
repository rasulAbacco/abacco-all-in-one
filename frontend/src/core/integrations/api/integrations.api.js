import { api, request } from '../../../shared/api/client.js';

export const integrationsApi = {
  status: async () => (await api.get('/integrations')).data,
  /** Downloads the accounting CSV (the request carries the session, so a plain link would not work). */
  async downloadJournal(from, to) {
    const res = await request('GET', '/integrations/accounting-export', { query: { from, to }, raw: true });
    if (!res.ok) { const j = await res.json().catch(() => null); throw new Error(j?.error?.message || 'Export failed'); }
    const url = URL.createObjectURL(await res.blob());
    const a = Object.assign(document.createElement('a'), { href: url, download: `sales-journal-${from}-to-${to}.csv` });
    document.body.appendChild(a); a.click(); a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  },
};
