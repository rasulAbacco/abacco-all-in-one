import { describe, expect, it, vi, beforeEach } from 'vitest';
import { fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { MemoryRouter, Route, Routes } from 'react-router-dom';

const selectBusiness = vi.fn().mockResolvedValue({});
const logout = vi.fn().mockResolvedValue({});
let auth;
vi.mock('../../shared/auth/AuthContext.jsx', () => ({ useAuth: () => auth }));
const { SelectBusiness, businessLook } = await import('./SelectBusiness.jsx');

const BUSINESSES = [
  { id: 'b1', name: 'ELVARON ENTERPRISES', type: 'RESTAURANT', engine: 'food', currency: 'USD', role: { name: 'Owner (Super Admin)' } },
  { id: 'b2', name: 'Fresh Flow', type: 'SUPERMARKET', engine: 'retail', role: { name: 'Owner (Super Admin)' } },
  { id: 'b3', name: 'My PUB & BAR', type: 'PUB_BAR', engine: 'food', role: { name: 'Manager' } },
];

const renderPage = () => render(
  <MemoryRouter initialEntries={['/select-business']}>
    <Routes>
      <Route path="/select-business" element={<SelectBusiness />} />
      <Route path="/dashboard" element={<p>dashboard</p>} />
      <Route path="/login" element={<p>login page</p>} />
    </Routes>
  </MemoryRouter>,
);

describe('Select business page', () => {
  beforeEach(() => {
    localStorage.clear();
    selectBusiness.mockClear();
    auth = { status: 'ready', user: { name: 'Abacco Admin' }, businesses: BUSINESSES, selectBusiness, logout };
  });

  it('lists every business with its platform and role, and keeps the "Choose a business" heading', () => {
    renderPage();
    expect(screen.getByRole('heading', { level: 1 }).textContent).toBe('Choose a business');
    const list = screen.getByRole('list', { name: 'Your businesses' });
    expect(within(list).getAllByRole('button')).toHaveLength(3);
    const pub = screen.getByTestId('business-b3');
    expect(pub.textContent).toMatch(/My PUB & BAR/);
    expect(pub.textContent).toMatch(/Pub & Bar/);
    expect(pub.textContent).toMatch(/Manager/);
  });

  it('matches each platform to its 3D model', () => {
    expect(businessLook(BUSINESSES[0]).model).toBe('/images/Food-drink.webp');
    expect(businessLook(BUSINESSES[1]).model).toBe('/images/Retail.webp');
    expect(businessLook({ type: 'HOTEL' }).model).toBe('/images/Hotels-resorts.webp');
    expect(businessLook({ type: 'DENTAL_CLINIC' }).model).toBe('/images/Healthcare.webp');
    expect(businessLook({ type: 'UNKNOWN', engine: 'nope' }).model).toBeNull();
  });

  it('previews the hovered business on the stage', () => {
    renderPage();
    const stage = screen.getByTestId('business-preview');
    expect(stage.textContent).toMatch(/ELVARON ENTERPRISES/);
    fireEvent.mouseEnter(screen.getByTestId('business-b2'));
    expect(stage.textContent).toMatch(/Fresh Flow/);
    expect(screen.getByTestId('business-b2').getAttribute('aria-current')).toBe('true');
  });

  it('starts on the last used business', () => {
    localStorage.setItem('abacco.business', 'b3');
    renderPage();
    expect(screen.getByTestId('business-preview').textContent).toMatch(/My PUB & BAR/);
    expect(screen.getByTestId('business-b3').textContent).toMatch(/Last used/);
  });

  it('opens the chosen business dashboard (card or stage button)', async () => {
    renderPage();
    fireEvent.click(screen.getByTestId('business-b2'));
    await waitFor(() => expect(screen.getByText('dashboard')).toBeTruthy());
    expect(selectBusiness).toHaveBeenCalledWith('b2');
  });

  it('shows the error and lets the user try again when opening fails', async () => {
    selectBusiness.mockRejectedValueOnce(new Error('Business is suspended'));
    renderPage();
    fireEvent.click(screen.getByTestId('open-dashboard'));
    expect(await screen.findByRole('alert')).toHaveProperty('textContent', 'Business is suspended');
    expect(screen.getByTestId('business-b1').disabled).toBe(false);
  });

  it('explains when the user has no business access', () => {
    auth = { ...auth, businesses: [] };
    renderPage();
    expect(screen.getByText(/no active business access/)).toBeTruthy();
  });

  it('sends signed-out visitors to the login page', () => {
    auth = { ...auth, status: 'anonymous', businesses: [] };
    renderPage();
    expect(screen.getByText('login page')).toBeTruthy();
  });

  it('filters a long list with search', () => {
    auth = { ...auth, businesses: [...BUSINESSES, ...['c', 'd', 'e'].map((x) => ({ id: x, name: `Shop ${x}`, type: 'COFFEE_SHOP', role: { name: 'Owner' } }))] };
    renderPage();
    fireEvent.change(screen.getByLabelText('Search businesses'), { target: { value: 'fresh' } });
    expect(within(screen.getByRole('list', { name: 'Your businesses' })).getAllByRole('button')).toHaveLength(1);
  });
});
