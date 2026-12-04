import { useEffect, useState } from 'react';
import { api } from '../../shared/api/client.js';
import { useAuth } from '../../shared/auth/AuthContext.jsx';
import { useApi } from '../../shared/hooks/useApi.js';
import { useBusinessEvents } from '../../shared/hooks/useSocket.js';
import { minutesSince, money, qty as fmtQty } from '../../shared/utils/format.js';
import { Badge, Button, ErrorText, Input, Modal, PageHeader, Select, Spinner, Table } from '../../shared/ui/index.jsx';
import { ScanInput } from '../../shared/components/ScanInput.jsx';

const PROVIDERS = { instacart: 'Instacart', doordash: 'DoorDash', ubereats: 'Uber Eats', web: 'Own web shop', other: 'Other', pos: 'Click & collect' };
// Webhooks are served by the API host (same origin when the API sits behind the web app's domain).
const API_ORIGIN = (() => { try { return import.meta.env.VITE_API_URL ? new URL(import.meta.env.VITE_API_URL, window.location.origin).origin : window.location.origin; } catch { return window.location.origin; } })();
const STATUS = { pending: ['To pick', 'amber'], picking: ['Picking', 'blue'], completed: ['Ready to hand over', 'green'] };

/** Online orders (delivery marketplaces, own web shop, click & collect): pick by scanning, then hand over. */
export function Picking() {
  const { ent, can } = useAuth();
  const cur = ent.currency;
  const [tab, setTab] = useState('picks');
  const picks = useApi(() => api.get('/retail/picking').then((r) => r.data), []);
  // New marketplace orders show up on their own: realtime event, a 30 s fallback poll, and a refresh when the tab opens.
  useBusinessEvents(() => picks.reload(), ['marketplace.', 'picking.']);
  useEffect(() => { if (tab !== 'picks') return undefined; picks.reload(); const t = setInterval(() => picks.reload(), 30000); return () => clearInterval(t); }, [tab]); // eslint-disable-line react-hooks/exhaustive-deps
  const [open, setOpen] = useState(null);
  const [notice, setNotice] = useState(null);
  const canChannels = can('settings.business.manage');
  return (
    <div>
      <PageHeader title="Online orders" subtitle="Orders from delivery marketplaces and your web shop arrive here with a pick list. Scan items as you pick, then hand the order over." />
      <div className="mb-4 flex gap-1" role="tablist">{[['picks', 'Pick lists'], ...(canChannels ? [['channels', 'Channels']] : [])].map(([k, l]) => <button key={k} role="tab" aria-selected={tab === k} className={`rounded-full px-3 py-1 text-sm ${tab === k ? 'bg-slate-900 text-white dark:bg-white dark:text-slate-900' : 'border bg-white dark:bg-[#151918]'}`} onClick={() => setTab(k)}>{l}</button>)}</div>
      {notice && <p role="status" className="mb-3 rounded-xl bg-emerald-50 px-3 py-2 text-sm text-emerald-900 dark:bg-emerald-500/10 dark:text-emerald-200">{notice}</p>}
      {tab === 'picks' && <>
        <ErrorText error={picks.error} />
        {picks.loading ? <Spinner /> : !(picks.data || []).length ? <div className="rounded-2xl border border-dashed p-10 text-center text-sm text-slate-500 dark:text-slate-400">No online orders waiting. New marketplace orders appear here as soon as they arrive.</div> : (
          <div className="grid gap-3 md:grid-cols-2 xl:grid-cols-3">{picks.data.map((p) => {
            const [label, tone] = STATUS[p.status] || [p.status, 'slate'];
            const done = p.lines.filter((l) => l.status !== 'pending').length;
            return (
              <button key={p.id} type="button" className="rounded-2xl border bg-white p-4 text-left shadow-sm hover:border-[var(--brand)] dark:bg-[#151918]" onClick={() => setOpen(p.id)} aria-label={`Open pick list ${p.order?.number}`}>
                <div className="flex items-center justify-between"><span className="font-mono font-semibold">{p.order?.number}</span><Badge tone={tone}>{label}</Badge></div>
                <div className="mt-1 text-sm">{PROVIDERS[p.order?.channel] || p.order?.channel} · {p.order?.customerName}</div>
                <div className="mt-1 text-xs text-slate-500 dark:text-slate-400">{done}/{p.lines.length} lines picked · {money(p.order?.totalCents, cur)} · {minutesSince(p.createdAt)} min ago</div>
                {p.order?.notes && <div className="mt-1 truncate text-xs text-slate-600 dark:text-slate-300">{p.order.notes}</div>}
              </button>);
          })}</div>)}
      </>}
      {tab === 'channels' && <Channels />}
      {open && <PickModal id={open} picks={picks.data || []} onClose={() => { setOpen(null); picks.reload(); }} onHandedOver={(r, p) => { setOpen(null); picks.reload(); setNotice(`${p.order?.number} handed over: ${money(r.totalCents, cur)}${r.settledBy ? `, paid by ${PROVIDERS[r.settledBy] || r.settledBy}` : '. The customer pays at the till (Held bills).'}`); }} />}
    </div>
  );
}

function PickModal({ id, picks, onClose, onHandedOver }) {
  const [p, setP] = useState(() => picks.find((x) => x.id === id));
  const [error, setError] = useState(null);
  const [busy, setBusy] = useState(false);
  if (!p) return null;
  const locked = p.status === 'completed';
  const pick = async (l, pickedQty, substitute = l.substitute) => {
    setError(null);
    try { const r = await api.post(`/retail/picking/${p.id}/pick`, { orderLineId: l.orderLineId, pickedQty: Math.max(0, pickedQty), ...(substitute ? { substitute } : {}) }); setP((x) => ({ ...x, ...r.data })); } catch (e) { setError(e); }
  };
  const onScan = (hit) => {
    const l = p.lines.find((x) => x.productId === hit.product.id && x.pickedQty < x.quantity) || p.lines.find((x) => x.productId === hit.product.id);
    if (!l) return false;
    pick(l, Math.min(l.quantity, l.pickedQty + hit.quantity));
    return true;
  };
  const finish = async () => { setBusy(true); setError(null); try { const r = await api.post(`/retail/picking/${p.id}/complete`, {}); setP((x) => ({ ...x, ...r.data })); } catch (e) { setError(e); } finally { setBusy(false); } };
  const handover = async () => { setBusy(true); setError(null); try { const r = await api.post(`/retail/picking/${p.id}/handover`, {}); onHandedOver(r.data, p); } catch (e) { setError(e); setBusy(false); } };
  const short = p.lines.filter((l) => l.pickedQty < l.quantity);
  return (
    <Modal open wide title={`Pick ${p.order?.number}`} onClose={onClose}
      footer={<><Button variant="secondary" onClick={onClose}>Close</Button>{locked ? <Button loading={busy} onClick={handover}>Hand over</Button> : <Button loading={busy} onClick={finish}>Finish picking</Button>}</>}>
      <p className="mb-2 text-sm text-slate-600 dark:text-slate-300">{PROVIDERS[p.order?.channel] || p.order?.channel} · {p.order?.customerName}{p.order?.customerPhone ? ` · ${p.order.customerPhone}` : ''}{p.order?.notes ? ` · ${p.order.notes}` : ''}</p>
      {!locked && <ScanInput label="Scan each item as you pick it" onFound={onScan} />}
      <table className="mt-3 w-full text-sm" aria-label="Pick list">
        <thead className="border-b text-xs uppercase text-slate-500 dark:text-slate-400"><tr><th className="py-2 text-left font-medium">Item</th><th className="py-2 text-right font-medium">Wanted</th><th className="py-2 text-center font-medium">Picked</th><th className="py-2 pl-2 text-left font-medium">Substitute</th></tr></thead>
        <tbody>{p.lines.map((l) => (
          <tr key={l.orderLineId} className={`border-b last:border-0 ${l.pickedQty >= l.quantity ? 'text-slate-500 dark:text-slate-400' : ''}`}>
            <td className="py-1.5">{l.name}{l.pickedQty >= l.quantity && <span className="ml-1.5 text-xs text-green-700 dark:text-green-400">✓</span>}</td>
            <td className="py-1.5 text-right tabular-nums">{fmtQty(l.quantity)}</td>
            <td className="py-1.5"><div className="flex items-center justify-center gap-1">
              {!locked && <button type="button" aria-label={`One less ${l.name}`} className="grid h-7 w-7 place-items-center rounded-lg border" onClick={() => pick(l, l.pickedQty - 1)}>−</button>}
              <span className="w-8 text-center tabular-nums" aria-label={`Picked ${l.name}`}>{fmtQty(l.pickedQty)}</span>
              {!locked && <button type="button" aria-label={`One more ${l.name}`} className="grid h-7 w-7 place-items-center rounded-lg border" onClick={() => pick(l, Math.min(l.quantity, l.pickedQty + 1))}>+</button>}
            </div></td>
            <td className="py-1.5 pl-2">{locked ? (l.substitute || '') : <input aria-label={`Substitute for ${l.name}`} className="w-full rounded-lg border px-2 py-1 dark:bg-white/5" defaultValue={l.substitute || ''} placeholder="Note a swap" onBlur={(e) => e.target.value !== (l.substitute || '') && pick(l, l.pickedQty, e.target.value)} />}</td>
          </tr>))}</tbody>
      </table>
      {short.length > 0 && <p className="mt-2 text-sm text-amber-800 dark:text-amber-300">{short.length} item{short.length === 1 ? '' : 's'} short: {locked ? 'they come off the bill when you hand over.' : 'finish picking to take them off the bill.'}</p>}
      <ErrorText error={error} />
    </Modal>
  );
}

function Channels() {
  const list = useApi(() => api.get('/retail/marketplace').then((r) => r.data), []);
  const [form, setForm] = useState(null);
  const [secret, setSecret] = useState(null);
  const [error, setError] = useState(null);
  const act = async (fn) => { setError(null); try { const r = await fn(); if (r?.data?.secret) setSecret(r.data); list.reload(); } catch (e) { setError(e); } };
  return (
    <div>
      <div className="mb-3 flex items-center justify-between gap-3">
        <p className="text-sm text-slate-600 dark:text-slate-300">Each channel gets its own web address and signing secret. Give both to the marketplace (or your integration partner); orders sent there arrive here with a pick list.</p>
        <Button onClick={() => setForm({ provider: 'instacart', name: 'Instacart', commission: '' })}>Connect a channel</Button>
      </div>
      <ErrorText error={error || list.error} />
      {list.loading ? <Spinner /> : (
        <div className="rounded-2xl border bg-white p-2 dark:bg-[#151918]">
          <Table rows={list.data || []} empty="No channels yet." columns={[
            { key: 'name', label: 'Channel', render: (c) => <div><div className="font-medium">{c.name}</div><div className="text-xs text-slate-500 dark:text-slate-400">{c.providerName}{Number(c.commissionRate) ? ` · ${Number(c.commissionRate)}% commission` : ''}</div></div> },
            { key: 'url', label: 'Order web address', render: (c) => <code className="break-all text-xs">{API_ORIGIN}{c.webhookPath}</code> },
            { key: 'last', label: 'Last order', render: (c) => (c.lastOrderAt ? new Date(c.lastOrderAt).toLocaleString() : 'None yet') },
            { key: 'status', label: '', render: (c) => <Badge tone={c.isActive ? 'green' : 'slate'}>{c.isActive ? 'on' : 'off'}</Badge> },
            { key: 'act', label: '', align: 'right', render: (c) => <div className="flex justify-end gap-1"><Button size="sm" variant="ghost" onClick={() => act(() => api.patch(`/retail/marketplace/${c.id}`, { rotateSecret: true }))}>New secret</Button><Button size="sm" variant="secondary" onClick={() => act(() => api.patch(`/retail/marketplace/${c.id}`, { isActive: !c.isActive }))}>{c.isActive ? 'Switch off' : 'Switch on'}</Button></div> },
          ]} />
        </div>)}
      {form && (
        <Modal open title="Connect a channel" onClose={() => setForm(null)} footer={<><Button variant="secondary" onClick={() => setForm(null)}>Cancel</Button><Button disabled={form.name.trim().length < 2} onClick={() => act(async () => { const r = await api.post('/retail/marketplace', { provider: form.provider, name: form.name.trim(), ...(form.commission ? { commissionRate: Number(form.commission) } : {}) }); setForm(null); return r; })}>Connect</Button></>}>
          <div className="grid gap-3">
            <Select label="Marketplace" value={form.provider} onChange={(e) => setForm({ ...form, provider: e.target.value, name: PROVIDERS[e.target.value] })} options={Object.entries(PROVIDERS).filter(([k]) => k !== 'pos').map(([value, label]) => ({ value, label }))} />
            <Input label="Name" value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} />
            <Input label="Their commission % (optional, for your records)" inputMode="decimal" value={form.commission} onChange={(e) => setForm({ ...form, commission: e.target.value })} />
          </div>
        </Modal>)}
      {secret && (
        <Modal open title={`${secret.name}: signing secret`} onClose={() => setSecret(null)} footer={<Button onClick={() => setSecret(null)}>I have copied it</Button>}>
          <p className="text-sm">Copy this now: it is shown only once. Orders must be signed with it (header X-Abacco-Signature).</p>
          <code className="mt-2 block break-all rounded-lg bg-slate-100 p-2 text-xs dark:bg-white/10" aria-label="Signing secret">{secret.secret}</code>
          <p className="mt-2 text-sm">Web address: <code className="break-all text-xs">{API_ORIGIN}{secret.webhookPath}</code></p>
        </Modal>)}
    </div>
  );
}
