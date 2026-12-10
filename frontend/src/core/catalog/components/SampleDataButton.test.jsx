import { beforeEach, describe, expect, it, vi } from 'vitest';
import { fireEvent, render, screen } from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';

const auth = { can: vi.fn(() => true), ent: { engine: 'food' } };
vi.mock('../../../shared/auth/AuthContext.jsx', () => ({ useAuth: () => auth }));
const catalogApi = { sampleInfo: vi.fn(), loadSample: vi.fn() };
vi.mock('../api/catalog.api.js', () => ({ catalogApi }));

const { SampleDataButton } = await import('./SampleDataButton.jsx');

function renderButton(props = {}) {
  const qc = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  return render(<QueryClientProvider client={qc}><SampleDataButton {...props} /></QueryClientProvider>);
}

describe('SampleDataButton', () => {
  beforeEach(() => { vi.clearAllMocks(); auth.can.mockReturnValue(true); });

  it('offers the sample menu and loads it', async () => {
    catalogApi.sampleInfo.mockResolvedValue({ available: true, platform: 'Pub & bar', items: 54, ingredients: 18, loaded: 0 });
    catalogApi.loadSample.mockResolvedValue({ platform: 'Pub & bar', products: 54, ingredients: 18, recipes: 29, skipped: 0 });
    renderButton({ big: true });
    fireEvent.click(await screen.findByRole('button', { name: /Load sample menu \(54 items\)/ }));
    expect(screen.getByText(/plus 18 stocked ingredients with recipes/)).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Load 54 items' }));
    expect(await screen.findByRole('status')).toHaveTextContent('Added 54 items, 18 ingredients and 29 recipes.');
    expect(catalogApi.loadSample).toHaveBeenCalledTimes(1);
  });

  it('is hidden when everything is loaded, when the platform has none, or without permission', async () => {
    catalogApi.sampleInfo.mockResolvedValue({ available: true, platform: 'Coffee shop', items: 55, loaded: 55 });
    const a = renderButton();
    await new Promise((r) => setTimeout(r, 20));
    expect(a.container).toBeEmptyDOMElement();
    a.unmount();
    auth.can.mockReturnValue(false);
    const b = renderButton();
    await new Promise((r) => setTimeout(r, 20));
    expect(b.container).toBeEmptyDOMElement();
    expect(catalogApi.sampleInfo).toHaveBeenCalledTimes(1);
  });
});
