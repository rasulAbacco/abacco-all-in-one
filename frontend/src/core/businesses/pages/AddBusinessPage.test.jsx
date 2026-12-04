import { beforeEach, describe, expect, it, vi } from 'vitest';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { MemoryRouter } from 'react-router-dom';

const auth = { user: { id: 'u1', isOwner: true }, refreshBusinesses: vi.fn(async () => []), selectBusiness: vi.fn(async () => {}) };
vi.mock('../../../shared/auth/AuthContext.jsx', () => ({ useAuth: () => auth }));
const businessesApi = { catalog: vi.fn(), create: vi.fn(), mine: vi.fn() };
vi.mock('../api/businesses.api.js', () => ({ businessesApi }));
const subscriptionsApi = { startCheckout: vi.fn() };
vi.mock('../../subscriptions/api/subscriptions.api.js', () => ({ subscriptionsApi }));
const redirect = vi.fn();
vi.mock('../../subscriptions/utils/checkout.js', async (orig) => ({ ...(await orig()), redirectToCheckout: (url) => redirect(url) }));

const { AddBusinessPage } = await import('./AddBusinessPage.jsx');

const plan = { key: 'retail-pro', name: 'Retail Pro', currency: 'USD', monthlyPriceCents: 9900, yearlyPriceCents: 99000, modules: ['catalog'], maxUsers: 15, maxBranches: 1, maxDevices: 4 };
const catalog = (stripe) => ({
  canAdd: true, trialDays: 14, payments: { stripe, mode: stripe ? 'test' : null },
  platforms: [
    { key: 'SUPERMARKET', name: 'Supermarket', engine: 'retail', engineName: 'Retail', launch: 'full', available: true, theme: {}, plans: [plan] },
    { key: 'HOSPITAL', name: 'Hospital', engine: 'health', engineName: 'Healthcare', launch: 'basic', available: false, theme: {}, plans: [] },
  ],
});

function renderPage() {
  const qc = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  return render(<QueryClientProvider client={qc}><MemoryRouter><AddBusinessPage /></MemoryRouter></QueryClientProvider>);
}

async function fill() {
  fireEvent.click(await screen.findByRole('radio', { name: /Supermarket/ }));
  fireEvent.click(screen.getByRole('radio', { name: /Retail Pro/ }));
  fireEvent.change(screen.getByLabelText('Business name'), { target: { value: 'Corner Mart' } });
}

describe('AddBusinessPage', () => {
  beforeEach(() => { vi.clearAllMocks(); businessesApi.create.mockResolvedValue({ id: 'b2', name: 'Corner Mart' }); });

  it('unavailable platforms cannot be picked', async () => {
    businessesApi.catalog.mockResolvedValue(catalog(false));
    renderPage();
    expect(await screen.findByRole('radio', { name: /Hospital/ })).toBeDisabled();
  });

  it('without Stripe: creates on the free trial and switches to the new business', async () => {
    businessesApi.catalog.mockResolvedValue(catalog(false));
    renderPage();
    await fill();
    fireEvent.click(screen.getByRole('button', { name: /Create business and start free trial/ }));
    expect(await screen.findByText('Corner Mart is ready.')).toBeInTheDocument();
    expect(businessesApi.create.mock.calls[0][0]).toMatchObject({ type: 'SUPERMARKET', name: 'Corner Mart', planKey: 'retail-pro', interval: 'MONTHLY', idempotencyKey: expect.any(String) });
    expect(auth.refreshBusinesses).toHaveBeenCalled();
    expect(auth.selectBusiness).toHaveBeenCalledWith('b2');
    expect(subscriptionsApi.startCheckout).not.toHaveBeenCalled();
    expect(screen.getByText(/Online card payment is not set up yet/)).toBeInTheDocument();
  });

  it('with Stripe: creates, switches, then opens Stripe Checkout for the chosen plan', async () => {
    businessesApi.catalog.mockResolvedValue(catalog(true));
    subscriptionsApi.startCheckout.mockResolvedValue({ checkoutUrl: 'https://checkout.stripe.com/c/pay/cs_test_1', sessionId: 'cs_test_1' });
    renderPage();
    await fill();
    fireEvent.click(screen.getByRole('radio', { name: 'Yearly' }));
    fireEvent.click(screen.getByRole('button', { name: /Create business and pay/ }));
    await waitFor(() => expect(redirect).toHaveBeenCalledWith('https://checkout.stripe.com/c/pay/cs_test_1'));
    expect(auth.selectBusiness).toHaveBeenCalledWith('b2');
    expect(subscriptionsApi.startCheckout).toHaveBeenCalledWith(expect.objectContaining({ planKey: 'retail-pro', interval: 'YEARLY' }));
    // Business is switched before checkout, so the checkout is for the new business.
    expect(auth.selectBusiness.mock.invocationCallOrder[0]).toBeLessThan(subscriptionsApi.startCheckout.mock.invocationCallOrder[0]);
  });

  it('shows the server error and keeps the form when creation fails', async () => {
    businessesApi.catalog.mockResolvedValue(catalog(false));
    businessesApi.create.mockRejectedValue(new Error('This plan is not available for the chosen platform.'));
    renderPage();
    await fill();
    fireEvent.click(screen.getByRole('button', { name: /Create business/ }));
    expect(await screen.findByRole('alert')).toHaveTextContent('This plan is not available');
    expect(auth.selectBusiness).not.toHaveBeenCalled();
  });
});
