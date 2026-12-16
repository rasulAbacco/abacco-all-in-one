import { useState } from 'react';
import { homeImage } from '../../data/homeMedia.js';
import { MkIcon } from '../MkIcon.jsx';

/**
 * A home-page 3D image slot: shows assets/home/<slot>.webp when it exists, otherwise `fallback` (an existing image or
 * a built-in illustration). `className` sizes the box; the image is contained inside it and floats on a soft glow.
 * `priority` is for art visible as the page opens (the hero): it loads first instead of lazily.
 */
export function HomeArt({ slot, alt = '', fallback = null, className = '', float = true, glow = '#2F5BEA', priority = false }) {
  const src = homeImage(slot);
  const [broken, setBroken] = useState(false);
  if (!src || broken) return fallback;
  return (
    <div className={`relative ${className}`}>
      <div className="absolute inset-[6%] rounded-[2rem]" style={{ background: `radial-gradient(60% 55% at 50% 60%, ${glow}2e, transparent 70%)` }} aria-hidden />
      <img src={src} alt={alt} loading={priority ? 'eager' : 'lazy'} fetchPriority={priority ? 'high' : undefined} decoding="async" onError={() => setBroken(true)}
        className={`relative h-full w-full object-contain drop-shadow-[0_30px_40px_rgba(10,26,63,.25)] ${float ? 'mk-float' : ''}`} />
    </div>
  );
}

/** Glossy 3D icon block (placeholder for a module image): gradient cube with depth, highlight and floor shadow. */
export function Icon3D({ icon, tint = ['#2F5BEA', '#13307A'], className = '' }) {
  return (
    <div className={`mk-icon3d relative grid place-items-center ${className}`} aria-hidden>
      <span className="mk-icon3d-floor" />
      <span className="mk-icon3d-block grid place-items-center text-white" style={{ '--from': tint[0], '--to': tint[1] }}>
        <MkIcon name={icon} className="h-[42%] w-[42%] drop-shadow-[0_4px_6px_rgba(0,0,0,.25)]" />
      </span>
    </div>
  );
}

/** Abacco mark on a glowing glass pedestal: the centre of the hero hub and the Why Abacco placeholder. */
export function BrandPedestal({ className = '', label = 'Abacco' }) {
  return (
    <div className={`mk-pedestal relative ${className}`} aria-hidden>
      <span className="mk-pedestal-ring" />
      <span className="mk-pedestal-ring mk-pedestal-ring-2" />
      <span className="mk-pedestal-base" />
      <span className="mk-pedestal-top grid place-items-center">
        <img src="/brand/abacco-mark.webp" alt="" className="mk-float h-[58%] w-auto drop-shadow-[0_14px_18px_rgba(19,48,122,.45)]" />
      </span>
      {label && <span className="absolute bottom-[6%] left-1/2 -translate-x-1/2 rounded-full bg-[#13307A] px-3 py-1 text-[10px] font-bold tracking-[0.18em] whitespace-nowrap text-white uppercase shadow-lg sm:text-[11px] dark:bg-white dark:text-[#13307A]">{label}</span>}
    </div>
  );
}
