import { useTilt, useParallax } from '../hooks/useTilt.js';

/**
 * Perspective stage for software mockups: mouse-following tilt, scroll parallax and layered depth (children use
 * .mk-z1/.mk-z2/.mk-z3). variant: '' (strong angle), 'mk-tilt-soft', 'mk-tilt-flat'.
 */
export function Stage3D({ children, className = '', variant = '', parallax = 0.05, max = 6, label }) {
  const { ref, handlers } = useTilt({ max });
  useParallax(ref, parallax);
  return (
    <div className={`mk-stage ${className}`} role="img" aria-label={label} {...handlers}>
      <div ref={ref} className={`mk-tilt ${variant}`}>{children}</div>
    </div>
  );
}
