import { describe, expect, it } from 'vitest';
import { render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { BUSINESS_TYPES, LAUNCHED_TYPE_KEYS } from '../../shared/config/businessTypes.js';
import { PLATFORMS, PLATFORM_STATUS, STATUS, platformsByStatus } from './data/platforms.js';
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
    expect(platformsByStatus(STATUS.LIVE).map((p) => p.slug).sort()).toEqual(['coffee-shop', 'fast-food', 'hardware-store', 'juice-center', 'pub-bar', 'restaurant', 'supermarket']);
  });
  it('marks as live exactly the platforms that sign-up accepts (launch full)', () => {
    expect(platformsByStatus(STATUS.LIVE).map((p) => p.key).sort()).toEqual([...LAUNCHED_TYPE_KEYS].sort());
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

describe('industries', () => {
  it('lists every platform once with a unique id, an emoji and its status from PLATFORM_STATUS', async () => {
    const { industryList } = await import('./data/industries.js');
    const list = industryList();
    expect(list).toHaveLength(19);
    expect(new Set(list.map((i) => i.key)).size).toBe(19);
    for (const e of ['food', 'retail', 'special', 'health']) expect(list.map((i) => i.key)).toContain(e);
    const items = list.flatMap((i) => i.items);
    const names = items.map((i) => i.name.toLowerCase());
    expect(new Set(names).size).toBe(names.length);
    for (const p of PLATFORMS) {
      const hit = items.filter((i) => i.to === `/services#${p.slug}`);
      expect(hit).toHaveLength(1);
      expect(hit[0].status).toBe(p.status);
    }
    const ids = items.map((i) => i.id);
    expect(new Set(ids).size).toBe(ids.length);
    for (const i of items) {
      expect(i.to).toBe(`/services#${i.id}`);
      expect(i.emoji).toBeTruthy();
      expect(i.status).toBe(PLATFORM_STATUS[i.id] || STATUS.SOON);
    }
    expect(Object.keys(PLATFORM_STATUS).sort()).toEqual([...ids].sort()); // the status config names every platform
    for (const i of items) { // full copy for every platform row on /services
      expect(i.tagline, i.id).toBeTruthy();
      expect(i.highlights.length, i.id).toBeGreaterThanOrEqual(3);
      expect(i.modules.length, i.id).toBeGreaterThan(0);
    }
    for (const ind of list) {
      expect(ind.image).toMatch(/^\/images\/[\w-]+\.png$/);
      expect(ind.needs.length).toBeGreaterThan(0);
    }
    expect(names).toEqual(expect.arrayContaining(['pharmacy', 'school management', 'auto garage', 'barber shop', 'software reseller', 'fast food']));
  });
  it('falls back to an icon panel when an industry image is missing', async () => {
    const { fireEvent } = await import('@testing-library/react');
    const { IndustryImage } = await import('./components/IndustryImage.jsx');
    const { container } = render(<IndustryImage src="/images/Missing.png" alt="Courier" icon="parcel" tint={{ from: '#000', to: '#111' }} />);
    expect(container.querySelector('img').getAttribute('src')).toBe('/images/web/Missing.webp');
    fireEvent.error(container.querySelector('img'));
    expect(container.querySelector('img').getAttribute('src')).toBe('/images/Missing.png');
    fireEvent.error(container.querySelector('img'));
    expect(container.querySelector('img')).toBeNull();
    expect(screen.getByRole('img', { name: 'Courier' })).toBeTruthy();
  });
  it('keeps the original industries first, the first roadmap batch next, later additions last', async () => {
    const { INDUSTRIES } = await import('./data/industries.js');
    const keys = INDUSTRIES.map((i) => i.key);
    expect(keys.slice(0, 9)).toEqual(['food', 'retail', 'special', 'health', 'transport', 'courier', 'hospitality', 'construction', 'packaging']);
    expect(INDUSTRIES.findIndex((i) => i.roadmap)).toBe(4);
  });
  it('renders a section and a nav chip for every industry', async () => {
    const { IndustriesPage } = await import('./pages/IndustriesPage.jsx');
    const { container } = render(<MemoryRouter><IndustriesPage /></MemoryRouter>);
    expect(container.querySelectorAll('nav[aria-label=Industries] a')).toHaveLength(19);
    expect(container.querySelectorAll('section[aria-labelledby^=ind-]')).toHaveLength(19);
  });
});
