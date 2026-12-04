import { useEffect, useRef, useState } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import { useAuth } from '../../../shared/auth/AuthContext.jsx';
import { Button, Card, ErrorText, Spinner } from '../../../shared/ui/index.jsx';
import { date } from '../../../shared/utils/format.js';
import { useConfirmCheckout } from '../hooks/useSubscription.js';

const MAX_TRIES = 6;
const WAIT_MS = 2500;

/**
 * Stripe sends the owner back here. The server reads the session from Stripe (the browser is never trusted), applies
 * the plan once, and the Stripe webhook does the same as a backup. Retries while Stripe is still finishing.
 */
export function CheckoutReturnPage() {
  const [params] = useSearchParams();
  const sessionId = params.get('session_id');
  const businessId = params.get('business');
  const { ent, businesses, selectBusiness, reloadEntitlements } = useAuth();
  const confirm = useConfirmCheckout();
  const navigate = useNavigate();
  const [result, setResult] = useState(null);
  const [error, setError] = useState(null);
  const started = useRef(false);

  useEffect(() => {
    if (started.current || !sessionId) return;
    started.current = true;
    let cancelled = false;
    (async () => {
      try {
        // Make sure we confirm against the business the checkout was for.
        if (businessId && ent?.businessId !== businessId && businesses.some((b) => b.id === businessId)) await selectBusiness(businessId);
        for (let i = 0; i < MAX_TRIES && !cancelled; i += 1) {
          const r = await confirm.mutateAsync(sessionId);
          if (r.status !== 'pending') { setResult(r); if (r.status === 'active') await reloadEntitlements(); return; }
          await new Promise((ok) => setTimeout(ok, WAIT_MS));
        }
        if (!cancelled) setResult({ status: 'pending' });
      } catch (e) { if (!cancelled) setError(e); }
    })();
    return () => { cancelled = true; };
    // Runs once per return visit.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [sessionId]);

  return (
    <div className="mx-auto max-w-xl">
      <Card title="Payment">
        {!sessionId && <p className="text-sm text-slate-600 dark:text-slate-300">No checkout to confirm. <Link className="underline" to="/subscription">Back to Plan &amp; billing</Link></p>}
        {sessionId && !result && !error && <div className="flex items-center gap-3 text-sm text-slate-700 dark:text-slate-200"><Spinner small /> Confirming your payment with Stripe…</div>}
        {result?.status === 'active' && (
          <div className="space-y-3 text-sm">
            <p className="text-lg font-semibold text-green-700 dark:text-green-300">Payment received. {result.planName} is active.</p>
            <p className="text-slate-600 dark:text-slate-300">Invoice {result.invoiceNumber}. Paid until {date(result.periodEnd)}.</p>
            <Button onClick={() => navigate('/dashboard')}>Go to dashboard</Button>
          </div>
        )}
        {result?.status === 'pending' && <p className="text-sm text-slate-700 dark:text-slate-200">Stripe is still processing the payment. Your plan will switch automatically within a few minutes; you can keep working. <Link className="underline" to="/subscription">Plan &amp; billing</Link></p>}
        {result?.status === 'expired' && <p className="text-sm text-slate-700 dark:text-slate-200">This checkout expired and nothing was charged. <Link className="underline" to="/subscription">Try again</Link></p>}
        <ErrorText error={error} />
      </Card>
    </div>
  );
}
