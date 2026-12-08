import { Link } from 'react-router-dom';
import { CtaBanner } from '../components/CtaBanner.jsx';
import { MkIcon } from '../components/MkIcon.jsx';
import { PageHero } from '../components/PageHero.jsx';
import { Reveal } from '../components/Reveal.jsx';
import { SectionHeading } from '../components/SectionHeading.jsx';
import { Stage3D } from '../components/Stage3D.jsx';
import { StatusBadge } from '../components/StatusBadge.jsx';
import { RestaurantMockup, SupermarketMockup } from '../components/mockups/ProductMockups.jsx';
import { ENGINE_TINT, mk } from '../components/ui.js';
import { ENGINE_COPY, ENGINE_ORDER, PLATFORMS, STATUS, platformsByEngine, platformsByStatus } from '../data/platforms.js';
import { usePageMeta } from '../hooks/usePageMeta.js';

const MOCKUP = { restaurant: <RestaurantMockup />, supermarket: <SupermarketMockup /> };

/** Live platform: its own 3D screen, highlights and included modules. */
function LivePlatform({ p, flip }) {
  return (
    <section id={p.slug} className={`scroll-mt-24 ${flip ? mk.sectionAlt : mk.section} overflow-hidden`} aria-labelledby={`lp-${p.slug}`}>
      <div className={`${mk.container} grid items-center gap-14 lg:grid-cols-2`}>
        <Reveal className={flip ? 'lg:order-2' : ''}>
          <div className="flex items-center gap-3">
            <span className="grid h-11 w-11 place-items-center rounded-xl text-white shadow-[0_10px_22px_-12px_rgba(0,0,0,.6)]" style={{ background: `linear-gradient(145deg, ${ENGINE_TINT[p.engine].from}, ${ENGINE_TINT[p.engine].to})` }}><MkIcon name={p.icon} /></span>
            <StatusBadge status={p.status} />
          </div>
          <h2 id={`lp-${p.slug}`} className={`${mk.h2} mt-6`}>{p.name}</h2>
          <p className={`${mk.lead} mt-4`}>{p.tagline}</p>
          <ul className="mt-7 grid gap-3 sm:grid-cols-2">
            {p.highlights.map((h) => <li key={h} className="flex gap-2.5 text-[15px] text-slate-600 dark:text-[#A3ADC2]"><MkIcon name="check" className={mk.check} />{h}</li>)}
          </ul>
          <details className="group mt-7 rounded-xl border border-[#DDE2EA] bg-white/70 px-5 py-4 dark:border-white/10 dark:bg-white/[.02]">
            <summary className="flex cursor-pointer list-none items-center justify-between text-sm font-semibold text-[#0A1A3F] dark:text-white">{p.modules.length} modules included<MkIcon name="arrow" className="h-4 w-4 rotate-90 transition group-open:-rotate-90" /></summary>
            <div className="mt-4 flex flex-wrap gap-1.5">{p.modules.map((m) => <span key={m} className={mk.chip}>{m}</span>)}</div>
          </details>
          <div className="mt-8 flex flex-wrap gap-3"><Link to="/register" className={mk.btnPrimary}>Start free trial <MkIcon name="arrow" className="h-4 w-4" /></Link><Link to="/pricing" className={mk.btnGhost}>See pricing</Link></div>
        </Reveal>
        <Reveal variant="scale" className={`px-4 py-8 sm:px-8 ${flip ? 'lg:order-1' : ''}`}>
          <Stage3D variant={flip ? 'mk-tilt-soft' : ''} label={`${p.name} screen (illustration with sample data)`}>{MOCKUP[p.slug]}</Stage3D>
        </Reveal>
      </div>
    </section>
  );
}

/** Roadmap: platforms that are not live, grouped by engine in a compact list (no buy buttons). */
function Roadmap() {
  const rows = ENGINE_ORDER.map((e) => ({ e, list: platformsByEngine(e).filter((p) => p.status !== STATUS.LIVE) })).filter((r) => r.list.length);
  return (
    <div className="overflow-hidden rounded-2xl border border-[#DDE2EA] bg-white dark:border-white/10 dark:bg-[#0E1628]">
      {rows.map(({ e, list }, ri) => (
        <div key={e} className={`grid gap-4 p-6 md:grid-cols-[220px_1fr] ${ri ? 'border-t border-[#E6EAF0] dark:border-white/[.06]' : ''}`}>
          <div className="flex items-center gap-3">
            <span className="grid h-9 w-9 place-items-center rounded-lg text-white" style={{ background: `linear-gradient(145deg, ${ENGINE_TINT[e].from}, ${ENGINE_TINT[e].to})` }}><MkIcon name={ENGINE_COPY[e].icon} className="h-4 w-4" /></span>
            <p className="font-semibold text-[#0A1A3F] dark:text-white">{ENGINE_COPY[e].title}</p>
          </div>
          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
            {list.map((p) => (
              <Reveal key={p.slug} id={p.slug} className="group scroll-mt-28 rounded-xl border border-transparent p-3 transition hover:border-[#DDE2EA] hover:bg-[#F6F7FA] dark:hover:border-white/10 dark:hover:bg-white/[.03]">
                <div className="flex items-center justify-between gap-2"><p className="flex items-center gap-2 text-sm font-semibold text-[#0A1A3F] dark:text-white"><MkIcon name={p.icon} className="h-4 w-4 text-slate-400" />{p.name}</p><StatusBadge status={p.status} /></div>
                <p className="mt-1.5 text-[13px] leading-relaxed text-slate-500 dark:text-[#98A2B6]">{p.tagline}</p>
              </Reveal>
            ))}
          </div>
        </div>
      ))}
    </div>
  );
}

export function ServicesPage() {
  usePageMeta('Platforms', 'Abacco platforms for restaurants, supermarkets, cafés, bars, retail stores, hotels, wholesalers and clinics, with live availability for each.');
  const live = platformsByStatus(STATUS.LIVE);
  return (
    <>
      <PageHero eyebrow="Services & platforms" title={`${PLATFORMS.length} business platforms.`} accent="One Abacco." subtitle="Every platform is the same secure Abacco core, configured with the screens, modules and roles for your type of business.">
        {[STATUS.LIVE, STATUS.DEV, STATUS.SOON].map((s) => <span key={s} className="inline-flex items-center gap-2 text-sm text-slate-600 dark:text-slate-300"><StatusBadge status={s} /> {platformsByStatus(s).length}</span>)}
      </PageHero>
      {live.map((p, i) => <LivePlatform key={p.slug} p={p} flip={i % 2 === 1} />)}
      <section className={mk.section}>
        <div className={mk.container}>
          <SectionHeading eyebrow="Roadmap" title="More platforms," accent="same engines" subtitle="In development: built and being tested for each business type. Coming soon: planned for upcoming releases, not available to buy yet." />
          <div className="mt-12"><Roadmap /></div>
        </div>
      </section>
      <CtaBanner />
    </>
  );
}
