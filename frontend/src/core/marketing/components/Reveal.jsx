import { useEffect, useRef, useState } from 'react';

/** Fades its content in when it scrolls into view. variant: up (default), scale, left. No motion with reduced motion. */
export function Reveal({ as: Tag = 'div', delay = 0, variant, className = '', style, children, ...props }) {
  const ref = useRef(null);
  const [shown, setShown] = useState(() => typeof window === 'undefined' || typeof window.IntersectionObserver === 'undefined');
  useEffect(() => {
    if (shown || !ref.current) return undefined;
    const io = new IntersectionObserver(([e]) => { if (e.isIntersecting) { setShown(true); io.disconnect(); } }, { rootMargin: '0px 0px -6% 0px', threshold: 0.05 });
    io.observe(ref.current);
    return () => io.disconnect();
  }, [shown]);
  return <Tag ref={ref} data-variant={variant} className={`mk-reveal ${shown ? 'is-visible' : ''} ${className}`} style={{ transitionDelay: `${delay}ms`, ...style }} {...props}>{children}</Tag>;
}

/** Hook form for components that start a demo when visible. */
export function useVisible(threshold = 0.25) {
  const ref = useRef(null);
  const [visible, setVisible] = useState(() => typeof window === 'undefined' || typeof window.IntersectionObserver === 'undefined');
  useEffect(() => {
    if (visible || !ref.current) return undefined;
    const io = new IntersectionObserver(([e]) => { if (e.isIntersecting) { setVisible(true); io.disconnect(); } }, { threshold });
    io.observe(ref.current);
    return () => io.disconnect();
  }, [visible, threshold]);
  return [ref, visible];
}
