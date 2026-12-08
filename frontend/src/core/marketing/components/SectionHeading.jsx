import { mk } from './ui.js';
import { Reveal } from './Reveal.jsx';

/** Eyebrow + heading (accent words in the navy-to-blue gradient) + supporting line. */
export function SectionHeading({ eyebrow, title, accent, subtitle, center = true, as: H = 'h2', className = '' }) {
  return (
    <Reveal className={`${center ? 'mx-auto max-w-3xl text-center' : 'max-w-2xl'} ${className}`}>
      {eyebrow && <p className={mk.eyebrow}><span className="h-px w-5 bg-current opacity-60" />{eyebrow}</p>}
      <H className={`${H === 'h1' ? mk.h1 : mk.h2} mt-4`}>{title}{accent && <> <span className={mk.accent}>{accent}</span></>}</H>
      {subtitle && <p className={`${mk.lead} mt-5`}>{subtitle}</p>}
    </Reveal>
  );
}
