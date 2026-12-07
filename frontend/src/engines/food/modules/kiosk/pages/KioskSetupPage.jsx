import { useEffect, useMemo, useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Badge, Button, Card, ErrorText, Input, Modal, PageHeader, Spinner } from '../../../../../shared/ui/index.jsx';
import { useProductsQuery } from '../../../../../shared/hooks/useProductsQuery.js';
import { useAuth } from '../../../../../shared/auth/AuthContext.jsx';
import { kioskApi } from '../api/kiosk.api.js';

const esc = (s) => String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

/** A4 sheet of table QR cards (cut and place on tables), printed through a hidden frame. */
function printQrSheet(business, tables, subtitle) {
  const cards = tables.map((t) => `<div class="card"><div class="qr">${t.svg}</div><p class="t">Table ${esc(t.tableName)}</p><p class="s">${esc(subtitle)}</p><p class="b">${esc(business)}</p></div>`).join('');
  const doc = `<!doctype html><html><head><meta charset="utf-8"><title>Table QR codes</title><style>
    @page{size:A4;margin:12mm}body{font-family:system-ui,sans-serif;margin:0}.grid{display:grid;grid-template-columns:repeat(3,1fr);gap:8mm}
    .card{border:1px dashed #999;border-radius:6mm;padding:6mm;text-align:center;break-inside:avoid}.qr svg{width:100%;height:auto}
    .t{font-size:18pt;font-weight:800;margin:3mm 0 1mm}.s{font-size:10pt;margin:0}.b{font-size:9pt;color:#555;margin:1mm 0 0}</style></head>
    <body><div class="grid">${cards}</div></body></html>`;
  const frame = document.createElement('iframe');
  frame.style.cssText = 'position:fixed;right:0;bottom:0;width:0;height:0;border:0';
  document.body.appendChild(frame);
  frame.contentDocument.open(); frame.contentDocument.write(doc); frame.contentDocument.close();
  setTimeout(() => { try { frame.contentWindow.focus(); frame.contentWindow.print(); } finally { setTimeout(() => frame.remove(), 1500); } }, 150);
}

function Toggle({ label, hint, checked, onChange }) {
  return (
    <label className="flex items-start gap-3 py-2">
      <input type="checkbox" className="mt-1 h-4 w-4 accent-[var(--brand)]" checked={!!checked} onChange={(e) => onChange(e.target.checked)} />
      <span><span className="block text-sm font-medium text-slate-800 dark:text-slate-100">{label}</span>{hint && <span className="block text-xs text-slate-500 dark:text-slate-400">{hint}</span>}</span>
    </label>
  );
}

function SettingsCard({ settings, onSaved }) {
  const [form, setForm] = useState(settings);
  useEffect(() => setForm(settings), [settings]);
  const products = useProductsQuery();
  const [q, setQ] = useState('');
  // Payment fields are saved by the Payments card (the Stripe key is write-only and never comes back).
  const save = useMutation({ mutationFn: () => kioskApi.saveSettings({ ...form, qrVersion: undefined, stripeKeySet: undefined, testPaymentsAllowed: undefined, cardPayments: undefined, payAtCounter: undefined }), onSuccess: onSaved });
  const set = (k) => (v) => setForm((f) => ({ ...f, [k]: v }));
  const menuItems = useMemo(() => (products.data || []).filter((p) => ['MENU_ITEM', 'BUNDLE', 'GOODS'].includes(p.kind) && p.isActive !== false), [products.data]);
  const featured = new Set(form.featuredProductIds || []);
  const matches = menuItems.filter((p) => !featured.has(p.id) && p.name.toLowerCase().includes(q.toLowerCase())).slice(0, 8);
  const toggleType = (t, on) => set('orderTypes')(on ? [...new Set([...(form.orderTypes || []), t])] : (form.orderTypes || []).filter((x) => x !== t));

  return (
    <Card title="Self-order settings" actions={<Button size="sm" loading={save.isPending} onClick={() => save.mutate()}>Save</Button>}>
      <div className="grid gap-6 lg:grid-cols-2">
        <div>
          <Toggle label="In-store kiosk is on" hint="Paired kiosks show the menu. Off: kiosks ask guests to order at the counter." checked={form.enabled} onChange={set('enabled')} />
          <Toggle label="Table QR ordering is on" hint="Guests scan the code on their table and order from their phone." checked={form.qrEnabled} onChange={set('qrEnabled')} />
          <div className="mt-3 grid gap-3 sm:grid-cols-2">
            <Input label="Welcome title" value={form.welcomeTitle || ''} maxLength={60} onChange={(e) => set('welcomeTitle')(e.target.value)} />
            <label className="block text-sm"><span className="mb-1 block font-medium text-slate-700 dark:text-slate-200">Accent colour</span>
              <span className="flex items-center gap-2"><input type="color" value={form.accentColor || '#16a34a'} onChange={(e) => set('accentColor')(e.target.value)} className="h-10 w-14 rounded-lg border border-slate-300" /><code className="text-xs">{form.accentColor}</code></span>
            </label>
            <Input className="sm:col-span-2" label="Welcome line" value={form.welcomeSubtitle || ''} maxLength={120} onChange={(e) => set('welcomeSubtitle')(e.target.value)} />
          </div>
          <p className="mt-4 text-sm font-medium text-slate-700 dark:text-slate-200">Kiosk order types</p>
          <div className="flex gap-4">
            <Toggle label="Eat here" checked={form.orderTypes?.includes('DINE_IN')} onChange={(on) => toggleType('DINE_IN', on)} />
            <Toggle label="Take away" checked={form.orderTypes?.includes('TAKEAWAY')} onChange={(on) => toggleType('TAKEAWAY', on)} />
          </div>
        </div>
        <div>
          <p className="text-sm font-medium text-slate-700 dark:text-slate-200">When a kiosk order goes to the kitchen</p>
          <label className="flex items-start gap-3 py-2"><input type="radio" name="timing" checked={form.kitchenTiming === 'after_payment'} onChange={() => set('kitchenTiming')('after_payment')} className="mt-1" /><span className="text-sm"><b>After it is paid at the counter</b> (recommended). The order waits on the Table View with a “Kiosk” badge; taking the payment sends it to the KDS.</span></label>
          <label className="flex items-start gap-3 py-2"><input type="radio" name="timing" checked={form.kitchenTiming === 'on_order'} onChange={() => set('kitchenTiming')('on_order')} className="mt-1" /><span className="text-sm"><b>Right away</b>. The kitchen starts at once; the guest pays when collecting.</span></label>
          <Toggle label="Table QR orders go straight to the kitchen" hint="Off: they land on the table's bill and staff send them." checked={form.qrSendToKitchen} onChange={set('qrSendToKitchen')} />
          <Toggle label="Ask for the guest's name" checked={form.askName} onChange={set('askName')} />
          <Input type="number" min={30} max={600} label="Reset an idle kiosk after (seconds)" value={form.idleSeconds || 90} onChange={(e) => set('idleSeconds')(Math.max(30, Math.min(600, Number(e.target.value) || 90)))} />
        </div>
      </div>
      <div className="mt-6">
        <p className="text-sm font-medium text-slate-700 dark:text-slate-200">Popular items (shown first)</p>
        <p className="text-xs text-slate-500 dark:text-slate-400">Leave empty to use your POS quick keys. Combos (products with “combo items”) and live promotions get their own Combos and Deals sections automatically.</p>
        <div className="mt-2 flex flex-wrap gap-2">
          {(form.featuredProductIds || []).map((id) => {
            const p = menuItems.find((x) => x.id === id);
            return <button type="button" key={id} onClick={() => set('featuredProductIds')(form.featuredProductIds.filter((x) => x !== id))} className="rounded-full bg-slate-100 px-3 py-1 text-sm dark:bg-white/10">{p?.name || 'Item'} ✕</button>;
          })}
        </div>
        <Input className="mt-2 max-w-sm" placeholder="Search menu items to feature…" value={q} onChange={(e) => setQ(e.target.value)} />
        {q && <div className="mt-1 flex max-w-xl flex-wrap gap-2">{matches.map((p) => <button type="button" key={p.id} disabled={(form.featuredProductIds || []).length >= 24} onClick={() => { set('featuredProductIds')([...(form.featuredProductIds || []), p.id]); setQ(''); }} className="rounded-full border border-slate-300 px-3 py-1 text-sm hover:bg-slate-50 dark:border-white/15">+ {p.name}</button>)}</div>}
      </div>
      <ErrorText error={save.error} />
      {save.isSuccess && <p className="mt-2 text-sm text-emerald-700">Saved. Kiosks pick it up within a minute.</p>}
    </Card>
  );
}

const CARD_MODES = [
  ['off', 'Off', 'Guests pay at the counter.'],
  ['stripe', 'Stripe Terminal card reader', 'A Stripe reader next to each kiosk takes tap, chip and swipe. Card details never touch the kiosk or Abacco.'],
  ['test', 'Test reader (practice)', 'No real money. A "simulate a card tap" button appears on the kiosk. Not available on the live system.'],
];

/** How kiosk guests pay: card on a Stripe Terminal reader and / or at the counter. */
const PHONE_MODES = [
  ['off', 'Off', ''],
  ['upi', 'UPI QR (GPay, PhonePe, Paytm…)', 'The kiosk shows a UPI QR with the amount. The guest pays from any UPI app and taps “I’ve paid”; the order shows “UPI paid? Check” on the Table View so staff confirm the money arrived and take the payment as UPI. INR only.'],
  ['stripe', 'Online checkout QR (Stripe)', 'The kiosk shows a QR to a secure Stripe page: Apple Pay, Google Pay or card on the guest’s phone. Confirmed automatically; the order goes to the kitchen when paid. Uses the Stripe key below.'],
];

function PaymentsCard({ settings, onSaved, currency }) {
  const [mode, setMode] = useState(settings.cardPayments || 'off');
  const [counter, setCounter] = useState(settings.payAtCounter !== false);
  const [phone, setPhone] = useState(settings.phonePay || 'off');
  const [upiId, setUpiId] = useState(settings.upiId || '');
  const [upiName, setUpiName] = useState(settings.upiName || '');
  const [key, setKey] = useState('');
  useEffect(() => {
    setMode(settings.cardPayments || 'off'); setCounter(settings.payAtCounter !== false);
    setPhone(settings.phonePay || 'off'); setUpiId(settings.upiId || ''); setUpiName(settings.upiName || '');
  }, [settings.cardPayments, settings.payAtCounter, settings.phonePay, settings.upiId, settings.upiName]);
  const devices = useQuery({ queryKey: ['food', 'kiosk', 'devices'], queryFn: kioskApi.devices });
  const kiosks = (devices.data || []).filter((d) => d.isActive);
  const noReader = kiosks.filter((d) => !d.settings?.stripeReaderId);
  const needsKey = mode === 'stripe' || phone === 'stripe';
  const anyOnline = mode !== 'off' || phone !== 'off';
  const save = useMutation({
    mutationFn: (extra = {}) => kioskApi.saveSettings({
      cardPayments: mode, phonePay: phone, payAtCounter: anyOnline ? counter : true,
      ...(phone === 'upi' || upiId ? { upiId: upiId.trim() || null, upiName: upiName.trim() } : {}),
      ...(key.trim() ? { stripeSecretKey: key.trim() } : {}), ...extra,
    }),
    onSuccess: (d) => { setKey(''); onSaved(d); },
  });
  return (
    <Card title="Payments at the kiosk" actions={<Button size="sm" loading={save.isPending} onClick={() => save.mutate()}>Save</Button>}>
      <div className="grid gap-6 lg:grid-cols-2">
        <div>
          <p className="text-sm font-medium text-slate-700 dark:text-slate-200">Card payment on the kiosk</p>
          {CARD_MODES.filter(([m]) => m !== 'test' || settings.testPaymentsAllowed || settings.cardPayments === 'test').map(([m, label, hint]) => (
            <label key={m} className="flex items-start gap-3 py-2">
              <input type="radio" name="cardPayments" className="mt-1" checked={mode === m} onChange={() => setMode(m)} />
              <span className="text-sm"><b>{label}</b><span className="block text-xs text-slate-500 dark:text-slate-400">{hint}</span></span>
            </label>
          ))}
          {mode === 'stripe' && kiosks.length > 0 && noReader.length > 0 && (
            <p className="mb-2 rounded-lg bg-amber-50 px-3 py-2 text-xs text-amber-800 dark:bg-amber-500/10 dark:text-amber-200">
              <b>No card button yet on {noReader.map((d) => d.name).join(', ')}</b>: add its Stripe reader ID (tmr_…) under In-store kiosks below. To try the screens without a reader, choose Test reader.
            </p>
          )}
          <p className="mt-3 text-sm font-medium text-slate-700 dark:text-slate-200">Pay by phone (QR on the kiosk)</p>
          {PHONE_MODES.map(([m, label, hint]) => (
            <label key={m} className="flex items-start gap-3 py-2">
              <input type="radio" name="phonePay" className="mt-1" checked={phone === m} onChange={() => setPhone(m)} />
              <span className="text-sm"><b>{label}</b>{hint && <span className="block text-xs text-slate-500 dark:text-slate-400">{hint}</span>}</span>
            </label>
          ))}
          {phone === 'upi' && (
            <div className="ml-7 grid gap-2 sm:grid-cols-2">
              <Input label="UPI ID" placeholder="yourshop@okhdfcbank" value={upiId} onChange={(e) => setUpiId(e.target.value.replace(/\s/g, '').slice(0, 120))} />
              <Input label="Name shown in the UPI app" placeholder="Your restaurant" value={upiName} maxLength={50} onChange={(e) => setUpiName(e.target.value)} />
              {currency && currency !== 'INR' && <p className="text-xs text-amber-700 sm:col-span-2 dark:text-amber-300">UPI only works in rupees. This business bills in {currency}, so the kiosk will not show the UPI option.</p>}
            </div>
          )}
          <Toggle label="Also allow “Pay at the counter”" hint="Guests choose how to pay on the kiosk. Off: the kiosk only takes card / phone payments (if they fail, guests are asked to see staff)." checked={anyOnline ? counter : true} onChange={(v) => setCounter(v)} />
        </div>
        <div>
          {needsKey && (
            <>
              <p className="text-sm font-medium text-slate-700 dark:text-slate-200">Stripe key {settings.stripeKeySet ? <Badge tone="green">Saved</Badge> : <Badge tone="amber">Not set</Badge>}</p>
              <p className="text-xs text-slate-500 dark:text-slate-400">Paste a secret key (sk_…) or, better, a restricted key (rk_…) with Terminal and PaymentIntents write access. It is stored encrypted and never shown again. Use a test key (sk_test_…) to try it with Stripe&apos;s simulated reader.</p>
              <Input className="mt-2" type="password" autoComplete="off" placeholder={settings.stripeKeySet ? '•••••••• (leave empty to keep)' : 'sk_live_… or rk_live_…'} value={key} onChange={(e) => setKey(e.target.value)} />
              {settings.stripeKeySet && <button type="button" className="mt-2 text-xs text-rose-600 underline" onClick={() => { if (window.confirm('Remove the Stripe key? Kiosks stop taking Stripe payments.')) save.mutate({ stripeSecretKey: null, cardPayments: mode === 'stripe' ? 'off' : mode, phonePay: phone === 'stripe' ? 'off' : phone, payAtCounter: true }); }}>Remove key</button>}
              {mode === 'stripe' && <p className="mt-3 text-xs text-slate-500 dark:text-slate-400">Then give each kiosk its reader ID (tmr_…) under <b>In-store kiosks</b> below. Register readers in your Stripe dashboard → Terminal.</p>}
            </>
          )}
          {mode === 'test' && !needsKey && <p className="rounded-lg bg-amber-50 px-3 py-2 text-sm text-amber-800 dark:bg-amber-500/10 dark:text-amber-200">Practice mode: card payments are pretend. Switch to Stripe Terminal before going live.</p>}
          {!anyOnline && <p className="text-sm text-slate-500">Orders are paid at the counter. With “after it is paid” timing, the kitchen starts when staff take the payment.</p>}
        </div>
      </div>
      <ErrorText error={save.error} />
      {save.isSuccess && <p className="mt-2 text-sm text-emerald-700">Saved. Kiosks pick it up within a few minutes (or restart the kiosk screen).</p>}
    </Card>
  );
}

/** Stripe reader ID for one kiosk (stored on the device's settings). */
function ReaderField({ device, onSaved }) {
  const [value, setValue] = useState(device.settings?.stripeReaderId || '');
  const save = useMutation({ mutationFn: () => kioskApi.setReader(device.id, value.trim() || null), onSuccess: onSaved });
  const dirty = (device.settings?.stripeReaderId || '') !== value.trim();
  return (
    <span className="flex items-center gap-2">
      <input aria-label={`Stripe reader for ${device.name}`} placeholder="Reader ID (tmr_…)" value={value} onChange={(e) => setValue(e.target.value.replace(/[^A-Za-z0-9_]/g, '').slice(0, 64))} className="w-44 rounded-lg border border-slate-300 px-2 py-1 font-mono text-xs dark:border-white/15 dark:bg-transparent" />
      {dirty && <Button size="sm" loading={save.isPending} onClick={() => save.mutate()}>Save</Button>}
      {save.error && <span className="text-xs text-rose-600">{save.error.message}</span>}
    </span>
  );
}

function KiosksCard({ cardMode }) {
  const qc = useQueryClient();
  const devices = useQuery({ queryKey: ['food', 'kiosk', 'devices'], queryFn: kioskApi.devices });
  const [name, setName] = useState('');
  const [code, setCode] = useState(null);
  const refresh = () => qc.invalidateQueries({ queryKey: ['food', 'kiosk', 'devices'] });
  const add = useMutation({ mutationFn: () => kioskApi.addKiosk(name.trim()), onSuccess: (d) => { setCode({ name: d.name, code: d.pairingCode }); setName(''); refresh(); } });
  const newCode = useMutation({ mutationFn: (d) => kioskApi.newPairingCode(d.id).then((r) => ({ name: d.name, code: r.pairingCode })), onSuccess: (c) => { setCode(c); refresh(); } });
  const remove = useMutation({ mutationFn: (id) => kioskApi.removeKiosk(id), onSuccess: refresh });
  const url = `${window.location.origin}/kiosk`;
  return (
    <Card title="In-store kiosks">
      <p className="text-sm text-slate-600 dark:text-slate-300">On the kiosk screen open <a className="font-mono text-[var(--brand)] underline" href="/kiosk" target="_blank" rel="noreferrer">{url}</a> (full-screen / kiosk mode) and type its pairing code. Kiosks use their own device key, never a staff login.</p>
      <ul className="mt-3 divide-y divide-slate-100 dark:divide-white/10">
        {(devices.data || []).filter((d) => d.isActive).map((d) => (
          <li key={d.id} className="flex flex-wrap items-center gap-3 py-2 text-sm">
            <span className="font-medium">{d.name}</span>
            {d.pairedAt ? <Badge tone="green">Paired</Badge> : <Badge tone="amber">Waiting for code</Badge>}
            {d.lastSeenAt && <span className="text-xs text-slate-500">seen {new Date(d.lastSeenAt).toLocaleString()}</span>}
            {cardMode === 'stripe' && <ReaderField device={d} onSaved={refresh} />}
            <span className="ml-auto flex gap-2">
              <Button size="sm" variant="secondary" onClick={() => newCode.mutate(d)}>New code</Button>
              <Button size="sm" variant="secondary" onClick={() => { if (window.confirm(`Remove ${d.name}? It stops working at once.`)) remove.mutate(d.id); }}>Remove</Button>
            </span>
          </li>
        ))}
        {devices.isSuccess && !devices.data.some((d) => d.isActive) && <li className="py-2 text-sm text-slate-500">No kiosks yet.</li>}
      </ul>
      <form className="mt-3 flex items-end gap-2" onSubmit={(e) => { e.preventDefault(); if (name.trim()) add.mutate(); }}>
        <Input label="Add a kiosk" placeholder="e.g. Front kiosk" value={name} maxLength={60} onChange={(e) => setName(e.target.value)} />
        <Button type="submit" loading={add.isPending} disabled={!name.trim()}>Add kiosk</Button>
      </form>
      <ErrorText error={add.error || newCode.error || remove.error} />
      <Modal open={!!code} title={`Pair ${code?.name || 'kiosk'}`} onClose={() => setCode(null)} footer={<Button onClick={() => setCode(null)}>Done</Button>}>
        <p className="text-sm">On the kiosk, open <b className="font-mono">{url}</b> and type this code within 10 minutes:</p>
        <p className="my-4 text-center font-mono text-4xl font-black tracking-[0.3em]">{code?.code}</p>
      </Modal>
    </Card>
  );
}

function QrCard({ business, enabled }) {
  const qc = useQueryClient();
  const sheet = useQuery({ queryKey: ['food', 'kiosk', 'qr'], queryFn: kioskApi.qrCodes });
  const rotate = useMutation({ mutationFn: kioskApi.rotateQr, onSuccess: (d) => qc.setQueryData(['food', 'kiosk', 'qr'], d) });
  const tables = sheet.data?.tables || [];
  return (
    <Card
      title="Table QR codes"
      actions={<>
        <Button size="sm" variant="secondary" disabled={!tables.length} onClick={() => printQrSheet(business, tables, 'Scan to order and pay at your table')}>Print all</Button>
        <Button size="sm" variant="secondary" loading={rotate.isPending} onClick={() => { if (window.confirm('Replace every table QR code? The printed codes stop working and you need to print new ones.')) rotate.mutate(); }}>Replace codes</Button>
      </>}
    >
      {!enabled && <p className="mb-3 rounded-lg bg-amber-50 px-3 py-2 text-sm text-amber-800 dark:bg-amber-500/10 dark:text-amber-200">Table QR ordering is off. Turn it on above before placing the codes on tables.</p>}
      {sheet.isLoading && <Spinner />}
      <ErrorText error={sheet.error || rotate.error} />
      {sheet.isSuccess && !tables.length && <p className="text-sm text-slate-500">Add tables in Floor plan first. Each table gets its own code.</p>}
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-5">
        {tables.map((t) => (
          <figure key={t.tableId} className="rounded-xl border border-slate-200 p-2 text-center dark:border-white/10">
            {/* SVG generated by the server's QR encoder from our own URL (no user markup). */}
            <div className="rounded-lg bg-white p-1 [&>svg]:h-auto [&>svg]:w-full" dangerouslySetInnerHTML={{ __html: t.svg }} />
            <figcaption className="mt-1 text-sm font-semibold">{t.tableName}<span className="block text-xs font-normal text-slate-500">{t.areaName}</span></figcaption>
            <a href={t.url} target="_blank" rel="noreferrer" className="text-xs text-[var(--brand)] underline">Test</a>
          </figure>
        ))}
      </div>
    </Card>
  );
}

/** Kiosk & QR ordering (food engine "kiosk" module): settings, kiosk pairing and printable table QR codes. */
export function KioskSetupPage() {
  const { ent } = useAuth();
  const qc = useQueryClient();
  const settings = useQuery({ queryKey: ['food', 'settings'], queryFn: kioskApi.settings });
  return (
    <div className="space-y-4">
      <PageHeader title="Kiosk & QR ordering" subtitle="Guests order on an in-store kiosk or from their phone at the table. Orders go to the KDS and appear on the POS Table View." />
      <ErrorText error={settings.error} />
      {settings.data ? <SettingsCard settings={settings.data.kiosk} onSaved={(d) => { qc.setQueryData(['food', 'settings'], d); qc.invalidateQueries({ queryKey: ['food', 'kiosk', 'qr'] }); }} /> : <Spinner />}
      {settings.data && <PaymentsCard settings={settings.data.kiosk} currency={ent?.currency} onSaved={(d) => qc.setQueryData(['food', 'settings'], d)} />}
      <KiosksCard cardMode={settings.data?.kiosk?.cardPayments} />
      <QrCard business={ent?.businessName || ent?.business?.name || ''} enabled={settings.data?.kiosk?.qrEnabled} />
    </div>
  );
}
