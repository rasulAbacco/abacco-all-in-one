import { useMemo, useRef, useState } from 'react';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { Link, useNavigate } from 'react-router-dom';
import { useAuth } from '../../../shared/auth/AuthContext.jsx';
import { newKey } from '../../../shared/api/client.js';
import { Button, Card, ErrorText, PageHeader, Spinner } from '../../../shared/ui/index.jsx';
import { Field } from '../../../shared/components/Field.jsx';
import { IntervalToggle, PaymentsNotice, PlanCards, redirectToCheckout, subscriptionsApi } from '../../subscriptions/index.js';
import { useBusinessCatalog, useCreateBusiness } from '../hooks/useBusinesses.js';
import { PlatformPicker } from '../components/PlatformPicker.jsx';
import { addBusinessSchema, toCreateBody } from '../validation/addBusiness.schema.js';

const browserTimezone = () => { try { return Intl.DateTimeFormat().resolvedOptions().timeZone || ''; } catch { return ''; } };

/**
 * Owner self-serve "Add business / buy another platform":
 * 1 platform → 2 plan → 3 details → create (free trial) → switch to it → Stripe Checkout for a paid plan.
 * Without Stripe keys the business simply stays on its trial and can be upgraded later from Plan & billing.
 */
export function AddBusinessPage() {
  const { user, refreshBusinesses, selectBusiness } = useAuth();
  const catalog = useBusinessCatalog();
  const create = useCreateBusiness();
  const navigate = useNavigate();
  const form = useForm({ resolver: zodResolver(addBusinessSchema), defaultValues: { type: '', planKey: 'trial', interval: 'MONTHLY', name: '', email: '', phone: '', timezone: browserTimezone(), sampleData: true } });
  const [step, setStep] = useState('form'); // form → working → done
  const [outcome, setOutcome] = useState(null);
  const [error, setError] = useState(null);
  const keys = useRef({ sig: null, key: null });

  const type = form.watch('type');
  const planKey = form.watch('planKey');
  const interval = form.watch('interval');
  const platform = useMemo(() => catalog.data?.platforms.find((p) => p.key === type), [catalog.data, type]);

  if (catalog.isLoading) return <Spinner />;
  if (catalog.error) return <ErrorText error={catalog.error} />;
  const { platforms, payments, trialDays, canAdd } = catalog.data;
  if (!canAdd || !user?.isOwner) return <Card><p className="text-sm text-slate-600 dark:text-slate-300">Only the Super Admin (account owner) can add a business.</p></Card>;

  async function onSubmit(values) {
    setError(null);
    const body = toCreateBody(values);
    // One key per distinct request: a retry of the same form never creates two businesses.
    const sig = JSON.stringify(body);
    if (keys.current.sig !== sig) keys.current = { sig, key: newKey() };
    setStep('working');
    let business;
    try {
      business = await create.mutateAsync({ ...body, idempotencyKey: keys.current.key });
    } catch (e) { setError(e); setStep('form'); return; }

    // Switch straight to the new business (same session, no sign-out).
    await refreshBusinesses();
    await selectBusiness(business.id);

    if (body.planKey && payments.stripe) {
      try {
        const r = await subscriptionsApi.startCheckout({ planKey: body.planKey, interval: body.interval, idempotencyKey: `${keys.current.key}-checkout` });
        redirectToCheckout(r.checkoutUrl);
        return;
      } catch (e) { setOutcome({ business, checkoutError: e }); setStep('done'); return; }
    }
    setOutcome({ business, wantedPaid: Boolean(body.planKey) });
    setStep('done');
  }

  if (step === 'done') {
    return (
      <div className="mx-auto max-w-xl">
        <Card title="Business added">
          <div className="space-y-3 text-sm">
            <p className="text-lg font-semibold">{outcome.business.name} is ready.</p>
            <p className="text-slate-600 dark:text-slate-300">It is now your active business and runs on a {trialDays}-day free trial with all features.</p>
            {outcome.wantedPaid && <p className="rounded-xl bg-amber-50 dark:bg-amber-500/10 px-3 py-2 text-amber-900 dark:text-amber-300">Online card payment is not set up yet, so your paid plan was not charged. Upgrade any time from Plan &amp; billing once payments are enabled.</p>}
            {outcome.checkoutError && <><p className="text-amber-900 dark:text-amber-300">The business was created, but the payment page could not be opened. You can pay from Plan &amp; billing.</p><ErrorText error={outcome.checkoutError} /></>}
            <div className="flex flex-wrap gap-2 pt-1">
              <Button onClick={() => navigate('/dashboard')}>Go to dashboard</Button>
              <Button variant="secondary" onClick={() => navigate('/subscription')}>Plan &amp; billing</Button>
            </div>
          </div>
        </Card>
      </div>
    );
  }

  const choosePlatform = (key) => { form.setValue('type', key, { shouldValidate: true }); form.setValue('planKey', 'trial'); };
  const busy = step === 'working';
  const paidChosen = planKey && planKey !== 'trial';

  return (
    <form className="mx-auto max-w-5xl space-y-4" onSubmit={form.handleSubmit(onSubmit)} noValidate>
      <PageHeader title="Add a business" subtitle="Buy another Abacco platform for your account. Each business has its own plan, staff, products and reports." actions={<Link to="/dashboard" className="text-sm text-slate-600 dark:text-slate-300 underline">Cancel</Link>} />
      <PaymentsNotice payments={payments} />

      <Card title="1. Choose a platform">
        <PlatformPicker platforms={platforms} value={type} onChange={choosePlatform} />
        {form.formState.errors.type && <p className="mt-2 text-sm text-red-600 dark:text-red-400">{form.formState.errors.type.message}</p>}
      </Card>

      {platform && (
        <Card title={`2. Choose a plan for ${platform.name}`} actions={platform.plans.length ? <IntervalToggle value={interval} onChange={(v) => form.setValue('interval', v)} /> : null}>
          <PlanCards plans={platform.plans} interval={interval} value={planKey} onChange={(k) => form.setValue('planKey', k, { shouldValidate: true })} trial={{ days: trialDays }} />
          {!platform.plans.length && <p className="mt-2 text-sm text-slate-600 dark:text-slate-300">This platform is sold by quote. Start on the free trial and Abacco will set up your plan.</p>}
        </Card>
      )}

      {platform && (
        <Card title="3. Business details">
          <div className="grid gap-3 sm:grid-cols-2">
            <Field form={form} name="name" label="Business name" placeholder={`My ${platform.name.toLowerCase()}`} autoFocus />
            <Field form={form} name="email" label="Business email (optional)" type="email" />
            <Field form={form} name="phone" label="Phone (optional)" />
            <Field form={form} name="timezone" label="Time zone" hint="Detected from this device. Used for reports and opening hours." />
          </div>
          <label className="mt-4 flex items-start gap-3 text-sm">
            <input type="checkbox" className="mt-0.5 h-4 w-4 rounded" {...form.register('sampleData')} />
            <span>
              <span className="font-medium text-slate-800 dark:text-slate-100">Start with a sample {platform.engine === 'food' ? 'menu' : 'product list'}</span>
              <span className="block text-xs text-slate-500 dark:text-slate-400">50+ ready-made items with categories, prices and extras, so you can try the till straight away. Edit or delete them any time.</span>
            </span>
          </label>
        </Card>
      )}

      <ErrorText error={error} />
      {platform && (
        <div className="flex flex-wrap items-center gap-3">
          <Button type="submit" size="lg" loading={busy}>{paidChosen && payments.stripe ? 'Create business and pay' : 'Create business and start free trial'}</Button>
          <span className="text-xs text-slate-500 dark:text-slate-400">{paidChosen && payments.stripe ? 'Next you will pay on Stripe’s secure page. Your trial starts now and switches to the paid plan once payment succeeds.' : 'No card needed for the trial.'}</span>
        </div>
      )}
    </form>
  );
}
