import { Link } from 'react-router-dom';
import { CtaBanner } from '../components/CtaBanner.jsx';
import { MkIcon } from '../components/MkIcon.jsx';
import { PageHero } from '../components/PageHero.jsx';
import { PlatformCard } from '../components/PlatformCard.jsx';
import { Reveal } from '../components/Reveal.jsx';
import { SectionHeading } from '../components/SectionHeading.jsx';
import { StatusBadge } from '../components/StatusBadge.jsx';
import { mk } from '../components/ui.js';
import { PLATFORMS, STATUS, STATUS_LABEL, platformsByStatus } from '../data/platforms.js';
import { usePageMeta } from '../hooks/usePageMeta.js';

const ORDER = [STATUS.LIVE, STATUS.DEV, STATUS.SOON];
const INTRO = {
  [STATUS.LIVE]: 'Tested end to end and ready for your business today.',
  [STATUS.DEV]: 'Running on the same engines as our live platforms, now being finished and tested for each business type.',
  [STATUS.SOON]: 'Planned for upcoming releases. Not available to buy yet.',
};

/** Detail block for a live platform: what is included, taken from the platform's module config. */
function PlatformDetail({ p, flip }) {
  return (
    <Reveal id={p.slug} className={`scroll-mt-28 grid items-center gap-10 rounded-[2rem] border border-slate-200/80 bg-white p-8 sm:p-12 lg:grid-cols-2 dark:border-white/10 dark:bg-[#0C1630] ${flip ? 'lg:[&>*:first-child]:order-2' : ''}`}>
      <div>
        <div className="flex items-center gap-3"><span className={mk.iconTile}><MkIcon name={p.icon} /></span><StatusBadge status={p.status} /></div>
        <h3 className="mt-6 text-3xl font-semibold tracking-tight text-[#0B1B3F] dark:text-white">{p.name}</h3>
        <p className={`${mk.lead} mt-3`}>{p.tagline}</p>
        <ul className="mt-6 grid gap-2.5 sm:grid-cols-2">
          {p.highlights.map((h) => <li key={h} className="flex gap-2.5 text-sm text-slate-600 dark:text-slate-300"><MkIcon name="check" className="mt-0.5 h-4 w-4 shrink-0 text-[#2F5BEA] dark:text-[#8FB0FF]" />{h}</li>)}
        </ul>
        <div className="mt-8 flex flex-wrap gap-3"><Link to="/register" className={mk.btnPrimary}>Start free trial</Link><Link to="/pricing" className={mk.btnGhost}>See pricing</Link></div>
      </div>
      <div className="rounded-3xl bg-[#F5F7FC] p-6 dark:bg-white/[.03]">
        <p className="text-xs font-semibold tracking-[0.16em] text-slate-400 uppercase">Modules included</p>
        <div className="mt-4 flex flex-wrap gap-2">
          {p.modules.map((m) => <span key={m} className="rounded-full border border-slate-200 bg-white px-3 py-1.5 text-xs font-medium text-slate-600 dark:border-white/10 dark:bg-white/5 dark:text-slate-300">{m}</span>)}
        </div>
      </div>
    </Reveal>
  );
}

export function ServicesPage() {
  usePageMeta('Platforms', 'Abacco platforms for restaurants, supermarkets, cafés, bars, retail stores, hotels, wholesalers and clinics, with live availability for each.');
  return (
    <>
      <PageHero eyebrow="Services & platforms" title={`${PLATFORMS.length} business platforms,`} accent="one Abacco" subtitle="Every platform is the same secure Abacco core, configured with the screens, modules and roles for your type of business.">
        {ORDER.map((s) => <span key={s} className="inline-flex items-center gap-2 text-sm text-slate-600 dark:text-slate-300"><StatusBadge status={s} /> {platformsByStatus(s).length}</span>)}
      </PageHero>

      <section className="pb-8">
        <div className={`${mk.container} space-y-8`}>
          {platformsByStatus(STATUS.LIVE).map((p, i) => <PlatformDetail key={p.slug} p={p} flip={i % 2 === 1} />)}
        </div>
      </section>

      {ORDER.slice(1).map((s) => (
        <section key={s} className={s === STATUS.DEV ? mk.section : mk.sectionAlt}>
          <div className={mk.container}>
            <SectionHeading eyebrow={STATUS_LABEL[s]} title={s === STATUS.DEV ? 'In development' : 'Coming soon'} subtitle={INTRO[s]} />
            <div className="mt-14 grid gap-6 sm:grid-cols-2 lg:grid-cols-3">
              {platformsByStatus(s).map((p, i) => <Reveal key={p.slug} id={p.slug} delay={(i % 3) * 70} className="scroll-mt-28"><PlatformCard platform={p} /></Reveal>)}
            </div>
          </div>
        </section>
      ))}
      <CtaBanner />
    </>
  );
}
