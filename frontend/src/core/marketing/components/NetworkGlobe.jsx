import { useEffect, useRef, useState } from 'react';
import { useShellStore } from '../../../store/session.store.js';

/** True when a WebGL scene is worth running: desktop-size screen, WebGL available, motion allowed. */
function canRun3D() {
  if (typeof window === 'undefined') return false;
  if (window.matchMedia?.('(prefers-reduced-motion: reduce)').matches) return false;
  if (window.innerWidth < 768) return false;
  try {
    const c = document.createElement('canvas');
    return !!(c.getContext('webgl2') || c.getContext('webgl'));
  } catch { return false; }
}

/** Static fallback (mobile, reduced motion, no WebGL, and while three.js loads). */
function GlobeFallback() {
  return (
    <svg viewBox="0 0 400 400" className="h-full w-full" aria-hidden>
      <defs><radialGradient id="mk-gf" cx="40%" cy="35%"><stop offset="0" stopColor="#6E8BD8" stopOpacity=".35" /><stop offset="1" stopColor="#13307A" stopOpacity=".05" /></radialGradient></defs>
      <circle cx="200" cy="200" r="150" fill="url(#mk-gf)" className="stroke-[#A9B4C6] dark:stroke-white/20" />
      {[30, 60, 90, 120].map((rx) => <ellipse key={rx} cx="200" cy="200" rx={rx} ry="150" fill="none" className="stroke-[#13307A]/20 dark:stroke-white/10" />)}
      {[-100, -50, 0, 50, 100].map((y) => <ellipse key={y} cx="200" cy={200 + y} rx={Math.sqrt(150 ** 2 - y ** 2)} ry="14" fill="none" className="stroke-[#13307A]/15 dark:stroke-white/10" />)}
      <ellipse cx="200" cy="200" rx="185" ry="48" fill="none" transform="rotate(-18 200 200)" className="stroke-[#A9B4C6] dark:stroke-white/25" />
      {[[248, 214], [150, 150], [292, 160], [182, 274], [120, 228]].map(([x, y], i) => <g key={i}><path d={`M248 214 Q ${(248 + x) / 2} ${Math.min(214, y) - 50} ${x} ${y}`} fill="none" stroke="#2F5BEA" strokeWidth="1.5" strokeDasharray="4 4" /><circle cx={x} cy={y} r="4" fill="#2F5BEA" /></g>)}
      <circle cx="248" cy="214" r="7" className="fill-[#13307A] dark:fill-white" />
    </svg>
  );
}

/** Rotating network globe. three.js is only downloaded when the scene can actually run. */
export function NetworkGlobe({ className = '' }) {
  const canvas = useRef(null);
  const { theme } = useShellStore();
  const [mode, setMode] = useState('fallback');
  useEffect(() => { if (canRun3D()) setMode('webgl'); }, []);
  useEffect(() => {
    if (mode !== 'webgl' || !canvas.current) return undefined;
    let cleanup = null;
    let alive = true;
    import('./GlobeScene.js').then(({ mountGlobe }) => {
      if (alive && canvas.current) cleanup = mountGlobe(canvas.current, { dark: theme === 'dark' });
    }).catch(() => alive && setMode('fallback'));
    return () => { alive = false; cleanup?.(); };
  }, [mode, theme]);
  return (
    <div className={`relative ${className}`} role="img" aria-label="Globe showing Abacco connecting businesses around the world">
      {mode === 'webgl' ? <canvas key={theme} ref={canvas} data-testid="globe-webgl" className="h-full w-full" /> : <GlobeFallback />}
    </div>
  );
}
