import { useState } from 'react';
import { MkIcon } from './MkIcon.jsx';

const BOX = { lg: 'aspect-[16/10] w-full max-w-xl', sm: 'aspect-[16/9] w-full', thumb: 'aspect-[16/10] w-24 shrink-0 sm:w-28' };

/** Compressed web copy of an industry PNG: /images/Retail.png -> /images/web/Retail.webp (made by scripts/optimize-images.py). */
export const webSrc = (src) => (src && /^\/images\/[^/]+\.png$/.test(src) ? src.replace(/^\/images\/(.+)\.png$/, '/images/web/$1.webp') : src);

/**
 * Industry artwork (a transparent PNG from /public/images) floating on a soft tinted glow.
 * Loads the compressed WebP copy first, then the original PNG if no copy exists yet, then a tinted icon panel if the
 * image is missing altogether, so an image slot never looks broken.
 */
export function IndustryImage({ src, alt, icon, tint, size = 'lg' }) {
  const sources = [webSrc(src), src].filter((x, i, a) => x && a.indexOf(x) === i);
  const [attempt, setAttempt] = useState(0);
  const failed = attempt >= sources.length;
  const thumb = size === 'thumb';
  const glow = `radial-gradient(60% 55% at 50% 60%, ${tint.from}33, transparent 70%)`;

  return (
    <div className={`relative ${thumb ? '' : 'mx-auto'} ${BOX[size]}`}>
      <div className={`absolute inset-0 ${thumb ? 'rounded-xl' : 'rounded-[2rem]'}`} style={{ background: glow }} aria-hidden />
      {failed ? (
        <div className={`absolute grid place-items-center border border-dashed border-[#C5CCD8] bg-white/60 dark:border-white/15 dark:bg-white/[.03] ${thumb ? 'inset-[6%] rounded-xl' : 'inset-[8%] rounded-2xl'}`} role="img" aria-label={alt}>
          <span className={`grid place-items-center text-white shadow-[0_18px_36px_-14px_rgba(0,0,0,.45)] ${thumb ? 'h-10 w-10 rounded-xl' : 'h-16 w-16 rounded-2xl'}`} style={{ background: `linear-gradient(145deg, ${tint.from}, ${tint.to})` }}>
            <MkIcon name={icon} className={thumb ? 'h-5 w-5' : 'h-8 w-8'} />
          </span>
        </div>
      ) : (
        <img
          key={sources[attempt]}
          src={sources[attempt]}
          alt={alt}
          loading="lazy"
          decoding="async"
          width={1672}
          height={941}
          onError={() => setAttempt((a) => a + 1)}
          className={`relative h-full w-full object-contain ${thumb ? 'drop-shadow-[0_12px_16px_rgba(10,26,63,.25)]' : 'drop-shadow-[0_30px_40px_rgba(10,26,63,.28)]'} ${size === 'lg' ? 'mk-float' : ''}`}
        />
      )}
    </div>
  );
}
