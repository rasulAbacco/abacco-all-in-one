import { Suspense, useEffect, useState } from 'react';
import { Link, NavLink, Outlet, useLocation } from 'react-router-dom';
import { useAuth } from '../shared/auth/AuthContext.jsx';
import { useShellStore } from '../store/session.store.js';
import { MkIcon } from '../core/marketing/components/MkIcon.jsx';
import { mk } from '../core/marketing/components/ui.js';
import { COMPANY } from '../core/marketing/data/company.js';
import '../core/marketing/marketing.css';

export const PUBLIC_NAV = [
  { to: '/', label: 'Home', end: true },
  { to: '/services', label: 'Platforms' },
  { to: '/industries', label: 'Industries' },
  { to: '/features', label: 'Features' },
  { to: '/pricing', label: 'Pricing' },
  { to: '/why-choose-us', label: 'Why us' },
  { to: '/about', label: 'About' },
  { to: '/help', label: 'Help' },
];

/** Abacco logo mark (from the brand logo) + wordmark; the wordmark follows the theme. */
export function BrandMark({ light = false }) {
  return (
    <Link to="/" className="flex items-center gap-2.5" aria-label="Abacco home">
      <img src="/brand/abacco-mark.webp" alt="" width="34" height="45" className="h-9 w-auto drop-shadow-[0_6px_12px_rgba(19,48,122,.35)]" />
      <span className="leading-none">
        <span className={`block text-[19px] font-bold tracking-[-0.02em] ${light ? 'text-white' : 'text-[#0A1A3F] dark:text-white'}`}>Abacco</span>
        <span className={`mt-1 block text-[9.5px] font-semibold tracking-[0.16em] uppercase ${light ? 'text-[#AFC2FF]' : 'text-[#2F5BEA] dark:text-[#8EA8FF]'}`}>All In One Billing</span>
      </span>
    </Link>
  );
}

export function ThemeToggle({ className = '' }) {
  const { theme, toggleTheme } = useShellStore();
  const dark = theme === 'dark';
  return (
    <button type="button" onClick={toggleTheme} data-testid="public-theme-toggle" aria-label={dark ? 'Switch to light mode' : 'Switch to dark mode'} title={dark ? 'Light mode' : 'Dark mode'}
      className={`mk-btn grid h-9 w-9 place-items-center rounded-lg border border-[#DDE2EA] bg-white text-slate-600 transition hover:border-[#A9B4C6] hover:text-[#13307A] dark:border-white/10 dark:bg-white/[.04] dark:text-amber-300 dark:hover:bg-white/10 ${className}`}>
      <MkIcon name={dark ? 'sun' : 'moon'} className="h-[18px] w-[18px]" />
    </button>
  );
}

/** Scroll to the top on page change, or to the #anchor when the link has one. */
function useScrollRestore() {
  const { pathname, hash } = useLocation();
  useEffect(() => {
    if (hash) {
      const el = document.getElementById(hash.slice(1));
      if (el) { setTimeout(() => el.scrollIntoView({ behavior: 'smooth', block: 'start' }), 60); return; }
    }
    window.scrollTo(0, 0);
  }, [pathname, hash]);
}

function Header() {
  const { status } = useAuth();
  const [open, setOpen] = useState(false);
  const [scrolled, setScrolled] = useState(false);
  const { pathname } = useLocation();
  useEffect(() => setOpen(false), [pathname]);
  useEffect(() => {
    const on = () => setScrolled(window.scrollY > 8);
    on();
    window.addEventListener('scroll', on, { passive: true });
    return () => window.removeEventListener('scroll', on);
  }, []);
  const signedIn = status === 'ready';
  const link = ({ isActive }) => `mk-navlink px-1.5 py-2 text-[13.5px] font-medium whitespace-nowrap transition xl:px-3 xl:text-[14px] ${isActive ? 'text-[#0A1A3F] dark:text-white' : 'text-slate-500 hover:text-[#0A1A3F] dark:text-[#A3ADC2] dark:hover:text-white'}`;
  return (
    <header className={`fixed inset-x-0 top-0 z-50 transition-all ${scrolled || open ? 'border-b border-[#DDE2EA]/80 bg-white/85 backdrop-blur-xl dark:border-white/[.07] dark:bg-[#070B17]/85' : 'border-b border-transparent bg-transparent'}`}>
      <div className={`${mk.container} flex h-[72px] items-center justify-between gap-4`}>
        <BrandMark />
        <nav aria-label="Main" className="hidden min-w-0 items-center lg:flex">
          {PUBLIC_NAV.map((n) => <NavLink key={n.to} to={n.to} end={n.end} className={link}>{n.label}</NavLink>)}
        </nav>
        <div className="flex shrink-0 items-center gap-2">
          <ThemeToggle />
          {signedIn ? (
            <Link to="/dashboard" className={`${mk.btnPrimary} !px-4 !py-2 whitespace-nowrap max-sm:!hidden`}><MkIcon name="dashboard" className="h-4 w-4" />Open dashboard</Link>
          ) : (
            <>
              <Link to="/login" className="hidden rounded-lg px-3.5 py-2 text-sm font-semibold text-[#0A1A3F] transition hover:bg-[#EEF1F6] sm:inline-flex dark:text-white dark:hover:bg-white/10">Sign in</Link>
              <Link to="/register" className={`${mk.btnPrimary} !px-4 !py-2 whitespace-nowrap max-md:!hidden`}>Start free trial</Link>
            </>
          )}
          <button type="button" className="grid h-9 w-9 place-items-center rounded-lg border border-[#DDE2EA] text-slate-700 lg:hidden dark:border-white/10 dark:text-white" aria-label={open ? 'Close menu' : 'Open menu'} aria-expanded={open} aria-controls="mk-mobile-nav" onClick={() => setOpen((o) => !o)}>
            <MkIcon name={open ? 'close' : 'menu'} />
          </button>
        </div>
      </div>
      {open && (
        <nav id="mk-mobile-nav" aria-label="Mobile" className="border-t border-slate-200/70 px-5 pt-3 pb-6 lg:hidden dark:border-white/10">
          <div className="grid gap-1">
            {PUBLIC_NAV.map((n) => <NavLink key={n.to} to={n.to} end={n.end} className={({ isActive }) => `rounded-lg px-4 py-3 text-base font-medium ${isActive ? 'bg-[#EEF1F6] text-[#0A1A3F] dark:bg-white/10 dark:text-white' : 'text-slate-700 dark:text-slate-200'}`}>{n.label}</NavLink>)}
          </div>
          <div className="mt-4 grid gap-2 sm:grid-cols-2">
            {signedIn ? <Link to="/dashboard" className={mk.btnPrimary}>Open dashboard</Link> : (
              <><Link to="/login" className={mk.btnGhost}>Sign in</Link><Link to="/register" className={mk.btnPrimary}>Start free trial</Link></>
            )}
          </div>
        </nav>
      )}
    </header>
  );
}

function Footer() {
  const col = 'text-sm text-[#A9B4C6] transition hover:text-white';
  return (
    <footer className="relative overflow-hidden bg-[#0A1A3F] text-slate-300 dark:bg-[#050812] dark:border-t dark:border-white/[.06]">
      <div className="pointer-events-none absolute inset-0 bg-[radial-gradient(50%_60%_at_10%_0%,rgba(47,91,234,.22),transparent),radial-gradient(30%_50%_at_100%_100%,rgba(197,204,216,.08),transparent)]" />
      <div className={`${mk.container} relative grid gap-12 py-16 md:grid-cols-2 lg:grid-cols-[1.4fr_1fr_1fr_1.4fr]`}>
        <div>
          <BrandMark light />
          <p className="mt-5 max-w-xs text-sm leading-relaxed text-slate-400">The all-in-one POS, billing and business management platform by {COMPANY.legalName}. {COMPANY.tagline}.</p>
        </div>
        <div>
          <h2 className="text-xs font-semibold tracking-[0.18em] text-white uppercase">Product</h2>
          <ul className="mt-5 space-y-3">
            {[['/services', 'Platforms'], ['/industries', 'Industries'], ['/features', 'Features'], ['/pricing', 'Pricing'], ['/login', 'Sign in']].map(([to, l]) => <li key={to}><Link to={to} className={col}>{l}</Link></li>)}
          </ul>
        </div>
        <div>
          <h2 className="text-xs font-semibold tracking-[0.18em] text-white uppercase">Company</h2>
          <ul className="mt-5 space-y-3">
            {[['/about', 'About us'], ['/why-choose-us', 'Why choose us'], ['/help', 'Help & support']].map(([to, l]) => <li key={to}><Link to={to} className={col}>{l}</Link></li>)}
            <li><a href={COMPANY.website} target="_blank" rel="noopener noreferrer" className={col}>abaccotech.com</a></li>
          </ul>
        </div>
        <div>
          <h2 className="text-xs font-semibold tracking-[0.18em] text-white uppercase">Contact</h2>
          <ul className="mt-5 space-y-4 text-sm">
            <li><a href={`mailto:${COMPANY.email}`} className="flex gap-3 text-slate-400 hover:text-white"><MkIcon name="mail" className="mt-0.5 h-4 w-4 shrink-0 text-[#C5CCD8]" />{COMPANY.email}</a></li>
            <li><a href={COMPANY.phoneHref} className="flex gap-3 text-slate-400 hover:text-white"><MkIcon name="phone" className="mt-0.5 h-4 w-4 shrink-0 text-[#C5CCD8]" />{COMPANY.phone}</a></li>
            <li><a href={COMPANY.mapUrl} target="_blank" rel="noopener noreferrer" className="flex gap-3 text-slate-400 hover:text-white"><MkIcon name="pin" className="mt-0.5 h-4 w-4 shrink-0 text-[#C5CCD8]" />{COMPANY.address}</a></li>
          </ul>
        </div>
      </div>
      <div className="relative border-t border-white/10">
        <div className={`${mk.container} flex flex-col items-center justify-between gap-3 py-6 text-xs text-slate-500 sm:flex-row`}>
          <p>© {new Date().getFullYear()} {COMPANY.legalName}. All rights reserved.</p>
          <div className="flex gap-5">{COMPANY.policies.map((p) => <a key={p.href} href={p.href} target="_blank" rel="noopener noreferrer" className="hover:text-white">{p.label}</a>)}</div>
        </div>
      </div>
    </footer>
  );
}

/** Public website layout: its own header, footer and theme surface; no session required. */
export function PublicLayout() {
  const { theme } = useShellStore();
  const { pathname } = useLocation();
  useScrollRestore();
  return (
    <div data-testid="public-site" className={`mk-root min-h-screen bg-white text-[#0A1A3F] antialiased dark:bg-[#070B17] dark:text-slate-100 ${theme === 'dark' ? 'pos-dark' : 'pos-light'}`}>
      <a href="#main" className="sr-only focus:not-sr-only focus:fixed focus:top-3 focus:left-3 focus:z-[60] focus:rounded-lg focus:bg-white focus:px-4 focus:py-2 focus:text-sm focus:shadow">Skip to content</a>
      <Header />
      <main id="main"><Suspense fallback={<div className="min-h-[70vh]" />}><div key={pathname} className="mk-page"><Outlet /></div></Suspense></main>
      <Footer />
    </div>
  );
}
