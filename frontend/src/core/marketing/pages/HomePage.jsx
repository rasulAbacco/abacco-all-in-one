import { Link } from 'react-router-dom';
import { DashboardMockup } from '../components/DashboardMockup.jsx';
import { MkIcon } from '../components/MkIcon.jsx';
import { PlatformCard } from '../components/PlatformCard.jsx';
import { Reveal } from '../components/Reveal.jsx';
import { SectionHeading } from '../components/SectionHeading.jsx';
import { CtaBanner } from '../components/CtaBanner.jsx';
import { mk } from '../components/ui.js';
import { ENGINE_COPY, ENGINE_ORDER, PLATFORMS, STATUS, engineStatus, platformsByEngine, platformsByStatus } from '../data/platforms.js';
import { FEATURE_GROUPS, PILLARS } from '../data/features.js';
import { StatusBadge } from '../components/StatusBadge.jsx';
import { usePageMeta } from '../hooks/usePageMeta.js';

const STEPS = [
  { n: '01', title: 'Pick your business type', text: 'Choose your platform and Abacco switches on the screens, modules and roles made for it.' },
  { n: '02', title: 'Add your products and team', text: 'Import your catalogue, set taxes and invite staff with the right permissions.' },
  { n: '03', title: 'Start selling', text: 'Open the till on any device. Sales, stock and reports update live, even offline.' },
];

export function HomePage() {
  usePageMeta(null, 'Abacco All-in-One: POS, billing, inventory and business management for restaurants, supermarkets and more. One platform, built to work offline.');
  const live = platformsByStatus(STATUS.LIVE);
  return (
    <>
      {/* Hero */}
      <section className="mk-hero-bg relative overflow-hidden pt-32 pb-24 sm:pt-40 lg:pb-32">
        <div className={`${mk.container} relative grid items-center gap-16 lg:grid-cols-[1.02fr_1fr]`}>
          <Reveal>
            <span className={mk.eyebrow}><span className="h-1.5 w-1.5 rounded-full bg-emerald-500 mk-pulse" />{live.map((p) => p.name).join(' & ')} now live</span>
            <h1 className={`${mk.h1} mt-7`}>The all-in-one platform to <span className={mk.serif}>run your business</span></h1>
            <p className={`${mk.lead} mt-6 max-w-xl`}>Point of sale, billing, inventory, customers, staff and reports in one secure system, built for {PLATFORMS.length} types of business and designed to keep selling even when the internet doesn't.</p>
            <div className="mt-9 flex flex-wrap gap-3">
              <Link to="/register" className={mk.btnPrimary}>Start 14-day free trial <MkIcon name="arrow" className="h-4 w-4" /></Link>
              <Link to="/services" className={mk.btnGhost}>Explore platforms</Link>
            </div>
            <dl className="mt-12 grid max-w-lg grid-cols-3 gap-6 border-t border-slate-200/80 pt-8 dark:border-white/10">
              {[[String(PLATFORMS.length), 'Business platforms'], [String(ENGINE_ORDER.length), 'Industry engines'], ['24/7', 'Expert support']].map(([v, l]) => (
                <div key={l}><dt className="sr-only">{l}</dt><dd className="text-3xl font-semibold tracking-tight text-[#0B1B3F] dark:text-white">{v}</dd><p className="mt-1 text-xs text-slate-500 dark:text-slate-400">{l}</p></div>
              ))}
            </dl>
          </Reveal>
          <Reveal delay={150} className="relative py-10 lg:py-0"><DashboardMockup /></Reveal>
        </div>
      </section>

      {/* Pillars */}
      <section className={mk.section}>
        <div className={mk.container}>
          <SectionHeading eyebrow="Why Abacco" title="Everything a modern business needs," accent="in one place" subtitle="One shared core, four industry engines and the screens your team needs, from the first sale of the day to closing the till." />
          <div className="mt-16 grid gap-6 sm:grid-cols-2 lg:grid-cols-3">
            {PILLARS.map((p, i) => (
              <Reveal key={p.title} delay={i * 70} className={`${mk.card} mk-lift`}>
                <span className={mk.iconTile}><MkIcon name={p.icon} /></span>
                <h3 className="mt-6 text-lg font-semibold text-[#0B1B3F] dark:text-white">{p.title}</h3>
                <p className={`${mk.body} mt-2`}>{p.text}</p>
              </Reveal>
            ))}
          </div>
        </div>
      </section>

      {/* Live platforms */}
      <section className={mk.sectionAlt}>
        <div className={mk.container}>
          <div className="flex flex-wrap items-end justify-between gap-6">
            <SectionHeading center={false} eyebrow="Platforms" title="Ready today," accent="more on the way" subtitle="Our live platforms are tested end to end. The rest are being built on the same engines and will launch one by one." />
            <Reveal><Link to="/services" className={mk.btnGhost}>See all {PLATFORMS.length} platforms <MkIcon name="arrow" className="h-4 w-4" /></Link></Reveal>
          </div>
          <div className="mt-14 grid gap-6 lg:grid-cols-2">
            {live.map((p, i) => <Reveal key={p.slug} delay={i * 100}><PlatformCard platform={p} /></Reveal>)}
          </div>
          <Reveal className="mt-10 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
            {ENGINE_ORDER.map((e) => (
              <Link key={e} to={`/industries#${e}`} className="mk-lift flex items-center gap-4 rounded-2xl border border-slate-200 bg-white p-4 dark:border-white/10 dark:bg-[#0C1630]">
                <span className="grid h-10 w-10 place-items-center rounded-xl bg-[#13307A]/[.07] text-[#13307A] dark:bg-white/5 dark:text-[#9DB6FF]"><MkIcon name={ENGINE_COPY[e].icon} /></span>
                <span className="min-w-0 flex-1"><span className="block text-sm font-semibold text-[#0B1B3F] dark:text-white">{ENGINE_COPY[e].title}</span><span className="text-xs text-slate-500 dark:text-slate-400">{platformsByEngine(e).length} platforms</span></span>
                <StatusBadge status={engineStatus(e)} />
              </Link>
            ))}
          </Reveal>
        </div>
      </section>

      {/* Features preview */}
      <section className={mk.section}>
        <div className={mk.container}>
          <SectionHeading eyebrow="Features" title="Built for the counter," accent="the kitchen and the back office" />
          <div className="mt-16 grid gap-5 sm:grid-cols-2 lg:grid-cols-4">
            {FEATURE_GROUPS.map((g, i) => (
              <Reveal key={g.title} delay={(i % 4) * 70} className="mk-lift group rounded-3xl border border-slate-200/80 p-6 transition hover:border-[#2F5BEA]/30 hover:bg-[#F5F7FC] dark:border-white/10 dark:hover:bg-white/[.03]">
                <MkIcon name={g.icon} className="h-6 w-6 text-[#2F5BEA] dark:text-[#8FB0FF]" />
                <h3 className="mt-4 font-semibold text-[#0B1B3F] dark:text-white">{g.title}</h3>
                <p className="mt-1.5 text-sm text-slate-500 dark:text-slate-400">{g.text}</p>
              </Reveal>
            ))}
          </div>
          <Reveal className="mt-10 text-center"><Link to="/features" className="inline-flex items-center gap-1.5 text-sm font-semibold text-[#13307A] dark:text-[#9DB6FF]">See every feature <MkIcon name="arrow" className="h-4 w-4" /></Link></Reveal>
        </div>
      </section>

      {/* How it works */}
      <section className={mk.sectionAlt}>
        <div className={mk.container}>
          <SectionHeading eyebrow="Get started" title="Up and running" accent="in an afternoon" />
          <div className="mt-16 grid gap-6 md:grid-cols-3">
            {STEPS.map((s, i) => (
              <Reveal key={s.n} delay={i * 100} className={`${mk.card} relative overflow-hidden`}>
                <span className="absolute -top-4 -right-2 text-8xl font-semibold text-[#13307A]/[.05] dark:text-white/[.04]">{s.n}</span>
                <span className="text-sm font-semibold text-[#2F5BEA] dark:text-[#8FB0FF]">Step {s.n}</span>
                <h3 className="mt-3 text-lg font-semibold text-[#0B1B3F] dark:text-white">{s.title}</h3>
                <p className={`${mk.body} mt-2`}>{s.text}</p>
              </Reveal>
            ))}
          </div>
        </div>
      </section>

      <CtaBanner />
    </>
  );
}
