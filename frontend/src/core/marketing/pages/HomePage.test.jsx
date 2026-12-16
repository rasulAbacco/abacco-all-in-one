import { describe, expect, it } from 'vitest';
import { render, screen, within } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { HomePage } from './HomePage.jsx';
import { industryList } from '../data/industries.js';
import { HOME_SLOTS, homeImage } from '../data/homeMedia.js';
import { TESTIMONIALS } from '../data/home.js';

const renderHome = () => render(<MemoryRouter><HomePage /></MemoryRouter>);

describe('home page', () => {
  it('shows every section heading', () => {
    renderHome();
    for (const name of [/grow your business/i, /billing platforms/i, /counter to growth/i, /everything your business/i, /start on now/i, /three simple steps/i, /a growth partner/i, /ready to transform/i]) {
      expect(screen.getByRole('heading', { name })).toBeTruthy();
    }
  });

  it('puts every industry in the carousel, each linking to its section on /industries', () => {
    renderHome();
    const carousel = screen.getByRole('region', { name: 'Industries' });
    const industries = industryList();
    expect(within(carousel).getAllByRole('listitem')).toHaveLength(industries.length);
    for (const ind of industries) expect(carousel.querySelector(`a[href="/industries#${ind.key}"]`)).toBeTruthy();
  });

  it('never shows invented reviews: commitments appear until real testimonials are added', () => {
    renderHome();
    if (TESTIMONIALS.length === 0) {
      expect(screen.getByRole('heading', { name: /your trust/i })).toBeTruthy();
      expect(screen.queryByRole('region', { name: 'Customer stories' })).toBeNull();
    }
  });

  it('falls back to placeholders for 3D slots that have no image yet', () => {
    for (const slot of HOME_SLOTS) expect(homeImage(slot) === null || typeof homeImage(slot) === 'string').toBe(true);
    expect(homeImage('no-such-slot')).toBeNull();
  });
});
