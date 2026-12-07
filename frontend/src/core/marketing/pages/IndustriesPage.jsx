import { Link } from 'react-router-dom';
import { CtaBanner } from '../components/CtaBanner.jsx';
import { MkIcon } from '../components/MkIcon.jsx';
import { PageHero } from '../components/PageHero.jsx';
import { Reveal } from '../components/Reveal.jsx';
import { StatusBadge } from '../components/StatusBadge.jsx';
import { mk } from '../components/ui.js';
import { ENGINE_COPY, ENGINE_ORDER, STATUS, engineStatus, platformsByEngine } from '../data/platforms.js';
import { usePageMeta } from '../hooks/usePageMeta.js';

const NEEDS = {
  food: ['Busy service with tables, tabs and takeaway at once', 'Kitchen tickets that never get lost', 'Recipe costs and waste eating into margins'],
  retail: ['Long queues at the till', 'Weighed goods, deposits and promotions', 'Stock spread across shelves, stores and suppliers'],
  special: ['Rooms, folios and housekeeping in sync', 'Licence checks before every sale', 'Delivery routes with proof of delivery'],
  health: ['Patient privacy above everything', 'Appointments without double bookings', 'Clinical notes, consent and billing together'],
};

export function IndustriesPage() {
  usePageMeta('Industries', 'Abacco serves food & drink, retail, hospitality & wholesale and healthcare businesses through four industry engines.');
  return (
    <>
      <PageHero eyebrow="Industries" title="Built around how" accent="your industry works" subtitle="Four industry engines share one secure core. Each engine adds the workflows its businesses need, so a café, a supermarket and a clinic each get the right tools." />
      <div className="pb-8">
        {ENGINE_ORDER.map((e, idx) => {
          const list = platformsByEngine(e);
          return (
            <section key={e} id={e} className={`scroll-mt-24 ${idx % 2 ? mk.sectionAlt : mk.section}`} aria-labelledby={`ind-${e}`}>
              <div className={`${mk.container} grid gap-12 lg:grid-cols-[1fr_1.15fr]`}>
                <Reveal>
                  <div className="flex items-center gap-3"><span className={mk.iconTile}><MkIcon name={ENGINE_COPY[e].icon} /></span><StatusBadge status={engineStatus(e)} /></div>
                  <h2 id={`ind-${e}`} className={`${mk.h2} mt-6`}>{ENGINE_COPY[e].title}</h2>
                  <p className={`${mk.lead} mt-4`}>{ENGINE_COPY[e].text}</p>
                  <p className="mt-8 text-xs font-semibold tracking-[0.16em] text-slate-400 uppercase">Challenges we solve</p>
                  <ul className="mt-4 space-y-3">
                    {NEEDS[e].map((n) => <li key={n} className="flex gap-3 text-[15px] text-slate-600 dark:text-slate-300"><MkIcon name="target" className="mt-0.5 h-4 w-4 shrink-0 text-[#C9A54C]" />{n}</li>)}
                  </ul>
                </Reveal>
                <div className="grid gap-4 sm:grid-cols-2">
                  {list.map((p, i) => (
                    <Reveal key={p.slug} delay={i * 70}>
                      <Link to={`/services#${p.slug}`} className={`mk-lift flex h-full flex-col rounded-3xl border border-slate-200/80 bg-white p-6 dark:border-white/10 dark:bg-[#0C1630] ${p.status === STATUS.SOON ? 'opacity-80' : ''}`}>
                        <div className="flex items-center justify-between"><MkIcon name={p.icon} className="h-6 w-6 text-[#2F5BEA] dark:text-[#8FB0FF]" /><StatusBadge status={p.status} /></div>
                        <h3 className="mt-5 font-semibold text-[#0B1B3F] dark:text-white">{p.name}</h3>
                        <p className="mt-1.5 text-sm text-slate-500 dark:text-slate-400">{p.tagline}</p>
                      </Link>
                    </Reveal>
                  ))}
                </div>
              </div>
            </section>
          );
        })}
      </div>
      <CtaBanner />
    </>
  );
}
