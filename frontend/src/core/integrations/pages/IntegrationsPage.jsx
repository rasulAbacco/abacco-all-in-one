import { useState } from 'react';
import { Link } from 'react-router-dom';
import { useApi } from '../../../shared/hooks/useApi.js';
import { Badge, Button, Card, ErrorText, Input, PageHeader, Spinner } from '../../../shared/ui/index.jsx';
import { integrationsApi } from '../api/integrations.api.js';

const TONE = { connected: 'green', available: 'blue', manual: 'slate', off: 'amber' };
const LABEL = { connected: 'connected', available: 'ready', manual: 'manual', off: 'not set up' };
const LINKS = { marketplaces: '/retail/picking', devices: '/settings' };
const iso = (d) => d.toISOString().slice(0, 10);

/** Integrations: what this business is connected to, and the accounting export. Secrets are never shown here. */
export function IntegrationsPage() {
  const s = useApi(() => integrationsApi.status(), []);
  const [range, setRange] = useState(() => { const d = new Date(); return { from: iso(new Date(d.getFullYear(), d.getMonth(), 1)), to: iso(d) }; });
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState(null);
  const download = async () => { setBusy(true); setError(null); try { await integrationsApi.downloadJournal(range.from, range.to); } catch (e) { setError(e); } finally { setBusy(false); } };
  return (
    <div>
      <PageHeader title="Integrations" subtitle="Payments, storage, messages, marketplaces, hardware and accounting. Keys and passwords live on the server, never on this screen." />
      <ErrorText error={s.error} />
      {s.loading ? <Spinner /> : <div className="grid gap-3 md:grid-cols-2 xl:grid-cols-3">{(s.data || []).map((x) => (
        <section key={x.key} className="rounded-2xl border bg-white p-4 shadow-sm dark:border-white/10 dark:bg-[#151918]" aria-label={x.name}>
          <div className="flex items-start justify-between gap-2"><div><p className="text-xs uppercase tracking-wide text-slate-500 dark:text-slate-400">{x.category}</p><h2 className="font-semibold">{x.name}</h2></div><Badge tone={TONE[x.state]}>{LABEL[x.state] || x.state}</Badge></div>
          <p className="mt-2 text-sm text-slate-600 dark:text-slate-300">{x.detail}</p>
          {LINKS[x.key] && <Link to={LINKS[x.key]} className="mt-2 inline-block text-sm font-medium text-[var(--brand)] hover:underline">Open</Link>}
        </section>))}</div>}
      <Card title="Accounting export" className="mt-4 max-w-2xl">
        <p className="mb-3 text-sm text-slate-600 dark:text-slate-300">One row per day: gross sales, discounts, net sales, tax, tips, refunds, each payment type and expenses. Import into QuickBooks or Xero as a journal, or send to your accountant.</p>
        <div className="flex flex-wrap items-end gap-3">
          <Input label="From" type="date" value={range.from} onChange={(e) => setRange({ ...range, from: e.target.value })} />
          <Input label="To" type="date" value={range.to} onChange={(e) => setRange({ ...range, to: e.target.value })} />
          <Button loading={busy} onClick={download}>Download CSV</Button>
        </div>
        <ErrorText error={error} />
      </Card>
    </div>
  );
}
