/** Only ever leave the app for Stripe's own hosted checkout page. */
export function isStripeCheckoutUrl(url) {
  try {
    const u = new URL(url);
    return u.protocol === 'https:' && (u.hostname === 'checkout.stripe.com' || u.hostname.endsWith('.stripe.com'));
  } catch {
    return false;
  }
}

export function redirectToCheckout(url, assign = (to) => window.location.assign(to)) {
  if (!isStripeCheckoutUrl(url)) throw new Error('Unexpected checkout address. Please try again or contact support.');
  assign(url);
}

/** Price of a plan for the chosen billing period, plus the monthly equivalent for yearly plans. */
export function planPrice(plan, interval) {
  const cents = interval === 'YEARLY' ? plan.yearlyPriceCents : plan.monthlyPriceCents;
  return { cents, perMonthCents: interval === 'YEARLY' ? Math.round(cents / 12) : cents };
}
