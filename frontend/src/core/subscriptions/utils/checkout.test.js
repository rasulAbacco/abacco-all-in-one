import { describe, expect, it, vi } from 'vitest';
import { isStripeCheckoutUrl, planPrice, redirectToCheckout } from './checkout.js';

describe('checkout helpers', () => {
  it('only accepts Stripe-hosted https checkout pages', () => {
    expect(isStripeCheckoutUrl('https://checkout.stripe.com/c/pay/cs_test_123')).toBe(true);
    expect(isStripeCheckoutUrl('http://checkout.stripe.com/c/pay/cs_test_123')).toBe(false);
    expect(isStripeCheckoutUrl('https://checkout.stripe.com.evil.example/x')).toBe(false);
    expect(isStripeCheckoutUrl('javascript:alert(1)')).toBe(false);
    expect(isStripeCheckoutUrl(undefined)).toBe(false);
  });
  it('redirects only to Stripe', () => {
    const assign = vi.fn();
    redirectToCheckout('https://checkout.stripe.com/c/pay/cs_test_1', assign);
    expect(assign).toHaveBeenCalledWith('https://checkout.stripe.com/c/pay/cs_test_1');
    expect(() => redirectToCheckout('https://example.com', assign)).toThrow();
    expect(assign).toHaveBeenCalledTimes(1);
  });
  it('prices plans per billing period', () => {
    const plan = { monthlyPriceCents: 8900, yearlyPriceCents: 89000 };
    expect(planPrice(plan, 'MONTHLY')).toEqual({ cents: 8900, perMonthCents: 8900 });
    expect(planPrice(plan, 'YEARLY')).toEqual({ cents: 89000, perMonthCents: 7417 });
  });
});
