import { useRef, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { useAuth } from '../../../shared/auth/AuthContext.jsx';
import { Badge, Button, Card, ErrorText, PageHeader, Spinner, Table } from '../../../shared/ui/index.jsx';
import { date, money } from '../../../shared/utils/format.js';
import { newKey } from '../../../shared/api/client.js';
import { useStartCheckout, useSubscriptionDetails, useUpgradeOptions } from '../hooks/useSubscription.js';
import { IntervalToggle } from '../components/IntervalToggle.jsx';
import { PlanCards } from '../components/PlanCards.jsx';
import { PaymentsNotice } from '../components/PaymentsNotice.jsx';
import { redirectToCheckout } from '../utils/checkout.js';

const STATE_TONE = { TRIAL: 'blue', ACTIVE: 'green', GRACE: 'amber', LIMITED: 'amber', SUSPENDED: 'red', CANCELLED: 'red' };

/** Plan & billing for the active business: current plan, upgrade (trial → paid / renew) via Stripe, invoices. */
export function PlanBillingPage() {
  const { user, ent } = useAuth();
  const [params] = useSearchParams();
  const options = useUpgradeOptions();
  const details = useSubscriptionDetails();
  const checkout = useStartCheckout();
  const [interval, setBillingInterval] = useState('MONTHLY');
  const [planKey, setPlanKey] = useState(null);
  const [error, setError] = useState(null);
  const keyRef = useRef({ sig: null, key: null });

  if (options.isLoading) return <Spinner />;
  if (options.error) return <ErrorText error={options.error} />;
  const { current, plans, payments } = options.data;
  const state = current?.planState?.state;
  const paidViaStripe = current?.stripeLinked && !current.isTrial && ['ACTIVE', 'TRIAL'].includes(state);
  const canBuy = user?.isOwner && payments.stripe && !paidViaStripe && plans.length > 0;

  async function upgrade() {
    setError(null);
    // Same plan + period → same key, so a retry or double click reuses the one Stripe session.
    const sig = `${ent.businessId}:${planKey}:${interval}`;
    if (keyRef.current.sig !== sig) keyRef.current = { sig, key: newKey() };
    try {
      const r = await checkout.mutateAsync({ planKey, interval, idempotencyKey: keyRef.current.key });
      redirectToCheckout(r.checkoutUrl);
    } catch (e) { setError(e); }
  }

  return (
    <div className="mx-auto max-w-5xl space-y-4">
      <PageHeader title="Plan & billing" subtitle={`${ent.businessName} · billing is per business`} />
      {params.get('checkout') === 'cancelled' && <div role="status" className="rounded-xl border bg-white dark:bg-[#151918] px-3 py-2 text-sm text-slate-700 dark:text-slate-200">Checkout was cancelled. Nothing was charged.</div>}
      <PaymentsNotice payments={payments} />

      <Card title="Current plan">
        {current ? (
          <div className="flex flex-wrap items-center gap-x-6 gap-y-2 text-sm">
            <div><div className="text-lg font-semibold">{current.planName}</div><div className="text-slate-500 dark:text-slate-400">{current.isTrial ? 'Free trial' : `${money(current.priceCents)} / ${current.interval === 'YEARLY' ? 'year' : 'month'}`}</div></div>
            <Badge tone={STATE_TONE[state] || 'slate'}>{state}</Badge>
            {current.planState?.daysLeft != null && <span>{current.planState.daysLeft} day{current.planState.daysLeft === 1 ? '' : 's'} left</span>}
            <span className="text-slate-500 dark:text-slate-400">{current.isTrial ? 'Trial ends' : 'Renews / ends'} {date(current.trialEndsAt || current.periodEnd)}</span>
            {paidViaStripe && <span className="text-slate-500 dark:text-slate-400">Paid by card through Stripe. To change plan, contact Abacco support.</span>}
          </div>
        ) : <p className="text-sm text-slate-600 dark:text-slate-300">No subscription found for this business.</p>}
      </Card>

      {!paidViaStripe && (
        <Card title={current?.isTrial ? 'Upgrade to a paid plan' : 'Choose a plan'} actions={<IntervalToggle value={interval} onChange={setBillingInterval} />}>
          {plans.length ? <PlanCards plans={plans} interval={interval} value={planKey} onChange={setPlanKey} /> : <p className="text-sm text-slate-600 dark:text-slate-300">No self-serve plans for this platform. Contact Abacco for a quote.</p>}
          {!user?.isOwner && <p className="mt-3 text-sm text-slate-600 dark:text-slate-300">Only the Super Admin (account owner) can buy or change a plan.</p>}
          <div className="mt-4 flex flex-wrap items-center gap-3">
            <Button onClick={upgrade} disabled={!canBuy || !planKey} loading={checkout.isPending}>Continue to secure payment</Button>
            <span className="text-xs text-slate-500 dark:text-slate-400">You will pay on Stripe&apos;s page. Abacco never sees your card number.</span>
          </div>
          <div className="mt-3"><ErrorText error={error} /></div>
        </Card>
      )}

      <Card title="Invoices">
        {details.isLoading ? <Spinner small /> : (
          <Table rowKey="id" empty="No invoices yet." rows={(details.data?.invoices || []).filter((i) => i.subscriptionId === details.data.id)} columns={[
            { key: 'number', label: 'Invoice' },
            { key: 'paidAt', label: 'Paid', render: (r) => date(r.paidAt || r.createdAt) },
            { key: 'period', label: 'Period', render: (r) => (r.periodStart ? `${date(r.periodStart)} to ${date(r.periodEnd)}` : '') },
            { key: 'method', label: 'Method' },
            { key: 'amountCents', label: 'Amount', render: (r) => money(r.amountCents, r.currency) },
          ]} />
        )}
      </Card>
    </div>
  );
}
