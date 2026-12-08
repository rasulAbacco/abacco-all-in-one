import { useCallback, useEffect, useRef } from 'react';

const reduced = () => typeof window !== 'undefined' && window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
const finePointer = () => typeof window !== 'undefined' && window.matchMedia?.('(pointer: fine)').matches;

/**
 * Mouse-following tilt: writes --rx / --ry on the target element (CSS does the transform).
 * Off for touch screens and reduced motion. `max` is degrees at the edge.
 */
export function useTilt({ max = 6 } = {}) {
  const ref = useRef(null);
  const frame = useRef(0);
  const onMouseMove = useCallback((e) => {
    const el = ref.current;
    if (!el || reduced() || !finePointer()) return;
    const r = e.currentTarget.getBoundingClientRect();
    const x = (e.clientX - r.left) / r.width - 0.5;
    const y = (e.clientY - r.top) / r.height - 0.5;
    cancelAnimationFrame(frame.current);
    frame.current = requestAnimationFrame(() => {
      el.style.setProperty('--rx', `${(-y * max).toFixed(2)}deg`);
      el.style.setProperty('--ry', `${(x * max * 1.3).toFixed(2)}deg`);
    });
  }, [max]);
  const onMouseLeave = useCallback(() => {
    cancelAnimationFrame(frame.current);
    ref.current?.style.setProperty('--rx', '0deg');
    ref.current?.style.setProperty('--ry', '0deg');
  }, []);
  useEffect(() => () => cancelAnimationFrame(frame.current), []);
  return { ref, handlers: { onMouseMove, onMouseLeave } };
}

/** Scroll parallax: writes --py (px) on the element, proportional to its distance from the viewport centre. */
export function useParallax(ref, strength = 0.08) {
  useEffect(() => {
    const el = ref.current;
    if (!el || reduced()) return undefined;
    let raf = 0;
    const update = () => {
      raf = 0;
      const r = el.getBoundingClientRect();
      const offset = r.top + r.height / 2 - window.innerHeight / 2;
      el.style.setProperty('--py', `${(-offset * strength).toFixed(1)}px`);
    };
    const on = () => { if (!raf) raf = requestAnimationFrame(update); };
    update();
    window.addEventListener('scroll', on, { passive: true });
    return () => { window.removeEventListener('scroll', on); cancelAnimationFrame(raf); };
  }, [ref, strength]);
}
