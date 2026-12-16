import { Link } from 'react-router-dom';
import { HERO_ORBIT } from '../../data/home.js';
import { useTilt } from '../../hooks/useTilt.js';
import { MkIcon } from '../MkIcon.jsx';
import { BrandPedestal, HomeArt } from './HomeArt.jsx';

/**
 * Hero visual: assets/home/hero-hub.webp when it exists; until then a live composition of the industry 3D images
 * orbiting the Abacco core, joined by animated connection lines. Scales with the viewport's width and height.
 */
export function HeroHub() {
  const { ref, handlers } = useTilt({ max: 5 });
  const composed = (
    <div className="mk-stage" {...handlers}>
      <div ref={ref} className="mk-tilt mk-tilt-flat mk-hero-hub relative mx-auto">
        <svg className="absolute inset-0 h-full w-full" viewBox="0 0 100 100" preserveAspectRatio="none" aria-hidden>
          <ellipse cx="50" cy="54" rx="44" ry="34" fill="none" stroke="currentColor" strokeWidth=".25" className="text-[#2F5BEA]/25 dark:text-[#8EA8FF]/25" vectorEffect="non-scaling-stroke" />
          <ellipse cx="50" cy="54" rx="30" ry="22" fill="none" stroke="currentColor" strokeWidth=".25" className="text-[#2F5BEA]/20 dark:text-[#8EA8FF]/20" vectorEffect="non-scaling-stroke" />
          {HERO_ORBIT.map((o) => (
            <line key={o.key} x1="50" y1="52" x2={o.x} y2={o.y} stroke="currentColor" strokeWidth="1.5" vectorEffect="non-scaling-stroke"
              className={`mk-flow text-[#2F5BEA]/45 dark:text-[#8EA8FF]/45 ${o.wide ? 'max-sm:hidden' : ''}`} />
          ))}
        </svg>
        <BrandPedestal className="absolute top-[52%] left-1/2 aspect-square w-[34%] -translate-x-1/2 -translate-y-1/2" label="Abacco core" />
        {HERO_ORBIT.map((o, i) => (
          <Link key={o.key} to={`/industries#${o.key}`} aria-label={`${o.label} industry`}
            className={`group absolute w-[33%] -translate-x-1/2 -translate-y-1/2 max-sm:w-[40%] ${o.wide ? 'max-sm:hidden' : ''}`} style={{ left: `${o.x}%`, top: `${o.y}%` }}>
            <img src={o.image} alt="" width={1672} height={941} loading={i < 2 ? 'eager' : 'lazy'} decoding="async"
              className={`mk-float ${i % 3 === 1 ? 'mk-float-b' : i % 3 === 2 ? 'mk-float-c' : ''} aspect-[16/9] w-full object-contain drop-shadow-[0_18px_22px_rgba(10,26,63,.28)] transition-transform duration-500 group-hover:scale-[1.06]`} />
            <span className="absolute -top-1 left-1/2 inline-flex -translate-x-1/2 items-center gap-1.5 rounded-full border border-white/80 bg-white/90 px-2.5 py-1 text-[10px] font-semibold whitespace-nowrap text-[#0A1A3F] shadow-[0_8px_20px_-8px_rgba(10,26,63,.35)] backdrop-blur sm:text-xs dark:border-white/10 dark:bg-[#0E1628]/90 dark:text-white">
              <MkIcon name={o.icon} className="h-3.5 w-3.5 text-[#2F5BEA] dark:text-[#8EA8FF]" />{o.label}
            </span>
          </Link>
        ))}
      </div>
    </div>
  );
  return <HomeArt slot="hero-hub" priority alt="Abacco connecting restaurants, retail, healthcare, hotels, schools and auto service" className="mk-hero-hub mx-auto" fallback={composed} />;
}
