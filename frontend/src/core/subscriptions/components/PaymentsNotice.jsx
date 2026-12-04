/** Shown when the server has no Stripe keys (or runs in Stripe test mode). */
export function PaymentsNotice({ payments }) {
  if (!payments) return null;
  if (!payments.stripe) {
    return <div role="status" className="rounded-xl border border-amber-200 dark:border-amber-500/30 bg-amber-50 dark:bg-amber-500/10 px-3 py-2 text-sm text-amber-900 dark:text-amber-300">Online card payment is not set up yet. New businesses start on the free trial, and you can upgrade here once payments are enabled.</div>;
  }
  if (payments.mode === 'test') {
    return <div role="status" className="rounded-xl border border-blue-200 dark:border-blue-500/30 bg-blue-50 dark:bg-blue-500/10 px-3 py-2 text-sm text-blue-900 dark:text-blue-300">Stripe test mode: no real money is taken. Pay with card 4242 4242 4242 4242, any future expiry date and any CVC.</div>;
  }
  return null;
}
