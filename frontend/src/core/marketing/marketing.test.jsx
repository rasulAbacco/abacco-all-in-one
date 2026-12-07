import { describe, expect, it } from 'vitest';
import { render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { BUSINESS_TYPES } from '../../shared/config/businessTypes.js';
import { PLATFORMS, STATUS, platformsByStatus } from './data/platforms.js';
import { PricingPlans } from './components/PricingPlans.jsx';
import { PlatformCard } from './components/PlatformCard.jsx';
import { FALLBACK_PLANS } from './hooks/usePublicPlans.js';
import { safeReturnPath } from './pages/SignInPage.jsx';

describe('marketing platform catalogue', () => {
  it('lists every configured platform once, each with a status', () => {
    expect(PLATFORMS).toHaveLength(Object.keys(BUSINESS_TYPES).length);
    for (const p of PLATFORMS) expect(Object.values(STATUS)).toContain(p.status);
  });
  it('only marks the browser-tested platforms as live', () => {
    expect(platformsByStatus(STATUS.LIVE).map((p) => p.slug).sort()).toEqual(['restaurant', 'supermarket']);
  });
  it('offers sign-up only on live platforms', () => {
    const soon = PLATFORMS.find((p) => p.status === STATUS.SOON);
    const { unmount } = render(<MemoryRouter><PlatformCard platform={soon} /></MemoryRouter>);
    expect(screen.queryByText(/start free trial/i)).toBeNull();
    expect(screen.getByText('Coming soon')).toBeTruthy();
    unmount();
    render(<MemoryRouter><PlatformCard platform={platformsByStatus(STATUS.LIVE)[0]} /></MemoryRouter>);
    expect(screen.getByText(/start free trial/i)).toBeTruthy();
  });
});

describe('pricing', () => {
  it('sells only food and retail plans; coming-soon engines show no buy button or price', () => {
    render(<MemoryRouter><PricingPlans plans={FALLBACK_PLANS} /></MemoryRouter>);
    const sellable = FALLBACK_PLANS.filter((p) => !p.isTrial && (p.engines.includes('food') || p.engines.includes('retail')));
    expect(screen.getAllByText('Start 14-day free trial')).toHaveLength(sellable.length);
    expect(screen.queryByText('Clinic Pro')).toBeNull(); // listed by name only inside the coming-soon line
    expect(screen.getAllByText(/Get notified at launch/)).toHaveLength(2);
  });
});

describe('sign-in return address', () => {
  it('only returns to pages inside the app', () => {
    expect(safeReturnPath('/orders')).toBe('/orders');
    expect(safeReturnPath(undefined)).toBe('/dashboard');
    expect(safeReturnPath('//evil.example')).toBe('/dashboard');
    expect(safeReturnPath('https://evil.example')).toBe('/dashboard');
    expect(safeReturnPath('/login')).toBe('/dashboard');
    expect(safeReturnPath('/')).toBe('/dashboard');
  });
});
