import { mk } from './ui.js';
import { Reveal } from './Reveal.jsx';

/** Header band for inner pages: soft navy glow, grid texture, one h1. */
export function PageHero({ eyebrow, title, accent, subtitle, children }) {
  return (
    <section className="mk-hero-bg relative overflow-hidden pt-36 pb-20 sm:pt-44 sm:pb-24">
      <div className={`${mk.container} relative`}>
        <Reveal className="mx-auto max-w-3xl text-center">
          {eyebrow && <span className={mk.eyebrow}>{eyebrow}</span>}
          <h1 className={`${mk.h1} mt-6`}>{title}{accent && <> <span className={mk.serif}>{accent}</span></>}</h1>
          {subtitle && <p className={`${mk.lead} mx-auto mt-6 max-w-2xl`}>{subtitle}</p>}
          {children && <div className="mt-9 flex flex-wrap items-center justify-center gap-3">{children}</div>}
        </Reveal>
      </div>
    </section>
  );
}
