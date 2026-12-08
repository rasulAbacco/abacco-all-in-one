import { useEffect, useRef, useState } from 'react';
import { MkIcon } from './MkIcon.jsx';
import { mk } from './ui.js';

const reduceMotion = () => typeof window !== 'undefined' && window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;

/**
 * Sticky bar under the site header with one chip per industry. Clicking a chip scrolls to that industry's section;
 * the chip for the section in view is highlighted and kept visible in the bar.
 */
export function IndustryNav({ items }) {
  const [active, setActive] = useState(items[0]?.key);
  const bar = useRef(null);

  useEffect(() => {
    let frame = 0;
    const update = () => {
      frame = 0;
      // Active = the last section whose top has passed the line just under the sticky bar; the first one above it.
      let current = items[0]?.key;
      for (const i of items) {
        const el = document.getElementById(i.key);
        if (el && el.getBoundingClientRect().top <= 200) current = i.key;
      }
      setActive(current);
    };
    const onScroll = () => { if (!frame) frame = requestAnimationFrame(update); };
    update();
    window.addEventListener('scroll', onScroll, { passive: true });
    return () => { window.removeEventListener('scroll', onScroll); if (frame) cancelAnimationFrame(frame); };
  }, [items]);

  useEffect(() => {
    const chip = bar.current?.querySelector(`[data-key="${active}"]`);
    if (!chip || !bar.current) return;
    const b = bar.current;
    const left = chip.offsetLeft - b.clientWidth / 2 + chip.clientWidth / 2;
    b.scrollTo?.({ left, behavior: reduceMotion() ? 'auto' : 'smooth' });
  }, [active]);

  const go = (e, key) => {
    e.preventDefault();
    document.getElementById(key)?.scrollIntoView({ behavior: reduceMotion() ? 'auto' : 'smooth', block: 'start' });
    window.history.replaceState(window.history.state, '', `#${key}`);
    setActive(key);
  };
  const nudge = (dir) => bar.current?.scrollBy({ left: dir * 320, behavior: reduceMotion() ? 'auto' : 'smooth' });

  return (
    <nav aria-label="Industries" className="sticky top-[72px] z-40 border-y border-[#DDE2EA]/80 bg-white/85 backdrop-blur-xl dark:border-white/[.07] dark:bg-[#070B17]/85">
      <div className={`${mk.container} flex items-center gap-2`}>
        <button type="button" onClick={() => nudge(-1)} aria-label="Scroll industries left" className="hidden h-8 w-8 shrink-0 place-items-center rounded-full text-slate-400 hover:bg-slate-100 hover:text-[#0A1A3F] sm:grid dark:hover:bg-white/5 dark:hover:text-white">
          <MkIcon name="arrow" className="h-4 w-4 rotate-180" />
        </button>
        <ul ref={bar} className="mk-noscrollbar mk-fade-x flex flex-1 gap-1.5 overflow-x-auto px-6 py-3">
          {items.map((i, n) => {
            const on = i.key === active;
            return (
              <li key={i.key} className={`flex shrink-0 items-center ${i.roadmap ? 'ml-2 border-l border-[#DDE2EA] pl-3 dark:border-white/10' : ''}`}>
                <a href={`#${i.key}`} data-key={i.key} onClick={(e) => go(e, i.key)} aria-current={on ? 'true' : undefined}
                  className={`flex items-center gap-2 rounded-full border px-3.5 py-1.5 text-[13px] font-medium whitespace-nowrap transition ${on
                    ? 'border-transparent bg-[#13307A] text-white shadow-[0_8px_18px_-10px_rgba(19,48,122,.9)] dark:bg-white dark:text-[#0A1A3F]'
                    : 'border-[#DDE2EA] bg-white text-slate-600 hover:border-[#A9B4C6] hover:text-[#0A1A3F] dark:border-white/10 dark:bg-white/[.03] dark:text-[#A3ADC2] dark:hover:border-white/25 dark:hover:text-white'}`}>
                  <span className="grid h-5 w-5 place-items-center rounded-md text-white" style={{ background: `linear-gradient(145deg, ${i.tint.from}, ${i.tint.to})` }}><MkIcon name={i.icon} className="h-3 w-3" /></span>
                  <span className={on ? 'opacity-70' : 'text-slate-400'}>{String(n + 1).padStart(2, '0')}</span>{i.short}
                </a>
              </li>
            );
          })}
        </ul>
        <button type="button" onClick={() => nudge(1)} aria-label="Scroll industries right" className="hidden h-8 w-8 shrink-0 place-items-center rounded-full text-slate-400 hover:bg-slate-100 hover:text-[#0A1A3F] sm:grid dark:hover:bg-white/5 dark:hover:text-white">
          <MkIcon name="arrow" className="h-4 w-4" />
        </button>
      </div>
    </nav>
  );
}
