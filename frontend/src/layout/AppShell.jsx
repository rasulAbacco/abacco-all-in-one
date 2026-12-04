import { useEffect, useMemo, useRef, useState } from 'react';
import { NavLink, Outlet, useLocation, useNavigate } from 'react-router-dom';
import { useAuth } from '../shared/auth/AuthContext.jsx';
import { session } from '../shared/api/client.js';
import { navFor } from '../shared/config/navigation.js';
import { Icon } from '../shared/ui/icons.jsx';
import { StatusPill } from '../offline/StatusPill.jsx';
import { clearOfflineData } from '../offline/db.js';
import { flushOutbox } from '../offline/outbox.js';
import { useShellStore } from '../store/session.store.js';

const cx = (...c) => c.filter(Boolean).join(' ');

function PlanBanner({ plan }) {
  if (!plan || ['ACTIVE', 'TRIAL'].includes(plan.state) && !(plan.state === 'TRIAL' && plan.daysLeft <= 3)) return null;
  const msg = {
    TRIAL: `Your free trial ends in ${plan.daysLeft} day${plan.daysLeft === 1 ? '' : 's'}.`,
    GRACE: 'Your plan has expired. Everything still works during the grace period. Renew to avoid interruption.',
    LIMITED: 'Your plan has expired. Selling continues, but catalogue and back-office changes are paused until you renew.',
    SUSPENDED: 'Your plan has expired and this business is deactivated. Contact your Super Admin or Admin.',
    CANCELLED: 'This subscription was cancelled.',
  }[plan.state];
  const tone = plan.state === 'TRIAL' || plan.state === 'GRACE'
    ? 'bg-amber-50 text-amber-900 border-amber-200 dark:bg-amber-500/10 dark:text-amber-200 dark:border-amber-500/30'
    : 'bg-red-50 text-red-900 border-red-200 dark:bg-red-500/10 dark:text-red-200 dark:border-red-500/30';
  return (
    <div role="status" className={`flex items-center gap-2 border-b px-4 py-2 text-sm md:px-6 ${tone}`}>
      <Icon name="card" className="h-4 w-4 shrink-0" />
      <span>{msg} {plan.state !== 'CANCELLED' && <NavLink to="/subscription" className="font-medium underline">Plan &amp; billing</NavLink>}</span>
    </div>
  );
}

const ADD_BUSINESS = '__add_business__';
const DARK_READY_ENGINES = ['food', 'retail'];

/**
 * Colours of the shell chrome per theme. The sidebar and top bar follow the theme toggle; so does page content for
 * food- and retail-engine businesses (.pos-dark on the content area turns on the pages' `dark:` styles). Other
 * engines keep light page content until their screens are dark-ready. --accent (platform config) marks the active item,
 * --brand stays for content.
 */
const TONES = {
  dark: {
    aside: 'border-white/[0.06] bg-gradient-to-b from-[#0d211a] via-[#0f2a21] to-[#0b1c16] text-slate-300',
    head: 'border-white/[0.06]',
    title: 'text-white', sub: 'text-emerald-100/50',
    search: 'border-white/10 bg-white/[0.04] text-slate-100 placeholder:text-slate-400/70 focus:border-[var(--accent)] focus:bg-white/[0.07]',
    section: 'text-emerald-100/40', divider: 'bg-white/10',
    link: 'text-slate-300 hover:bg-white/[0.06] hover:text-white',
    active: 'bg-white/[0.09] text-white shadow-[inset_0_1px_0_rgba(255,255,255,0.04)]',
    icon: 'text-slate-400 group-hover:text-slate-200',
    add: 'border-white/15 text-slate-300 hover:border-[var(--accent)] hover:bg-white/[0.06] hover:text-white',
    foot: 'border-white/[0.06] bg-black/10',
    header: 'border-white/[0.06] bg-[#0f241c]/95 text-slate-100',
    btn: 'border-white/10 text-slate-300 hover:bg-white/[0.07] hover:text-white',
    select: 'border-white/10 bg-white/[0.05] text-slate-100 hover:bg-white/[0.08] [&>option]:text-slate-900',
    muted: 'text-slate-400',
    menu: 'border-white/10 bg-[#11271f] text-slate-100 shadow-black/40', menuHead: 'border-white/[0.06]', menuSub: 'text-slate-400',
    signOut: 'text-red-300 hover:bg-red-500/10',
  },
  light: {
    aside: 'border-slate-200 bg-white text-slate-600',
    head: 'border-slate-100',
    title: 'text-slate-900', sub: 'text-slate-500',
    search: 'border-slate-200 bg-slate-50 text-slate-800 placeholder:text-slate-400 focus:border-[var(--accent)] focus:bg-white',
    section: 'text-slate-500', divider: 'bg-slate-200',
    link: 'text-slate-600 hover:bg-slate-100 hover:text-slate-900',
    active: 'bg-[var(--accent)]/10 text-slate-900 font-semibold',
    icon: 'text-slate-400 group-hover:text-slate-600',
    add: 'border-slate-300 text-slate-600 hover:border-[var(--accent)] hover:bg-slate-50 hover:text-slate-900',
    foot: 'border-slate-100 bg-slate-50/60',
    header: 'border-slate-200 bg-white/90 text-slate-900',
    btn: 'border-slate-200 text-slate-600 hover:bg-slate-100 hover:text-slate-900',
    select: 'border-slate-200 bg-white text-slate-800 hover:bg-slate-50',
    muted: 'text-slate-500',
    menu: 'border-slate-200 bg-white text-slate-800 shadow-slate-900/10', menuHead: 'border-slate-100', menuSub: 'text-slate-500',
    signOut: 'text-red-600 hover:bg-red-50',
  },
};

const initials = (name = '') => name.trim().split(/\s+/).slice(0, 2).map((w) => w[0]?.toUpperCase() || '').join('') || 'A';

function SideLink({ to, icon, label, collapsed, t, onNavigate, end }) {
  return (
    <NavLink to={to} end={end} onClick={onNavigate} title={collapsed ? label : undefined}
      className={({ isActive }) => cx('group relative mb-0.5 flex items-center gap-3 rounded-xl py-2 text-[13.5px] transition-colors', collapsed ? 'justify-center px-0' : 'px-3', isActive ? t.active : t.link)}>
      {({ isActive }) => (
        <>
          {isActive && <span aria-hidden className="absolute left-0 top-1/2 h-5 w-1 -translate-y-1/2 rounded-r-full bg-[var(--accent)]" />}
          <Icon name={icon} className={cx('h-[18px] w-[18px] shrink-0 transition-colors', isActive ? 'text-[var(--accent)]' : t.icon)} />
          {!collapsed && <span className="truncate">{label}</span>}
        </>
      )}
    </NavLink>
  );
}

function UserMenu({ user, roleName, t, onSignOut }) {
  const [open, setOpen] = useState(false);
  const ref = useRef(null);
  useEffect(() => {
    if (!open) return undefined;
    const close = (e) => { if (!ref.current?.contains(e.target)) setOpen(false); };
    const esc = (e) => { if (e.key === 'Escape') setOpen(false); };
    document.addEventListener('mousedown', close); document.addEventListener('keydown', esc);
    return () => { document.removeEventListener('mousedown', close); document.removeEventListener('keydown', esc); };
  }, [open]);
  return (
    <div className="relative" ref={ref}>
      <button type="button" data-testid="user-menu" aria-haspopup="menu" aria-expanded={open} onClick={() => setOpen((o) => !o)}
        className={cx('flex items-center gap-2 rounded-xl border py-1 pl-1 pr-2 transition-colors', t.btn)}>
        <span className="grid h-7 w-7 place-items-center rounded-lg bg-gradient-to-br from-[var(--accent)] to-emerald-800 text-xs font-semibold text-white">{initials(user?.name)}</span>
        <span className="hidden min-w-0 text-left leading-tight lg:block">
          <span className="block max-w-[10rem] truncate text-[13px] font-medium">{user?.name}</span>
          <span className={cx('block max-w-[10rem] truncate text-[11px]', t.muted)}>{roleName}</span>
        </span>
        <Icon name="chevron" className={cx('hidden h-3.5 w-3.5 transition-transform lg:block', open && 'rotate-180')} />
      </button>
      {open && (
        <div role="menu" className={cx('absolute right-0 z-50 mt-2 w-60 overflow-hidden rounded-2xl border shadow-xl', t.menu)}>
          <div className={cx('flex items-center gap-3 border-b px-4 py-3', t.menuHead)}>
            <span className="grid h-9 w-9 place-items-center rounded-xl bg-gradient-to-br from-[var(--accent)] to-emerald-800 text-sm font-semibold text-white">{initials(user?.name)}</span>
            <div className="min-w-0"><div className="truncate text-sm font-semibold">{user?.name}</div><div className={cx('truncate text-xs', t.menuSub)}>{user?.email || roleName}</div></div>
          </div>
          <div className="p-1.5">
            <button type="button" role="menuitem" onClick={onSignOut} className={cx('flex w-full items-center gap-2.5 rounded-lg px-3 py-2 text-sm', t.signOut)}>
              <Icon name="logout" className="h-4 w-4" />Sign out
            </button>
          </div>
        </div>
      )}
    </div>
  );
}

/** Back-office shell: themed sidebar from navigation config, business switcher, plan banner, offline status. */
export function AppShell() {
  const { ent, user, businesses, can, logout, selectBusiness } = useAuth();
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState('');
  const { theme: shellTheme, collapsed: railPref, toggleTheme, toggleCollapsed } = useShellStore();
  const nav = navFor(ent, can);
  const navigate = useNavigate();
  const { pathname } = useLocation();
  const theme = ent?.typeConfig?.theme || {};
  const t = TONES[shellTheme];
  // The rail is a desktop option; the mobile drawer always shows labels.
  const collapsed = railPref && !open;
  // Page content follows the theme for engines whose screens are dark-ready: food (Restaurant, Pub & bar, Coffee
  // shop, Juice center) and retail (Supermarket, Hardware, Sports, Fruits & veggies share the same screens).
  const darkContent = shellTheme === 'dark' && DARK_READY_ENGINES.includes(ent?.engine);

  const items = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return nav;
    const hits = nav.filter((n) => n.section || n.label.toLowerCase().includes(q));
    return hits.filter((n, i) => !n.section || (hits[i + 1] && !hits[i + 1].section));
  }, [nav, query]);

  const current = pathname.startsWith('/dashboard') ? { label: 'Dashboard', icon: 'dashboard' }
    : pathname.startsWith('/businesses/new') ? { label: 'Add business', icon: 'plus' }
      : nav.filter((n) => n.to && (pathname === n.to || pathname.startsWith(`${n.to}/`))).sort((a, b) => b.to.length - a.to.length)[0];
  const roleName = ent?.role?.name || ent?.role || '';
  const close = () => setOpen(false);
  // Send any queued offline sales first; whatever cannot be sent now stays queued (clearOfflineData keeps it).
  const signOut = async () => { const bid = session.getBusiness(); if (bid) await flushOutbox(bid).catch(() => {}); await clearOfflineData(); await logout(); navigate('/login'); };

  return (
    <div className={cx('flex min-h-screen', darkContent ? 'bg-[#0e1110]' : 'bg-slate-50')} style={{ '--brand': theme.primary || '#0F172A', '--accent': theme.accent || '#3FA34D' }}>
      <aside aria-label="Main navigation"
        className={cx('fixed inset-y-0 left-0 z-40 flex w-72 flex-col border-r transition-[transform,width] duration-200 md:sticky md:top-0 md:h-screen md:translate-x-0', collapsed ? 'md:w-[4.5rem]' : 'md:w-64', open ? 'translate-x-0 shadow-2xl' : '-translate-x-full', t.aside)}>
        <div className={cx('flex h-16 shrink-0 items-center gap-3 border-b', collapsed ? 'justify-center px-2' : 'px-4', t.head)}>
          <span className="grid h-9 w-9 shrink-0 place-items-center rounded-xl bg-gradient-to-br from-[var(--accent)] to-emerald-800 text-sm font-bold text-white shadow-lg shadow-emerald-900/30">{initials(ent?.businessName)}</span>
          {!collapsed && (
            <div className="min-w-0 flex-1">
              <div className={cx('truncate text-sm font-semibold', t.title)}>{ent?.businessName}</div>
              <div className={cx('truncate text-xs', t.sub)}>{ent?.typeConfig?.name}</div>
            </div>
          )}
          {open && <button type="button" className={cx('grid h-8 w-8 place-items-center rounded-lg border md:hidden', t.btn)} onClick={close} aria-label="Close menu"><Icon name="x" /></button>}
        </div>
        {!collapsed && (
          <div className="px-3 pt-3">
            <label className="relative block">
              <span className="sr-only">Search menu</span>
              <Icon name="search" className={cx('pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2', t.muted)} />
              <input type="search" value={query} onChange={(e) => setQuery(e.target.value)} placeholder="Search menu"
                className={cx('h-9 w-full rounded-xl border pl-9 pr-3 text-sm outline-none transition-colors', t.search)} />
            </label>
          </div>
        )}
        <nav className={cx('min-h-0 flex-1 overflow-y-auto py-3', collapsed ? 'px-2' : 'px-3')}>
          {!query && <SideLink to="/dashboard" icon="dashboard" label="Dashboard" collapsed={collapsed} t={t} onNavigate={close} />}
          {items.map((n) => (n.section
            ? (collapsed
              ? <div key={n.section} aria-hidden className={cx('mx-3 my-3 h-px', t.divider)} />
              : <div key={n.section} className={cx('px-3 pb-1.5 pt-4 text-[11px] font-semibold uppercase tracking-[0.08em]', t.section)}>{n.section}</div>)
            : <SideLink key={n.to} to={n.to} icon={n.icon} label={n.label} collapsed={collapsed} t={t} onNavigate={close} />))}
          {query && items.length === 0 && <p className={cx('px-3 py-6 text-center text-sm', t.muted)}>No menu items match “{query}”.</p>}
        </nav>
        {user?.isOwner && (
          <div className={cx('shrink-0 border-t p-3', t.foot)}>
            <NavLink to="/businesses/new" onClick={close} title={collapsed ? 'Add business' : undefined}
              className={({ isActive }) => cx('flex items-center gap-2 rounded-xl border border-dashed py-2 text-sm font-medium transition-colors', collapsed ? 'justify-center px-0' : 'px-3', isActive ? 'border-[var(--accent)] bg-[var(--accent)] text-white' : t.add)}>
              <Icon name="plus" className="h-4 w-4 shrink-0" />{!collapsed && 'Add business'}
            </NavLink>
          </div>
        )}
      </aside>
      {open && <div className="fixed inset-0 z-30 bg-slate-900/40 backdrop-blur-[2px] md:hidden" onClick={close} />}
      <div className="flex min-w-0 flex-1 flex-col">
        <header className={cx('sticky top-0 z-20 flex h-16 shrink-0 items-center gap-2 border-b px-3 backdrop-blur md:gap-3 md:px-6', t.header)}>
          <button type="button" className={cx('grid h-9 w-9 place-items-center rounded-xl border md:hidden', t.btn)} onClick={() => setOpen(true)} aria-label="Open menu"><Icon name="menu" className="h-[18px] w-[18px]" /></button>
          <button type="button" data-testid="sidebar-collapse" className={cx('hidden h-9 w-9 place-items-center rounded-xl border md:grid', t.btn)} onClick={toggleCollapsed}
            aria-label={railPref ? 'Expand sidebar' : 'Collapse sidebar'} title={railPref ? 'Expand sidebar' : 'Collapse sidebar'}>
            <Icon name={railPref ? 'panelOpen' : 'panelClose'} className="h-[18px] w-[18px]" />
          </button>
          {current && (
            <div className="hidden min-w-0 items-center gap-2 lg:flex">
              <span className="grid h-8 w-8 place-items-center rounded-lg bg-[var(--accent)]/15 text-[var(--accent)]"><Icon name={current.icon} className="h-4 w-4" /></span>
              <span className="truncate text-[15px] font-semibold">{current.label}</span>
            </div>
          )}
          {(businesses.length > 1 || user?.isOwner) && (
            <label className="relative ml-auto min-w-0 lg:ml-4">
              <span className="sr-only">Switch business</span>
              <Icon name="store" className={cx('pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2', t.muted)} />
              <select aria-label="Switch business" className={cx('h-9 w-full max-w-[15rem] cursor-pointer appearance-none truncate rounded-xl border pl-9 pr-8 text-sm font-medium outline-none transition-colors focus:border-[var(--accent)]', t.select)}
                value={ent?.businessId || ''} onChange={async (e) => {
                  if (e.target.value === ADD_BUSINESS) { navigate('/businesses/new'); return; }
                  await selectBusiness(e.target.value); navigate('/dashboard');
                }}>
                {businesses.map((b) => <option key={b.id} value={b.id}>{b.name}</option>)}
                {user?.isOwner && <option value={ADD_BUSINESS}>+ Add business…</option>}
              </select>
              <Icon name="chevronsUpDown" className={cx('pointer-events-none absolute right-2.5 top-1/2 h-4 w-4 -translate-y-1/2', t.muted)} />
            </label>
          )}
          <div className="flex-1" />
          <span className="hidden sm:inline-flex"><StatusPill /></span>
          <button type="button" data-testid="theme-toggle" className={cx('grid h-9 w-9 shrink-0 place-items-center rounded-xl border', t.btn)} onClick={toggleTheme}
            aria-label={shellTheme === 'dark' ? 'Light theme' : 'Dark theme'} title={shellTheme === 'dark' ? 'Light theme' : 'Dark theme'}>
            <Icon name={shellTheme === 'dark' ? 'sun' : 'moon'} className={cx('h-[18px] w-[18px]', shellTheme === 'dark' ? 'text-amber-300' : 'text-slate-600')} />
          </button>
          <UserMenu user={user} roleName={roleName} t={t} onSignOut={signOut} />
        </header>
        <div data-testid="shell-content" className={cx('flex min-w-0 flex-1 flex-col', darkContent && 'pos-dark bg-[#0e1110] text-slate-100')}>
          <PlanBanner plan={ent?.plan} />
          <main className="min-w-0 flex-1 p-4 md:p-6"><Outlet /></main>
        </div>
      </div>
    </div>
  );
}
