import { Link } from 'react-router-dom';
import { CtaBanner } from '../components/CtaBanner.jsx';
import { IndustryImage } from '../components/IndustryImage.jsx';
import { MkIcon } from '../components/MkIcon.jsx';
import { PageHero } from '../components/PageHero.jsx';
import { PlatformNav } from '../components/PlatformNav.jsx';
import { PlatformVisual } from '../components/PlatformVisual.jsx';
import { Reveal } from '../components/Reveal.jsx';
import { Stage3D } from '../components/Stage3D.jsx';
import { StatusBadge } from '../components/StatusBadge.jsx';
import { RestaurantMockup, SupermarketMockup } from '../components/mockups/ProductMockups.jsx';
import { mk } from '../components/ui.js';
import { industryList } from '../data/industries.js';
import { STATUS } from '../data/platforms.js';
import { usePageMeta } from '../hooks/usePageMeta.js';

// Same industries and platforms as /industries, in the same order. Statuses: PLATFORM_STATUS in data/platforms.js.
const INDUSTRIES = industryList();
const ALL = INDUSTRIES.flatMap((i) => i.items);
const MOCKUP = {
  restaurant: <Stage3D label="Restaurant screen (illustration with sample data)"><RestaurantMockup /></Stage3D>,
  supermarket: <Stage3D variant="mk-tilt-soft" label="Supermarket screen (illustration with sample data)"><SupermarketMockup /></Stage3D>,
};

/** One platform: text on one side, its 3D image on the other, alternating left and right. */
function PlatformRow({ p, ind, flip }) {
  return (
    <section id={p.id} className={`scroll-mt-[150px] ${flip ? mk.sectionAlt : mk.section} !py-16 sm:!py-24 overflow-hidden`} aria-labelledby={`lp-${p.id}`}>
      <div className={`${mk.container} grid items-center gap-10 lg:gap-12 ${flip ? 'lg:grid-cols-[1.2fr_1fr]' : 'lg:grid-cols-[1fr_1.2fr]'}`}>
        <Reveal className={flip ? 'lg:order-2' : ''}>
          <div className="flex flex-wrap items-center gap-3">
            <span className="grid h-11 w-11 place-items-center rounded-xl text-white shadow-[0_10px_22px_-12px_rgba(0,0,0,.6)]" style={{ background: `linear-gradient(145deg, ${ind.tint.from}, ${ind.tint.to})` }}><MkIcon name={p.icon} /></span>
            <StatusBadge status={p.status} />
            <span className="text-[11px] font-semibold tracking-[0.14em] text-slate-400 uppercase">{ind.title}</span>
          </div>
          <h2 id={`lp-${p.id}`} className={`${mk.h2} mt-6`}>{p.name}</h2>
          <p className={`${mk.lead} mt-4`}>{p.tagline}</p>
          <ul className="mt-7 grid gap-3 sm:grid-cols-2">
            {p.highlights.map((h) => <li key={h} className="flex gap-2.5 text-[15px] text-slate-600 dark:text-[#A3ADC2]"><MkIcon name="check" className={mk.check} />{h}</li>)}
          </ul>
          {p.modules.length > 0 && (
            <details className="group mt-7 rounded-xl border border-[#DDE2EA] bg-white/70 px-5 py-4 dark:border-white/10 dark:bg-white/[.02]">
              <summary className="flex cursor-pointer list-none items-center justify-between text-sm font-semibold text-[#0A1A3F] dark:text-white">{p.modules.length} modules {p.modulesPlanned ? 'planned' : 'included'}<MkIcon name="arrow" className="h-4 w-4 rotate-90 transition group-open:-rotate-90" /></summary>
              <div className="mt-4 flex flex-wrap gap-1.5">{p.modules.map((m) => <span key={m} className={mk.chip}>{m}</span>)}</div>
            </details>
          )}
          <div className="mt-8 flex flex-wrap items-center gap-3">
            {p.status === STATUS.LIVE ? <><Link to="/register" className={mk.btnPrimary}>Start free trial <MkIcon name="arrow" className="h-4 w-4" /></Link><Link to="/pricing" className={mk.btnGhost}>See pricing</Link></>
              : p.status === STATUS.DEV ? <Link to="/help#contact" className={mk.btnGhost}>Ask about early access <MkIcon name="arrow" className="h-4 w-4" /></Link>
                : <><Link to="/help#contact" className={mk.btnGhost}>Get notified at launch</Link><span className="text-sm text-slate-400">Not available to buy yet</span></>}
          </div>
        </Reveal>
        <Reveal variant="scale" className={`py-4 ${flip ? 'lg:order-1' : ''}`}>
          <PlatformVisual platform={p} tint={ind.tint} fallback={MOCKUP[p.id]} />
        </Reveal>
      </div>
    </section>
  );
}

/** Industry divider: a clear band that starts each industry's group of platforms. */
function IndustryHeader({ ind, n }) {
  const count = (s) => ind.items.filter((p) => p.status === s).length;
  return (
    <header id={`industry-${ind.key}`} className="relative scroll-mt-[150px] overflow-hidden border-y border-[#DDE2EA] py-12 dark:border-white/[.08]" style={{ background: `linear-gradient(120deg, ${ind.tint.from}1F, transparent 60%)` }}>
      <div className={`${mk.container} flex flex-wrap items-center gap-6`}>
        <IndustryImage src={ind.image} alt={`${ind.title} illustration`} icon={ind.icon} tint={ind.tint} size="thumb" />
        <div className="min-w-0 flex-1">
          <p className={mk.eyebrow}><span className="h-px w-5 bg-current opacity-60" />Industry {String(n + 1).padStart(2, '0')} · {ind.items.length} platforms</p>
          <h2 className="mt-2 text-3xl font-semibold tracking-[-0.035em] text-[#0A1A3F] sm:text-4xl dark:text-white">{ind.title}</h2>
          <p className={`${mk.body} mt-2 max-w-2xl`}>{ind.text}</p>
        </div>
        <div className="flex flex-wrap gap-3">
          {[STATUS.LIVE, STATUS.DEV, STATUS.SOON].filter(count).map((s) => <span key={s} className="inline-flex items-center gap-2 text-sm text-slate-600 dark:text-slate-300"><StatusBadge status={s} />{count(s)}</span>)}
        </div>
      </div>
    </header>
  );
}

export function ServicesPage() {
  usePageMeta('Platforms', `All ${ALL.length} Abacco billing platforms across ${INDUSTRIES.length} industries, from restaurants and supermarkets to clinics, schools and garages, with live availability for each.`);
  return (
    <>
      <PageHero eyebrow="Services & platforms" title={`${ALL.length} business platforms.`} accent="One Abacco."
        subtitle={`Every platform runs on the same secure Abacco core, configured with the screens, modules and roles for your type of business. ${INDUSTRIES.length} industries, each platform tagged Live, Developing or Coming soon.`}>
        {[STATUS.LIVE, STATUS.DEV, STATUS.SOON].map((s) => <span key={s} className="inline-flex items-center gap-2 text-sm text-slate-600 dark:text-slate-300"><StatusBadge status={s} /> {ALL.filter((p) => p.status === s).length}</span>)}
      </PageHero>
      <PlatformNav industries={INDUSTRIES} />
      {INDUSTRIES.map((ind, n) => (
        <div key={ind.key}>
          <IndustryHeader ind={ind} n={n} />
          {ind.items.map((p, i) => <PlatformRow key={p.id} p={p} ind={ind} flip={i % 2 === 1} />)}
        </div>
      ))}
      <CtaBanner />
    </>
  );
}
