import { describe, expect, it, vi } from 'vitest';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter, Route, Routes } from 'react-router-dom';

const register = vi.fn().mockResolvedValue({});
vi.mock('../../shared/auth/AuthContext.jsx', () => ({ useAuth: () => ({ register }) }));
const { Register } = await import('./Register.jsx');

const renderPage = () => render(
  <MemoryRouter initialEntries={['/register']}>
    <Routes><Route path="/register" element={<Register />} /><Route path="/dashboard" element={<p>dashboard</p>} /></Routes>
  </MemoryRouter>,
);

describe('Register page', () => {
  it('only the live platforms can be picked; the rest are marked coming soon', () => {
    renderPage();
    const select = screen.getByRole('combobox');
    const enabled = [...select.querySelectorAll('option')].filter((o) => !o.disabled).map((o) => o.value).sort();
    expect(enabled).toEqual(['COFFEE_SHOP', 'FAST_FOOD', 'HARDWARE_STORE', 'JUICE_CENTER', 'PUB_BAR', 'RESTAURANT', 'SUPERMARKET']);
    expect(select.querySelector('option[value=HOSPITAL]').textContent).toMatch(/coming soon/i);
    const health = screen.getByRole('button', { name: /Healthcare/ });
    expect(health.disabled).toBe(true);
    expect(health.textContent).toMatch(/Coming soon/);
    fireEvent.click(health);
    expect(select.value).toBe('RESTAURANT');
    expect(screen.queryByText(/Business Associate Agreement/)).toBeNull();
    fireEvent.click(screen.getByRole('button', { name: /Retail/ }));
    expect(select.value).toBe('SUPERMARKET');
  });
  it('sends the same register payload as before and goes to the dashboard', async () => {
    const { container } = renderPage();
    const [businessName, name] = container.querySelectorAll('input:not([type])');
    fireEvent.change(businessName, { target: { value: 'Blue Café' } });
    fireEvent.change(name, { target: { value: 'Ana' } });
    fireEvent.change(container.querySelector('input[type=email]'), { target: { value: 'ana@cafe.test' } });
    fireEvent.change(container.querySelector('input[type=password]'), { target: { value: 'Password123' } });
    fireEvent.click(container.querySelector('input[type=checkbox]'));
    fireEvent.submit(container.querySelector('form'));
    await waitFor(() => expect(screen.getByText('dashboard')).toBeTruthy());
    expect(register).toHaveBeenCalledWith(expect.objectContaining({
      accountName: 'Blue Café', businessName: 'Blue Café', name: 'Ana', email: 'ana@cafe.test', password: 'Password123',
      businessType: 'RESTAURANT', acceptTerms: true, acceptBaa: undefined,
    }));
  });
});
