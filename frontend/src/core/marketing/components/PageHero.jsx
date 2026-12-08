import { mk } from './ui.js';
import { Reveal } from './Reveal.jsx';

/** Inner-page header: animated aurora + fine grid, one h1, optional visual on the right (split layout). */
export function PageHero({ eyebrow, title, accent, subtitle, children, visual }) {
  return (
    <section className="relative overflow-hidden pt-32 pb-16 sm:pt-40 sm:pb-24">
      <div className="mk-aurora" /><div className="mk-gridbg" />
      <div className={`${mk.container} relative ${visual ? 'grid items-center gap-12 lg:grid-cols-[1.05fr_1fr]' : ''}`}>
        <Reveal className={visual ? '' : 'mx-auto max-w-3xl text-center'}>
          {eyebrow && <p className={mk.eyebrow}><span className="h-px w-5 bg-current opacity-60" />{eyebrow}</p>}
          <h1 className={`${mk.h1} mt-5`}>{title}{accent && <> <span className={mk.accent}>{accent}</span></>}</h1>
          {subtitle && <p className={`${mk.lead} mt-6 ${visual ? 'max-w-xl' : 'mx-auto max-w-2xl'}`}>{subtitle}</p>}
          {children && <div className={`mt-9 flex flex-wrap items-center gap-3 ${visual ? '' : 'justify-center'}`}>{children}</div>}
        </Reveal>
        {visual && <Reveal delay={150} variant="scale">{visual}</Reveal>}
      </div>
    </section>
  );
}
