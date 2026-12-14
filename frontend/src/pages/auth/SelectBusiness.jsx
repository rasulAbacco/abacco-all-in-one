import { useMemo, useRef, useState } from 'react';
import { Navigate, useNavigate } from 'react-router-dom';
import { useAuth } from '../../shared/auth/AuthContext.jsx';
import { session } from '../../shared/api/client.js';
import { BUSINESS_TYPES, ENGINES } from '../../shared/config/businessTypes.js';
import { useShellStore } from '../../store/session.store.js';
import { BrandMark, ThemeToggle } from '../../layouts/PublicLayout.jsx';
import { MkIcon } from '../../core/marketing/components/MkIcon.jsx';
import { webSrc } from '../../core/marketing/components/IndustryImage.jsx';
import { ENGINE_IMAGE } from '../../core/marketing/data/industries.js';
import { PLATFORMS } from '../../core/marketing/data/platforms.js';
import { useTilt } from '../../core/marketing/hooks/useTilt.js';
import '../../core/marketing/marketing.css';
import './selectBusiness.css';

/**
 * Select Business: the hub between sign-in and a business's dashboard.
 * Each business shows the 3D industry model from the public site (matched by platform, then engine), tinted with the
 * platform's theme colour. Hover / focus / arrow keys preview a business on the right-hand stage; click or Enter opens
 * its dashboard. Same AuthContext calls as before (selectBusiness → /dashboard). Animations stop with reduced motion.
 */

/** 3D artwork per platform where a closer match than the engine's exists. */
const MODEL_BY_SLUG = { hotel: '/images/Hotels-resorts.png', 'liquor-wholesaler': '/images/Hospitality-wholesale.png' };
/**
 * Where to point the "camera" in a shared model: the food model holds a dining room, café, bar and juice counter, so
 * each food platform zooms into its own corner (x% y% of the image). Others look at the whole model.
 */
const FOCUS_BY_SLUG = { restaurant: '42% 32%', 'pub-bar': '84% 38%', 'coffee-shop': '14% 62%', 'juice-center': '52% 78%' };

export function businessLook(b) {
  const t = BUSINESS_TYPES[b.type];
  const p = PLATFORMS.find((x) => x.key === b.type);
  const engine = t?.engine || b.engine;
  return {
    typeName: t?.name || b.type || 'Business',
    engineName: ENGINES[engine]?.name || '',
    engine,
    color: t?.theme?.primary || '#2F5BEA',
    icon: p?.icon || 'store',
    tagline: p?.tagline || 'Sales, stock, staff and reports for this business.',
    highlights: (p?.highlights || []).slice(0, 3),
    modules: t?.modules?.length || 0,
    model: MODEL_BY_SLUG[t?.slug] || ENGINE_IMAGE[engine] || null,
    focus: FOCUS_BY_SLUG[t?.slug] || '50% 50%',
    zoomed: !!FOCUS_BY_SLUG[t?.slug],
  };
}

const greeting = () => { const h = new Date().getHours(); return h < 12 ? 'Good morning' : h < 18 ? 'Good afternoon' : 'Good evening'; };
const initials = (name = '') => name.split(/\s+/).filter(Boolean).slice(0, 2).map((w) => w[0]).join('').toUpperCase() || 'A';

/** A 3D model image: compressed WebP first, then the PNG, then a tinted icon tile, so the slot never looks broken. */
function Model({ src, alt = '', icon, color, className = '', iconClass = 'h-6 w-6' }) {
  const sources = [webSrc(src), src].filter((x, i, a) => x && a.indexOf(x) === i);
  const [n, setN] = useState(0);
  if (n >= sources.length) {
    return (
      <span className={`grid place-items-center ${className}`} role={alt ? 'img' : undefined} aria-label={alt || undefined}>
        <span className="grid h-12 w-12 place-items-center rounded-2xl text-white shadow-lg" style={{ background: `linear-gradient(145deg, ${color}, ${color}bb)` }}><MkIcon name={icon} className={iconClass} /></span>
      </span>
    );
  }
  return <img key={sources[n]} src={sources[n]} alt={alt} draggable={false} decoding="async" onError={() => setN((x) => x + 1)} className={`object-contain ${className}`} />;
}

function BusinessCard({ b, index, active, lastUsed, opening, onPreview, onOpen }) {
  const look = businessLook(b);
  const busy = opening === b.id;
  return (
    <li className="sb-in min-w-0" style={{ '--i': index }}>
      <button
        type="button"
        data-sb-card
        data-testid={`business-${b.id}`}
        data-active={active}
        aria-current={active ? 'true' : undefined}
        disabled={!!opening}
        onMouseEnter={() => onPreview(b.id)}
        onFocus={() => onPreview(b.id)}
        onClick={(e) => onOpen(b, e)}
        style={{ '--c': look.color }}
        className="sb-card group relative flex w-full items-center gap-4 overflow-hidden rounded-2xl border border-[#E3E7EF] bg-white/85 p-3 pr-4 text-left backdrop-blur-sm disabled:cursor-wait dark:border-white/[.08] dark:bg-white/[.035]"
      >
        <span className="sb-bar absolute inset-y-3 left-0 w-[3px] origin-center rounded-r-full" style={{ background: look.color }} aria-hidden />
        <span className="sb-thumb relative grid h-16 w-[84px] sm:h-[72px] sm:w-[104px] shrink-0 place-items-center overflow-hidden rounded-xl" style={{ background: `radial-gradient(70% 70% at 50% 65%, ${look.color}38, ${look.color}0d 70%)` }} aria-hidden>
          <span className="block h-full w-full" style={{ transform: `scale(${look.zoomed ? 1.9 : 1.05})`, transformOrigin: look.focus }}>
            <Model src={look.model} icon={look.icon} color={look.color} className="h-full w-full p-1 drop-shadow-[0_10px_12px_rgba(10,26,63,.28)]" />
          </span>
        </span>
        <span className="min-w-0 flex-1">
          <span className="flex items-center gap-2">
            <span className="truncate text-[15px] font-semibold tracking-[-0.01em] text-[#0A1A3F] dark:text-white">{b.name}</span>
            {lastUsed && <span className="shrink-0 rounded-full bg-[#2F5BEA]/10 px-2 py-0.5 text-[10px] font-semibold tracking-wide text-[#2F5BEA] uppercase dark:bg-[#8EA8FF]/15 dark:text-[#AFC2FF]">Last used</span>}
          </span>
          <span className="mt-1.5 flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-slate-500 dark:text-slate-400">
            <span className="inline-flex items-center gap-1.5 rounded-full px-2 py-0.5 font-medium" style={{ background: `${look.color}18`, color: look.color }}>
              <MkIcon name={look.icon} className="h-3.5 w-3.5" />{look.typeName}
            </span>
            {b.role?.name && <span className="truncate">{b.role.name}</span>}
            {b.currency && <span className="hidden sm:inline">· {b.currency}</span>}
          </span>
        </span>
        <span className="sb-go grid h-9 w-9 shrink-0 place-items-center rounded-full border border-[#DDE2EA] text-slate-500 dark:border-white/10 dark:text-slate-300" aria-hidden>
          {busy ? <span className="sb-spin h-4 w-4 rounded-full border-2 border-current border-t-transparent" /> : <MkIcon name="arrow" className="h-4 w-4" />}
        </span>
      </button>
    </li>
  );
}

/** Right-hand stage: the active business's 3D model floating over a tinted glow, with glass cards and the main action. */
function PreviewStage({ business, models, opening, offline, onOpen }) {
  const look = businessLook(business);
  const { ref, handlers } = useTilt({ max: 7 });
  return (
    <div data-testid="business-preview" className="relative flex h-full min-h-[600px] flex-col overflow-hidden rounded-[2rem] lg:min-h-0 bg-[#0A1A3F] text-white shadow-[0_40px_80px_-40px_rgba(10,26,63,.6)] dark:border dark:border-white/[.06] dark:bg-[#0B1430]">
      <div className="pointer-events-none absolute inset-0 bg-[radial-gradient(60%_45%_at_80%_0%,rgba(47,91,234,.55),transparent),radial-gradient(40%_35%_at_0%_100%,rgba(197,204,216,.14),transparent)]" />
      <div className="mk-gridbg-light" />
      <div className="pointer-events-none absolute inset-x-0 top-[22%] h-[60%] transition-[background] duration-700" style={{ background: `radial-gradient(45% 50% at 50% 55%, ${look.color}66, transparent 70%)` }} />

      <div className="relative px-9 pt-9 xl:px-11 xl:pt-10">
        <p key={`e-${business.id}`} className="sb-swap flex items-center gap-2 text-[11px] font-semibold tracking-[0.2em] text-[#AFC2FF] uppercase">
          <span className="h-1.5 w-1.5 rounded-full" style={{ background: look.color }} />{look.engineName} · {look.typeName}
        </p>
        <h2 key={`h-${business.id}`} className="sb-swap mt-3 max-w-md truncate text-[2.1rem] leading-tight font-semibold tracking-[-0.03em]" style={{ animationDelay: '60ms' }}>{business.name}</h2>
        <p key={`t-${business.id}`} className="sb-swap mt-2 max-w-md text-sm leading-relaxed text-blue-100/75" style={{ animationDelay: '120ms' }}>{look.tagline}</p>
      </div>

      {/* 3D stage */}
      <div className="mk-stage relative min-h-0 flex-1" {...handlers}>
        <div className="pointer-events-none absolute inset-0 grid place-items-center" aria-hidden>
          <div className="sb-orbit aspect-square w-[78%] max-w-[520px] rounded-full border border-dashed border-white/10" />
          <div className="sb-orbit sb-orbit-rev absolute aspect-square w-[58%] max-w-[390px] rounded-full border border-white/[.07]">
            <span className="absolute top-[8%] left-[14%] h-2 w-2 rounded-full bg-white/50 shadow-[0_0_12px_rgba(255,255,255,.8)]" />
            <span className="absolute right-[6%] bottom-[24%] h-1.5 w-1.5 rounded-full" style={{ background: look.color, boxShadow: `0 0 14px ${look.color}` }} />
          </div>
        </div>
        {/* .mk-tilt sets position: relative, so the full-size box is set inline. */}
        <div ref={ref} className="mk-tilt mk-tilt-flat" style={{ position: 'absolute', inset: 0 }}>
          <div className="absolute inset-x-[8%] top-[4%] bottom-[10%]">
            {models.map((m) => {
              const on = m === look.model;
              return (
                <div key={m || 'none'} className={`sb-model absolute inset-0 ${on ? 'opacity-100' : 'pointer-events-none scale-90 opacity-0'}`} aria-hidden={!on}>
                  <div className={`h-full w-full ${on ? 'mk-float' : ''}`}>
                    <div className="sb-camera h-full w-full" style={{ transform: `scale(${on && look.zoomed ? 1.2 : 1})`, transformOrigin: on ? look.focus : '50% 50%' }}>
                    <Model src={m} alt={on ? `${look.typeName} 3D model` : ''} icon={look.icon} color={look.color} iconClass="h-8 w-8" className="h-full w-full drop-shadow-[0_40px_50px_rgba(0,0,0,.5)]" />
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
          <div className="sb-shadow pointer-events-none absolute bottom-[6%] left-1/2 h-6 w-[46%] -translate-x-1/2 rounded-[50%] bg-black/50 blur-xl" aria-hidden />

          {/* Glass cards */}
          <div className="mk-z1 mk-float mk-float-b absolute top-[4%] right-6 w-48 rounded-2xl border border-white/15 bg-white/10 p-3.5 shadow-[0_30px_60px_-30px_rgba(0,0,0,.6)] backdrop-blur-md">
            <p className="text-[11px] text-blue-100/70">Signed in as</p>
            <p key={`r-${business.id}`} className="sb-swap mt-0.5 truncate text-sm font-semibold">{business.role?.name || 'Team member'}</p>
            <p className="mt-2 flex items-center gap-1.5 text-[11px] text-blue-100/70">
              <span className={`h-1.5 w-1.5 rounded-full ${offline ? 'bg-amber-300' : 'mk-pulse bg-emerald-400'}`} />{offline ? 'Offline mode, will sync' : 'Online and synced'}
            </p>
          </div>
          <div className="mk-z1 mk-float mk-float-c absolute bottom-[12%] left-6 flex items-center gap-3 rounded-2xl border border-white/15 bg-white/10 px-4 py-3 shadow-[0_30px_60px_-30px_rgba(0,0,0,.6)] backdrop-blur-md">
            <span className="grid h-9 w-9 place-items-center rounded-xl text-white" style={{ background: `linear-gradient(145deg, ${look.color}, ${look.color}aa)` }}><MkIcon name="layers" className="h-[18px] w-[18px]" /></span>
            <div key={`m-${business.id}`} className="sb-swap">
              <p className="text-sm font-semibold">{look.modules} modules ready</p>
              <p className="text-[11px] text-blue-100/70">{[business.currency, business.timezone].filter(Boolean).join(' · ') || look.engineName}</p>
            </div>
          </div>
        </div>
      </div>

      {/* Highlights + action */}
      <div className="relative px-9 pb-9 xl:px-11 xl:pb-10">
        {look.highlights.length > 0 && (
          <ul key={`l-${business.id}`} className="sb-swap mb-5 flex flex-wrap gap-2">
            {look.highlights.map((h) => (
              <li key={h} className="flex max-w-full items-center gap-1.5 rounded-full border border-white/10 bg-white/[.06] px-3 py-1.5 text-xs text-blue-50/90">
                <MkIcon name="check" className="h-3.5 w-3.5 shrink-0 text-emerald-300" /><span className="truncate">{h}</span>
              </li>
            ))}
          </ul>
        )}
        <div className="flex items-center justify-between gap-4">
          <button type="button" data-testid="open-dashboard" disabled={!!opening} onClick={(e) => onOpen(business, e)}
            className="mk-btn inline-flex items-center gap-2.5 rounded-xl bg-white px-5 py-3 text-sm font-semibold text-[#0A1A3F] shadow-[0_18px_40px_-18px_rgba(255,255,255,.6)] hover:bg-blue-50 disabled:cursor-wait disabled:opacity-80">
            <MkIcon name="dashboard" className="h-4 w-4" style={{ color: look.color }} />
            {opening === business.id ? 'Opening dashboard…' : 'Open dashboard'}
            <MkIcon name="arrow" className="h-4 w-4" />
          </button>
          <p className="hidden text-[11px] text-blue-100/60 xl:block"><kbd className="rounded border border-white/20 px-1">↑</kbd> <kbd className="rounded border border-white/20 px-1">↓</kbd> to browse · <kbd className="rounded border border-white/20 px-1">Enter</kbd> to open</p>
        </div>
      </div>
    </div>
  );
}

export function SelectBusiness() {
  const { status, user, businesses, offline, selectBusiness, logout } = useAuth();
  const { theme } = useShellStore();
  const navigate = useNavigate();
  const listRef = useRef(null);
  const lastUsedId = useMemo(() => { try { return session.getBusiness(); } catch { return null; } }, []);
  const [activeId, setActiveId] = useState(null);
  const [query, setQuery] = useState('');
  const [opening, setOpening] = useState(null);
  const [warp, setWarp] = useState(null);
  const [error, setError] = useState('');

  const list = useMemo(() => businesses || [], [businesses]);
  const shown = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return list;
    return list.filter((b) => `${b.name} ${businessLook(b).typeName} ${b.role?.name || ''}`.toLowerCase().includes(q));
  }, [list, query]);
  const models = useMemo(() => [...new Set(list.map((b) => businessLook(b).model))], [list]);
  const engines = useMemo(() => [...new Set(list.map((b) => businessLook(b).engineName).filter(Boolean))], [list]);
  const active = list.find((b) => b.id === activeId) || list.find((b) => b.id === lastUsedId) || list[0];

  if (status === 'anonymous') return <Navigate to="/login" replace />;

  async function open(b, e) {
    if (opening) return;
    setError('');
    setActiveId(b.id);
    setOpening(b.id);
    const x = e?.clientX ? `${e.clientX}px` : '50%';
    const y = e?.clientY ? `${e.clientY}px` : '50%';
    setWarp({ color: businessLook(b).color, name: b.name, x, y });
    try {
      await selectBusiness(b.id);
      navigate('/dashboard');
    } catch (err) {
      setWarp(null);
      setOpening(null);
      setError(err?.message || 'Could not open this business. Please try again.');
    }
  }

  function onKeyDown(e) {
    if (e.key !== 'ArrowDown' && e.key !== 'ArrowUp') return;
    const cards = [...(listRef.current?.querySelectorAll('[data-sb-card]') || [])];
    const i = cards.indexOf(document.activeElement);
    const next = cards[(i + (e.key === 'ArrowDown' ? 1 : -1) + cards.length) % cards.length];
    if (next) { e.preventDefault(); next.focus(); }
  }

  async function signOut() {
    await logout();
    navigate('/login');
  }

  const firstName = (user?.name || '').split(/\s+/)[0];

  return (
    <div data-testid="select-business" className={`mk-root relative min-h-screen overflow-hidden lg:flex lg:h-screen lg:min-h-[760px] lg:flex-col bg-[#F5F7FB] text-[#0A1A3F] antialiased dark:bg-[#070B17] dark:text-slate-100 ${theme === 'dark' ? 'pos-dark' : 'pos-light'}`}>
      <div className="mk-aurora opacity-70" aria-hidden />
      <div className="mk-gridbg opacity-60" aria-hidden />

      <header className="relative mx-auto flex w-full max-w-7xl lg:shrink-0 items-center justify-between px-6 py-5 lg:px-10">
        <BrandMark />
        <div className="flex items-center gap-2">
          {user?.name && (
            <span className="hidden items-center gap-2.5 rounded-full border border-[#DDE2EA] bg-white/80 py-1 pr-3.5 pl-1 text-sm font-medium backdrop-blur sm:flex dark:border-white/10 dark:bg-white/[.04]">
              <span className="grid h-7 w-7 place-items-center rounded-full bg-gradient-to-br from-[#2F5BEA] to-[#13307A] text-[11px] font-bold text-white">{initials(user.name)}</span>
              {user.name}
            </span>
          )}
          <ThemeToggle />
          <button type="button" onClick={signOut} className="mk-btn inline-flex h-9 items-center gap-1.5 rounded-lg border border-[#DDE2EA] bg-white px-3 text-sm font-medium text-slate-600 hover:text-[#13307A] dark:border-white/10 dark:bg-white/[.04] dark:text-slate-300 dark:hover:text-white">Sign out</button>
        </div>
      </header>

      <main className="relative mx-auto grid w-full max-w-7xl grid-cols-1 gap-10 px-6 pb-12 lg:min-h-0 lg:flex-1 lg:pb-10 lg:grid-cols-[minmax(0,1fr)_minmax(0,1.1fr)] lg:px-10">
        <section className="flex min-w-0 flex-col justify-center py-4 lg:min-h-0 lg:py-2">
          <p className="mk-page text-xs font-semibold tracking-[0.2em] text-[#2F5BEA] uppercase dark:text-[#8EA8FF]">{greeting()}{firstName ? `, ${firstName}` : ''}</p>
          <h1 className="mk-page mt-3 text-4xl font-semibold tracking-[-0.035em] sm:text-[2.75rem]" style={{ animationDelay: '60ms' }}>Choose a <span className="mk-accent">business</span></h1>
          <p className="mk-page mt-3 max-w-md text-[15px] leading-relaxed text-slate-500 dark:text-slate-400" style={{ animationDelay: '120ms' }}>
            Pick where you want to work. Each business opens its own dashboard, till and reports.
          </p>
          {list.length > 0 && (
            <div className="mk-page mt-5 flex flex-wrap items-center gap-2 text-xs" style={{ animationDelay: '160ms' }}>
              <span className="rounded-full border border-[#DDE2EA] bg-white/80 px-3 py-1 font-medium dark:border-white/10 dark:bg-white/[.04]">{list.length} {list.length === 1 ? 'business' : 'businesses'}</span>
              {engines.map((e) => <span key={e} className="rounded-full border border-[#DDE2EA] bg-white/80 px-3 py-1 text-slate-500 dark:border-white/10 dark:bg-white/[.04] dark:text-slate-400">{e}</span>)}
            </div>
          )}

          {list.length > 5 && (
            <label className="mk-page mt-6 flex items-center gap-2 rounded-xl border border-[#DDE2EA] bg-white px-3.5 py-2.5 text-sm focus-within:border-[#2F5BEA]/60 dark:border-white/10 dark:bg-white/[.04]">
              <MkIcon name="search" className="h-4 w-4 text-slate-400" />
              <input value={query} onChange={(e) => setQuery(e.target.value)} placeholder="Search businesses" aria-label="Search businesses" className="w-full bg-transparent outline-none placeholder:text-slate-400" />
            </label>
          )}

          {error && <p role="alert" className="mt-5 rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-700 dark:border-rose-400/20 dark:bg-rose-400/10 dark:text-rose-200">{error}</p>}

          {status === 'loading' ? (
            <ul className="mt-7 space-y-3 lg:min-h-0 lg:overflow-hidden" aria-busy="true">{[0, 1, 2].map((k) => <li key={k} className="h-[98px] animate-pulse rounded-2xl bg-slate-200/70 dark:bg-white/[.05]" />)}</ul>
          ) : (
            <ul ref={listRef} onKeyDown={onKeyDown} className="sb-list mt-7 grid gap-3 md:grid-cols-2 lg:-mx-2 lg:min-h-0 lg:grid-cols-1 lg:overflow-y-auto lg:overscroll-contain lg:px-2 lg:pt-1 lg:pb-3" aria-label="Your businesses">
              {shown.map((b, i) => (
                <BusinessCard key={b.id} b={b} index={i} active={active?.id === b.id} lastUsed={list.length > 1 && b.id === lastUsedId} opening={opening} onPreview={setActiveId} onOpen={open} />
              ))}
              {!list.length && (
                <li className="rounded-2xl border border-dashed border-[#C5CCD8] bg-white/70 p-6 text-sm text-slate-600 dark:border-white/15 dark:bg-white/[.03] dark:text-slate-300">
                  Your user has no active business access. Ask your owner or admin.
                </li>
              )}
              {list.length > 0 && !shown.length && <li className="p-4 text-sm text-slate-500">No business matches “{query}”.</li>}
            </ul>
          )}
        </section>

        <aside className="hidden lg:block lg:h-full lg:min-h-0">
          {active && <PreviewStage business={active} models={models} opening={opening} offline={offline} onOpen={open} />}
        </aside>
      </main>

      {warp && (
        <div className="sb-warp pointer-events-none fixed inset-0 z-50 grid place-items-center" style={{ '--x': warp.x, '--y': warp.y, background: `radial-gradient(circle at ${warp.x} ${warp.y}, ${warp.color}, #0A1A3F 70%)` }} role="status">
          <p className="flex items-center gap-3 text-base font-semibold text-white"><span className="sb-spin h-5 w-5 rounded-full border-2 border-white border-t-transparent" />Opening {warp.name}…</p>
        </div>
      )}
    </div>
  );
}
