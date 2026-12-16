import { Fragment } from 'react';
import { Link } from 'react-router-dom';
import { CtaBanner } from '../components/CtaBanner.jsx';
import { IndustryImage } from '../components/IndustryImage.jsx';
import { IndustryNav } from '../components/IndustryNav.jsx';
import { MkIcon } from '../components/MkIcon.jsx';
import { SectionHeading } from '../components/SectionHeading.jsx';
import { PageHero } from '../components/PageHero.jsx';
import { Reveal } from '../components/Reveal.jsx';
import { StatusBadge } from '../components/StatusBadge.jsx';
import { mk } from '../components/ui.js';
import { industryList } from '../data/industries.js';
import { STATUS } from '../data/platforms.js';
import { usePageMeta } from '../hooks/usePageMeta.js';

const INDUSTRIES = industryList();
const num = (i) => String(i + 1).padStart(2, '0');
const PLATFORM_COUNT = INDUSTRIES.reduce((s, i) => s + i.items.length, 0);

const rowBase = 'flex items-center justify-between gap-2 rounded-lg border border-[#DDE2EA] bg-white px-3.5 py-2.5 text-sm dark:border-white/10 dark:bg-white/[.02]';

/** One industry in full: status, copy, challenges and platform grid on one side, its artwork on the other. */
function IndustrySection({ ind, idx }) {
  const allSoon = ind.items.every((i) => i.status === STATUS.SOON);
  return (
    <section id={ind.key} className={`scroll-mt-[136px] ${idx % 2 ? mk.sectionAlt : mk.section}`} aria-labelledby={`ind-${ind.key}`}>
      <div className={`${mk.container} grid items-center gap-10 lg:max-w-[1320px] lg:gap-12 ${idx % 2 ? 'lg:grid-cols-[minmax(0,1.35fr)_minmax(0,1fr)]' : 'lg:grid-cols-[minmax(0,1fr)_minmax(0,1.35fr)]'}`}>
        <Reveal className={idx % 2 ? 'lg:order-2' : ''}>
          <div className="flex items-center gap-3"><span className="font-mono text-sm font-semibold tracking-wider text-slate-400" aria-hidden>{num(idx)}</span><StatusBadge status={ind.status} /></div>
          <h2 id={`ind-${ind.key}`} className={`${mk.h2} mt-5`}>{ind.title}</h2>
          <p className={`${mk.lead} mt-4`}>{ind.text}</p>
          <p className="mt-8 text-xs font-semibold tracking-[0.14em] text-slate-400 uppercase">Challenges we solve</p>
          <ul className="mt-4 space-y-3">{ind.needs.map((n) => <li key={n} className="flex gap-3 text-[15px] text-slate-600 dark:text-[#A3ADC2]"><MkIcon name="check" className={mk.check} />{n}</li>)}</ul>
          <p className="mt-8 text-xs font-semibold tracking-[0.14em] text-slate-400 uppercase">{allSoon ? 'Planned billing platforms' : 'Billing platforms'}</p>
          <ul className="mt-4 grid gap-2 sm:grid-cols-2">
            {ind.items.map((it) => {
              const label = <span className="flex items-center gap-2"><MkIcon name={it.icon} className="h-4 w-4 shrink-0 text-slate-400" />{it.name}</span>;
              const muted = it.status === STATUS.SOON;
              return (
                <li key={it.name}>
                  {it.to ? (
                    <Link to={it.to} className={`${rowBase} transition hover:border-[#A9B4C6] dark:hover:border-white/25 ${muted ? 'text-slate-500 dark:text-[#98A2B6]' : 'font-medium text-[#0A1A3F] dark:text-white'}`}>{label}<StatusBadge status={it.status} /></Link>
                  ) : (
                    <div className={`${rowBase} text-slate-500 dark:text-[#98A2B6]`}>{label}<StatusBadge status={it.status} /></div>
                  )}
                </li>
              );
            })}
          </ul>
        </Reveal>
        <Reveal variant="scale" className={idx % 2 ? 'lg:order-1' : ''}><IndustryImage src={ind.image} alt={`${ind.title} illustration`} icon={ind.icon} tint={ind.tint} /></Reveal>
      </div>
    </section>
  );
}

export function IndustriesPage() {
  usePageMeta('Industries', `Abacco billing platforms for ${INDUSTRIES.length} industries: food & beverage, retail, hospitality, health, manufacturing, construction, transport, education and more.`);
  return (
    <>
      <PageHero eyebrow="Industries" title="Built around how" accent="your industry works"
        subtitle={`One secure core, ${INDUSTRIES.length} industries and ${PLATFORM_COUNT} billing platforms. Each shows its real status: Live, Developing or Coming soon.`} />
      <IndustryNav items={INDUSTRIES} />
      {INDUSTRIES.map((ind, idx) => (
        <Fragment key={ind.key}>
          {ind.roadmap && (
            <div id="coming-next" className={`${mk.container} border-t border-[#DDE2EA] pt-20 sm:pt-28 dark:border-white/10`}>
              <SectionHeading eyebrow="Coming next" title="More industries" accent="on the roadmap" subtitle="Billing platforms we plan to build on the same secure core. They are not available yet, and each is marked Coming soon until it launches." />
            </div>
          )}
          <IndustrySection ind={ind} idx={idx} />
        </Fragment>
      ))}
      <CtaBanner />
    </>
  );
}
