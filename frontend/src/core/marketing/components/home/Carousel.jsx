import { useCallback, useEffect, useRef, useState } from 'react';
import { MkIcon } from '../MkIcon.jsx';

const reduced = () => typeof window !== 'undefined' && window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;

/**
 * Horizontal snap carousel. Cards per view come from CSS (.mk-car-item): 1.15 on phones, 2 from 640px, 3 from 1024px
 * and `perView` (default 4) from 1280px. Swipe, arrow buttons or arrow keys move it; it auto-advances every
 * `interval` ms while not hovered or focused, and never with reduced motion.
 */
export function Carousel({ items, renderItem, label, perView = 4, interval = 4500, getKey = (x, i) => x.key ?? i }) {
  const track = useRef(null);
  const paused = useRef(false);
  const [progress, setProgress] = useState({ start: 0, end: 0, atStart: true, atEnd: false });

  const measure = useCallback(() => {
    const el = track.current;
    if (!el) return;
    const max = el.scrollWidth - el.clientWidth;
    setProgress({ start: max > 0 ? el.scrollLeft / el.scrollWidth : 0, end: max > 0 ? (el.scrollLeft + el.clientWidth) / el.scrollWidth : 1, atStart: el.scrollLeft < 4, atEnd: el.scrollLeft > max - 4 });
  }, []);

  const step = useCallback((dir, wrap = false) => {
    const el = track.current;
    if (!el) return;
    const card = el.querySelector('.mk-car-item');
    const gap = parseFloat(getComputedStyle(el).columnGap) || 0;
    const by = card ? card.getBoundingClientRect().width + gap : el.clientWidth;
    const max = el.scrollWidth - el.clientWidth;
    if (wrap && dir > 0 && el.scrollLeft > max - 4) el.scrollTo({ left: 0, behavior: 'smooth' });
    else el.scrollBy({ left: dir * by, behavior: reduced() ? 'auto' : 'smooth' });
  }, []);

  useEffect(() => {
    measure();
    window.addEventListener('resize', measure);
    return () => window.removeEventListener('resize', measure);
  }, [measure]);

  useEffect(() => {
    if (!interval || reduced()) return undefined;
    const id = setInterval(() => { if (!paused.current && !document.hidden) step(1, true); }, interval);
    return () => clearInterval(id);
  }, [interval, step]);

  const pause = (v) => () => { paused.current = v; };
  const arrow = 'grid h-10 w-10 shrink-0 place-items-center rounded-full border border-[#DDE2EA] bg-white text-[#13307A] shadow-[0_8px_20px_-10px_rgba(10,26,63,.4)] transition hover:border-[#A9B4C6] disabled:opacity-40 dark:border-white/10 dark:bg-[#0E1628] dark:text-white';

  return (
    <div role="region" aria-roledescription="carousel" aria-label={label}
      onMouseEnter={pause(true)} onMouseLeave={pause(false)} onFocus={pause(true)} onBlur={pause(false)} onTouchStart={pause(true)}>
      <ul ref={track} onScroll={measure} tabIndex={0} aria-label={`${label}: use arrow keys to scroll`}
        onKeyDown={(e) => { if (e.key === 'ArrowRight') { e.preventDefault(); step(1); } if (e.key === 'ArrowLeft') { e.preventDefault(); step(-1); } }}
        className="mk-car-track mk-noscrollbar -mx-2 flex snap-x snap-mandatory gap-5 overflow-x-auto px-2 pt-2 pb-6 outline-none focus-visible:ring-2 focus-visible:ring-[#2F5BEA]/40"
        style={{ '--per-view': perView }}>
        {items.map((it, i) => <li key={getKey(it, i)} className="mk-car-item snap-start">{renderItem(it, i)}</li>)}
      </ul>
      <div className="mt-2 flex items-center gap-4">
        <div className="relative h-1 flex-1 overflow-hidden rounded-full bg-[#E6EAF0] dark:bg-white/10" aria-hidden>
          <span className="absolute inset-y-0 rounded-full bg-gradient-to-r from-[#13307A] to-[#2F5BEA] transition-all duration-300 dark:from-[#8EA8FF] dark:to-white"
            style={{ left: `${progress.start * 100}%`, width: `${Math.max(6, (progress.end - progress.start) * 100)}%` }} />
        </div>
        <button type="button" className={arrow} onClick={() => step(-1)} disabled={progress.atStart} aria-label="Previous"><MkIcon name="arrow" className="h-4 w-4 rotate-180" /></button>
        <button type="button" className={arrow} onClick={() => step(1)} disabled={progress.atEnd} aria-label="Next"><MkIcon name="arrow" className="h-4 w-4" /></button>
      </div>
    </div>
  );
}
