import { useState } from 'react';
import { useAuth } from '../../../shared/auth/AuthContext.jsx';
import { useApi } from '../../../shared/hooks/useApi.js';
import { money } from '../../../shared/utils/format.js';
import { Badge, Button, ErrorText, PageHeader, Spinner, Table } from '../../../shared/ui/index.jsx';
import { billingApi } from '../api/billing.api.js';
import { PromotionFormModal } from '../components/PromotionFormModal.jsx';
import { CouponFormModal } from '../components/CouponFormModal.jsx';

const TONE = { live: 'green', scheduled: 'blue', ended: 'slate', off: 'slate' };
const TYPE = { TPR: 'Sale price', MEMBER: 'Member price', BOGO: 'Buy X get Y', MIX_MATCH: 'Mix & match' };
const day = (d) => (d ? new Date(d).toLocaleDateString() : '');
const window_ = (r) => (r.startsAt || r.endsAt ? `${day(r.startsAt) || 'now'} – ${day(r.endsAt) || 'no end'}` : 'Always');

/** Promotions (sale prices, member prices, BOGO, mix & match) and coupons. The till applies them as items are scanned. */
export function PromotionsPage() {
  const { ent } = useAuth();
  const cur = ent.currency;
  const [tab, setTab] = useState('promotions');
  const [modal, setModal] = useState(null);
  const [error, setError] = useState(null);
  const promos = useApi(() => billingApi.promotions(), []);
  const coupons = useApi(() => (tab === 'coupons' ? billingApi.coupons() : Promise.resolve(null)), [tab]);
  const toggle = async (fn) => { setError(null); try { await fn(); promos.reload(); coupons.reload(); } catch (e) { setError(e); } };

  return (
    <div>
      <PageHeader title="Promotions & coupons" subtitle="Sale prices, member prices, buy X get Y and mix & match deals apply on the till as items are scanned. Coupons are typed or scanned at the till."
        actions={tab === 'promotions' ? <Button onClick={() => setModal('promo')}>New promotion</Button> : <Button onClick={() => setModal('coupon')}>New coupon</Button>} />
      <div className="mb-4 flex gap-1" role="tablist">{[['promotions', 'Promotions'], ['coupons', 'Coupons']].map(([k, l]) => <button key={k} role="tab" aria-selected={tab === k} className={`rounded-full px-3 py-1 text-sm ${tab === k ? 'bg-slate-900 text-white dark:bg-white dark:text-slate-900' : 'border bg-white dark:bg-[#151918]'}`} onClick={() => setTab(k)}>{l}</button>)}</div>
      <ErrorText error={error || promos.error || coupons.error} />
      {tab === 'promotions' && (promos.loading ? <Spinner /> : (
        <div className="rounded-2xl border bg-white p-2 dark:bg-[#151918]">
          <Table rows={promos.data || []} empty="No promotions yet. Create a sale price, a member price, buy 1 get 1 or a 3 for $5 deal." columns={[
            { key: 'name', label: 'Promotion', render: (p) => <div><div className="font-medium">{p.name}</div><div className="text-xs text-slate-500 dark:text-slate-400">{TYPE[p.type]} · {p.label}</div></div> },
            { key: 'items', label: 'Applies to', render: (p) => [p.productIds.length && `${p.productIds.length} item${p.productIds.length === 1 ? '' : 's'}`, p.categoryIds.length && `${p.categoryIds.length} categor${p.categoryIds.length === 1 ? 'y' : 'ies'}`].filter(Boolean).join(', ') },
            { key: 'when', label: 'When', render: window_ },
            { key: 'status', label: 'Status', render: (p) => <Badge tone={TONE[p.status]}>{p.status}</Badge> },
            { key: 'on', label: '', align: 'right', render: (p) => <Button size="sm" variant={p.isActive ? 'secondary' : 'primary'} onClick={() => toggle(() => billingApi.updatePromotion(p.id, { isActive: !p.isActive }))}>{p.isActive ? 'Switch off' : 'Switch on'}</Button> },
          ]} />
        </div>))}
      {tab === 'coupons' && (coupons.loading ? <Spinner /> : (
        <div className="rounded-2xl border bg-white p-2 dark:bg-[#151918]">
          <Table rows={coupons.data || []} empty="No coupons yet." columns={[
            { key: 'code', label: 'Code', render: (c) => <span className="font-mono font-semibold">{c.code}</span> },
            { key: 'name', label: 'Name' },
            { key: 'value', label: 'Gives', render: (c) => (c.type === 'PERCENT' ? `${c.value}% off` : `${money(c.value, cur)} off`) + (c.minSpendCents ? ` over ${money(c.minSpendCents, cur)}` : '') },
            { key: 'uses', label: 'Used', align: 'right', render: (c) => `${c.uses}${c.maxUses ? ` / ${c.maxUses}` : ''}` },
            { key: 'when', label: 'When', render: window_ },
            { key: 'status', label: 'Status', render: (c) => <Badge tone={TONE[c.status]}>{c.status}</Badge> },
            { key: 'on', label: '', align: 'right', render: (c) => <Button size="sm" variant={c.isActive ? 'secondary' : 'primary'} onClick={() => toggle(() => billingApi.updateCoupon(c.id, { isActive: !c.isActive }))}>{c.isActive ? 'Switch off' : 'Switch on'}</Button> },
          ]} />
        </div>))}
      {modal === 'promo' && <PromotionFormModal currency={cur} onClose={() => setModal(null)} onSaved={() => { setModal(null); promos.reload(); }} />}
      {modal === 'coupon' && <CouponFormModal currency={cur} onClose={() => setModal(null)} onSaved={() => { setModal(null); setTab('coupons'); coupons.reload(); }} />}
    </div>
  );
}
