import { useEffect, useRef, useState } from 'react';
import { MkIcon } from './MkIcon.jsx';
import { mk } from './ui.js';

const reduceMotion = () => typeof window !== 'undefined' && window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
const LINE = 170; // px from the top of the window: just under the site header and this bar

/** Keep the active button visible in a horizontally scrolling row. */
function useCentre(row, key) {
  useEffect(() => {
    const el = row.current?.querySelector(`[data-key="${key}"]`);
    if (!el || !row.current) return;
    row.current.scrollTo?.({ left: el.offsetLeft - row.current.clientWidth / 2 + el.clientWidth / 2, behavior: reduceMotion() ? 'auto' : 'smooth' });
  }, [row, key]);
}

/**
 * Sticky platform bar under the site header (/services). Top row: one chip per industry. Bottom row: a button for
 * every platform of the current industry, so any platform is at most two clicks away. Both rows follow the scroll.
 */
export function PlatformNav({ industries }) {
  const [active, setActive] = useState({ ind: industries[0]?.key, plat: industries[0]?.items[0]?.id });
  const indRow = useRef(null);
  const platRow = useRef(null);
  const lock = useRef(0); // while a click's smooth scroll runs, keep the clicked button active

  useEffect(() => {
    let frame = 0;
    const update = () => {
      frame = 0;
      let ind = industries[0];
      for (const i of industries) if ((document.getElementById(`industry-${i.key}`)?.getBoundingClientRect().top ?? Infinity) <= LINE) ind = i;
      // Lowest card row that has reached the line; within a row, its first card (cards in a row share one top).
      let plat = ind.items[0]?.id;
      let best = -Infinity;
      for (const p of ind.items) {
        const top = Math.round(document.getElementById(p.id)?.getBoundingClientRect().top ?? Infinity);
        if (top <= LINE && top > best) { best = top; plat = p.id; }
      }
      setActive((a) => (a.ind === ind.key && a.plat === plat ? a : { ind: ind.key, plat }));
    };
    const onScroll = () => { if (!frame && Date.now() > lock.current) frame = requestAnimationFrame(update); };
    update();
    window.addEventListener('scroll', onScroll, { passive: true });
    return () => { window.removeEventListener('scroll', onScroll); if (frame) cancelAnimationFrame(frame); };
  }, [industries]);

  useCentre(indRow, active.ind);
  useCentre(platRow, active.plat);

  const jump = (e, id, next) => {
    e.preventDefault();
    document.getElementById(id)?.scrollIntoView({ behavior: reduceMotion() ? 'auto' : 'smooth', block: 'start' });
    window.history.replaceState(window.history.state, '', `#${id}`);
    lock.current = Date.now() + 1200;
    setActive(next);
  };
  const current = industries.find((i) => i.key === active.ind) || industries[0];
  const nudge = (row, dir) => row.current?.scrollBy({ left: dir * 320, behavior: reduceMotion() ? 'auto' : 'smooth' });
  const arrow = (row, dir, label) => (
    <button type="button" onClick={() => nudge(row, dir)} aria-label={label} className="hidden h-8 w-8 shrink-0 place-items-center rounded-full text-slate-400 hover:bg-slate-100 hover:text-[#0A1A3F] sm:grid dark:hover:bg-white/5 dark:hover:text-white">
      <MkIcon name="arrow" className={`h-4 w-4 ${dir < 0 ? 'rotate-180' : ''}`} />
    </button>
  );

  return (
    <nav aria-label="Platforms" className="sticky top-[72px] z-40 border-y border-[#DDE2EA]/80 bg-white/90 backdrop-blur-xl dark:border-white/[.07] dark:bg-[#070B17]/90">
      <div className={`${mk.container} flex items-center gap-2`}>
        {arrow(indRow, -1, 'Scroll industries left')}
        <ul ref={indRow} className="mk-noscrollbar mk-fade-x flex flex-1 gap-1.5 overflow-x-auto px-6 pt-3 pb-2">
          {industries.map((i) => {
            const on = i.key === active.ind;
            return (
              <li key={i.key} className="shrink-0">
                <a href={`#industry-${i.key}`} data-key={i.key} aria-current={on ? 'true' : undefined}
                  onClick={(e) => jump(e, `industry-${i.key}`, { ind: i.key, plat: i.items[0]?.id })}
                  className={`flex items-center gap-2 rounded-full border px-3 py-1.5 text-[13px] font-medium whitespace-nowrap transition ${on
                    ? 'border-transparent bg-[#13307A] text-white shadow-[0_8px_18px_-10px_rgba(19,48,122,.9)] dark:bg-white dark:text-[#0A1A3F]'
                    : 'border-[#DDE2EA] bg-white text-slate-600 hover:border-[#A9B4C6] hover:text-[#0A1A3F] dark:border-white/10 dark:bg-white/[.03] dark:text-[#A3ADC2] dark:hover:border-white/25 dark:hover:text-white'}`}>
                  <span className="grid h-5 w-5 place-items-center rounded-md text-white" style={{ background: `linear-gradient(145deg, ${i.tint.from}, ${i.tint.to})` }}><MkIcon name={i.icon} className="h-3 w-3" /></span>
                  {i.short}<span className={on ? 'opacity-70' : 'text-slate-400'}>{i.items.length}</span>
                </a>
              </li>
            );
          })}
        </ul>
        {arrow(indRow, 1, 'Scroll industries right')}
      </div>
      <div className={`${mk.container} flex items-center gap-2`}>
        {arrow(platRow, -1, 'Scroll platforms left')}
        <ul ref={platRow} aria-label={`${current.title} platforms`} className="mk-noscrollbar mk-fade-x flex flex-1 gap-1 overflow-x-auto px-6 pt-1 pb-3">
          {current.items.map((p) => {
            const on = p.id === active.plat;
            return (
              <li key={p.id} className="shrink-0">
                <a href={`#${p.id}`} data-key={p.id} aria-current={on ? 'true' : undefined}
                  onClick={(e) => jump(e, p.id, { ind: current.key, plat: p.id })}
                  className={`flex items-center gap-1.5 rounded-lg px-2.5 py-1 text-[12.5px] whitespace-nowrap transition ${on
                    ? 'bg-[#E8EDFA] font-semibold text-[#13307A] dark:bg-white/10 dark:text-white'
                    : 'text-slate-500 hover:bg-slate-100 hover:text-[#0A1A3F] dark:text-[#98A2B6] dark:hover:bg-white/5 dark:hover:text-white'}`}>
                  <span aria-hidden>{p.emoji}</span>{p.name}
                  <span className={`h-1.5 w-1.5 rounded-full ${p.status === 'live' ? 'bg-emerald-500' : p.status === 'in-development' ? 'bg-amber-500' : 'bg-slate-300 dark:bg-slate-600'}`} title={p.status} />
                </a>
              </li>
            );
          })}
        </ul>
        {arrow(platRow, 1, 'Scroll platforms right')}
      </div>
    </nav>
  );
}
