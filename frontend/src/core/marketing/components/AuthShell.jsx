import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { BrandMark, ThemeToggle } from '../../../layouts/PublicLayout.jsx';
import { useShellStore } from '../../../store/session.store.js';
import { COMPANY } from '../data/company.js';
import { INDUSTRIES } from '../data/industries.js';
import { webSrc } from './IndustryImage.jsx';
import { MkIcon } from './MkIcon.jsx';
import '../marketing.css';

/** Input style shared by the sign-in and register forms. */
export const authField = 'w-full rounded-xl border border-[#C9D0DC] bg-white px-4 py-3 text-[15px] text-[#0A1A3F] shadow-[0_1px_2px_rgba(10,26,63,.04)] outline-none transition placeholder:text-slate-400 focus:border-[#2F5BEA]/60 focus:shadow-[0_0_0_4px_rgba(47,91,234,.12)] dark:border-white/10 dark:bg-white/[.04] dark:text-white dark:placeholder:text-slate-500';
export const authLabel = 'mb-2 block text-sm font-medium text-slate-600 dark:text-slate-300';

const reduceMotion = () => typeof window !== 'undefined' && window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;

/**
 * Right-hand showcase: the industry artwork cross-fading on a navy stage, with floating glass cards.
 * `pinned` (an industry key) holds one industry, e.g. the one picked on the register form; otherwise it rotates.
 */
export function AuthShowcase({ pinned, eyebrow = 'One platform · every industry', title, accent }) {
  const list = INDUSTRIES;
  const [i, setI] = useState(0);
  const pinnedIdx = pinned ? list.findIndex((x) => x.key === pinned) : -1;
  const idx = pinnedIdx >= 0 ? pinnedIdx : i;

  useEffect(() => {
    if (pinnedIdx >= 0 || reduceMotion()) return undefined;
    const t = setInterval(() => setI((n) => (n + 1) % list.length), 4500);
    return () => clearInterval(t);
  }, [pinnedIdx, list.length]);

  const cur = list[idx];
  return (
    <div className="relative hidden overflow-hidden bg-[#0A1A3F] lg:sticky lg:top-0 lg:block lg:h-screen dark:border-l dark:border-white/[.06] dark:bg-[#0B1430]" data-testid="auth-showcase">
      <div className="pointer-events-none absolute inset-0 bg-[radial-gradient(60%_50%_at_70%_15%,rgba(47,91,234,.5),transparent),radial-gradient(45%_40%_at_10%_95%,rgba(197,204,216,.16),transparent)]" />
      <div className="mk-gridbg-light" />
      <div className="pointer-events-none absolute inset-x-0 top-[38%] h-[45%] transition-[background] duration-1000" style={{ background: `radial-gradient(50% 50% at 50% 55%, ${cur.tint.from}40, transparent 70%)` }} />

      <div className="relative flex h-full flex-col px-14 py-14 xl:px-20">
        <p className="text-xs font-semibold tracking-[0.2em] text-[#AFC2FF] uppercase">{eyebrow}</p>
        <h2 className="mt-4 max-w-lg text-4xl leading-[1.12] font-semibold tracking-[-0.03em] text-white xl:text-[2.6rem]">{title} <span className="text-[#C5CCD8]">{accent}</span></h2>

        {/* Stage */}
        <div className="relative mt-8 flex-1">
          <div className="absolute inset-0 grid place-items-center">
            <div className="relative aspect-[16/9] w-full max-w-[640px]">
              {list.map((ind, k) => (k === idx || k === (idx + 1) % list.length) && (
                <img key={ind.key} src={webSrc(ind.image)} alt={k === idx ? `${ind.title} illustration` : ''} aria-hidden={k !== idx}
                  onError={(e) => { if (!e.currentTarget.dataset.png) { e.currentTarget.dataset.png = '1'; e.currentTarget.src = ind.image; } }}
                  className={`absolute inset-0 h-full w-full object-contain drop-shadow-[0_40px_50px_rgba(0,0,0,.45)] transition-all duration-1000 ${k === idx ? 'mk-float scale-100 opacity-100' : 'scale-95 opacity-0'}`} />
              ))}
            </div>
          </div>

          {/* Floating glass cards */}
          <div className="mk-float mk-float-b absolute top-[6%] right-0 w-56 rounded-2xl border border-white/15 bg-white/10 p-4 shadow-[0_30px_60px_-30px_rgba(0,0,0,.6)] backdrop-blur-md">
            <div className="flex items-center justify-between text-[11px] text-blue-100/70"><span>Today&apos;s sales</span><span className="rounded-full bg-emerald-400/15 px-2 py-0.5 text-emerald-300">▲ 12%</span></div>
            <p className="mt-1.5 text-2xl font-semibold tracking-tight text-white">$4,812.60</p>
            <div className="mt-3 flex h-8 items-end gap-1">{[35, 50, 42, 65, 55, 78, 70, 92].map((h, k) => <span key={k} className="mk-bar flex-1 rounded-t bg-gradient-to-t from-[#2F5BEA] to-[#C9D3E6]" style={{ height: `${h}%`, animationDelay: `${k * 70}ms` }} />)}</div>
          </div>
          <div className="mk-float mk-float-c absolute bottom-[8%] left-0 flex items-center gap-3 rounded-2xl border border-white/15 bg-white/10 px-4 py-3 shadow-[0_30px_60px_-30px_rgba(0,0,0,.6)] backdrop-blur-md">
            <span className="grid h-9 w-9 place-items-center rounded-xl bg-emerald-400/15 text-emerald-300"><MkIcon name="check" className="h-[18px] w-[18px]" /></span>
            <div><p className="text-sm font-semibold text-white">Invoice INV-0149 paid</p><p className="text-[11px] text-blue-100/70">Synced across all devices</p></div>
          </div>
        </div>

        {/* Caption + dots */}
        <div className="relative mt-6 flex items-end justify-between gap-6">
          <div aria-live="polite">
            <p className="text-[11px] font-semibold tracking-[0.18em] text-[#AFC2FF]/80 uppercase">{String(idx + 1).padStart(2, '0')} / {String(list.length).padStart(2, '0')}</p>
            <p className="mt-1 flex items-center gap-2.5 text-lg font-semibold text-white">
              <span className="grid h-7 w-7 place-items-center rounded-lg text-white" style={{ background: `linear-gradient(145deg, ${cur.tint.from}, ${cur.tint.to})` }}><MkIcon name={cur.icon} className="h-4 w-4" /></span>
              {cur.title}
            </p>
          </div>
          {pinnedIdx < 0 && (
            <div className="flex max-w-[50%] flex-wrap justify-end gap-1.5">
              {list.map((ind, k) => (
                <button key={ind.key} type="button" onClick={() => setI(k)} aria-label={`Show ${ind.title}`}
                  className={`h-1.5 rounded-full transition-all ${k === idx ? 'w-6 bg-white' : 'w-1.5 bg-white/30 hover:bg-white/60'}`} />
              ))}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}

/** Full-screen auth layout: brand bar + form on the left, industry showcase on the right. Follows the site theme. */
export function AuthShell({ children, showcase, testId, wide = false }) {
  const { theme } = useShellStore();
  return (
    <div data-testid={testId} className={`mk-root grid min-h-screen bg-white text-[#0A1A3F] lg:grid-cols-[minmax(0,1fr)_minmax(0,1.1fr)] dark:bg-[#070B17] dark:text-slate-100 ${theme === 'dark' ? 'pos-dark' : 'pos-light'}`}>
      <div className="relative flex flex-col overflow-hidden px-6 py-6 sm:px-12">
        <div className="mk-aurora opacity-60" aria-hidden />
        <div className="relative flex items-center justify-between">
          <BrandMark />
          <div className="flex items-center gap-2">
            <Link to="/" className="hidden items-center gap-1.5 rounded-full px-3 py-2 text-sm font-medium text-slate-500 hover:text-[#13307A] sm:inline-flex dark:text-slate-400 dark:hover:text-white"><MkIcon name="arrow" className="h-4 w-4 rotate-180" />Back to website</Link>
            <ThemeToggle />
          </div>
        </div>
        <div className={`relative mx-auto flex w-full flex-1 flex-col justify-center py-10 ${wide ? 'max-w-lg' : 'max-w-sm'}`}>{children}</div>
        <p className="relative text-center text-xs text-slate-400">Need help? <a href={`mailto:${COMPANY.email}`} className="hover:text-[#13307A] dark:hover:text-white">{COMPANY.email}</a> · {COMPANY.phone}</p>
      </div>
      {showcase}
    </div>
  );
}

/** Small trust row under the forms. */
export function AuthTrust() {
  return (
    <ul className="mt-8 flex flex-wrap items-center justify-center gap-x-5 gap-y-2 text-xs text-slate-400">
      {[['shield', 'Two-step sign-in'], ['offline', 'Works offline'], ['lock', 'Encrypted data']].map(([i, t]) => (
        <li key={t} className="flex items-center gap-1.5"><MkIcon name={i} className="h-3.5 w-3.5" />{t}</li>
      ))}
    </ul>
  );
}
