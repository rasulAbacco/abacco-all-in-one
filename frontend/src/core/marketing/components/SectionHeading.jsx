import { mk } from './ui.js';
import { Reveal } from './Reveal.jsx';

/** Eyebrow + heading (optional serif accent words) + supporting line. */
export function SectionHeading({ eyebrow, title, accent, subtitle, center = true, as: H = 'h2' }) {
  return (
    <Reveal className={center ? 'mx-auto max-w-3xl text-center' : 'max-w-3xl'}>
      {eyebrow && <span className={mk.eyebrow}>{eyebrow}</span>}
      <H className={`${H === 'h1' ? mk.h1 : mk.h2} mt-5`}>{title}{accent && <> <span className={mk.serif}>{accent}</span></>}</H>
      {subtitle && <p className={`${mk.lead} mt-5`}>{subtitle}</p>}
    </Reveal>
  );
}
