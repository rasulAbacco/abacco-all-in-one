import { Link } from 'react-router-dom';
import { ENGINE_IMAGE } from '../data/industries.js';
import { ENGINE_COPY, engineStatus, platformsByEngine } from '../data/platforms.js';
import { useTilt } from '../hooks/useTilt.js';
import { IndustryImage } from './IndustryImage.jsx';
import { StatusBadge } from './StatusBadge.jsx';
import { ENGINE_TINT } from './ui.js';

/** Generic industry tile: artwork on top, title + status, text and a footer line. Tilts toward the pointer. */
export function IndustryCard({ to, title, text, footer, status, icon, tint, image, compact = false }) {
  const { ref, handlers } = useTilt({ max: 8 });
  return (
    <Link to={to} ref={ref} {...handlers} className="mk-tilt-card group relative flex h-full flex-col rounded-2xl border border-[#DDE2EA] bg-white p-5 hover:border-[#C5CCD8] hover:shadow-[0_30px_60px_-30px_rgba(10,26,63,.4)] dark:border-white/10 dark:bg-[#0E1628] dark:hover:border-white/20">
      <div className="transition-transform duration-500 group-hover:scale-[1.04]"><IndustryImage src={image} alt="" icon={icon} tint={tint} size="sm" /></div>
      <div className={`mt-4 flex gap-2 ${compact ? 'flex-col items-start' : 'items-center justify-between'}`}><h3 className="text-base font-semibold text-[#0A1A3F] dark:text-white">{title}</h3><StatusBadge status={status} /></div>
      <p className="mt-2 text-sm leading-relaxed text-slate-500 dark:text-[#98A2B6]">{text}</p>
      {footer && <p className="mt-auto pt-4 text-xs font-medium text-slate-400">{footer}</p>}
    </Link>
  );
}

/** One of the four industry engines. */
export function IndustryTile({ engine, to = `/industries#${engine}` }) {
  return (
    <IndustryCard
      to={to}
      title={ENGINE_COPY[engine].title}
      text={ENGINE_COPY[engine].text}
      footer={platformsByEngine(engine).map((p) => p.name).join(' · ')}
      status={engineStatus(engine)}
      icon={ENGINE_COPY[engine].icon}
      tint={ENGINE_TINT[engine]}
      image={ENGINE_IMAGE[engine]}
    />
  );
}
