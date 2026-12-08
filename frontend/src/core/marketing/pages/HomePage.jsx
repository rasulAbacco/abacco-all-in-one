import { Link } from 'react-router-dom';
import { BillingDashboard } from '../components/mockups/BillingDashboard.jsx';
import { SupermarketMockup } from '../components/mockups/ProductMockups.jsx';
import { MkIcon } from '../components/MkIcon.jsx';
import { Reveal } from '../components/Reveal.jsx';
import { SectionHeading } from '../components/SectionHeading.jsx';
import { CtaBanner } from '../components/CtaBanner.jsx';
import { Stage3D } from '../components/Stage3D.jsx';
import { ProductTour } from '../components/ProductTour.jsx';
import { IndustryTile } from '../components/IndustryTiles.jsx';
import { StatusBadge } from '../components/StatusBadge.jsx';
import { mk } from '../components/ui.js';
import { ENGINE_ORDER, PLATFORMS, STATUS, platformsByStatus } from '../data/platforms.js';
import { PILLARS } from '../data/features.js';
import { usePageMeta } from '../hooks/usePageMeta.js';

/** "A", "A & B", "A, B & C" */
const listNames = (names) => (names.length < 2 ? names.join('') : `${names.slice(0, -1).join(', ')} & ${names[names.length - 1]}`);

const STEPS = [
  { n: '01', title: 'Pick your business type', text: 'Abacco switches on the screens, modules and roles made for it.' },
  { n: '02', title: 'Add products and team', text: 'Import your catalogue, set taxes and invite staff with the right permissions.' },
  { n: '03', title: 'Start selling', text: 'Open the till on any device. Sales, stock and reports update live, even offline.' },
];

export function HomePage() {
  usePageMeta(null, 'Abacco All-in-One Billing: POS, billing, inventory and business management for restaurants, supermarkets and more. One platform, built to work offline.');
  const live = platformsByStatus(STATUS.LIVE);
  return (
    <>
      {/* Hero */}
      <section className="relative overflow-hidden pt-28 pb-24 sm:pt-36 lg:pb-32">
        <div className="mk-aurora" /><div className="mk-gridbg" />
        <div className={`${mk.container} relative grid items-center gap-16 lg:grid-cols-[minmax(0,.92fr)_minmax(0,1.08fr)]`}>
          <Reveal>
            <Link to="/services" className="inline-flex items-center gap-2 rounded-full border border-[#DDE2EA] bg-white/80 py-1 pr-3 pl-1 text-xs font-medium text-slate-600 backdrop-blur transition hover:border-[#A9B4C6] dark:border-white/10 dark:bg-white/[.04] dark:text-slate-300">
              <span className="rounded-full bg-emerald-50 px-2 py-0.5 font-semibold text-emerald-700 dark:bg-emerald-400/10 dark:text-emerald-300">Live</span>{listNames(live.map((p) => p.name))} are ready today<MkIcon name="arrow" className="h-3.5 w-3.5" />
            </Link>
            <h1 className={`${mk.h1} mt-7`}>Billing and operations for <span className={mk.accent}>every industry</span></h1>
            <p className={`${mk.lead} mt-6 max-w-xl`}>Point of sale, invoices, payments, stock, customers, staff and reports in one secure platform. Built for {PLATFORMS.length} types of business, and designed to keep selling when the internet doesn't.</p>
            <div className="mt-9 flex flex-wrap gap-3">
              <Link to="/register" className={mk.btnPrimary}>Start 14-day free trial <MkIcon name="arrow" className="h-4 w-4" /></Link>
              <Link to="/services" className={mk.btnGhost}>Explore platforms</Link>
            </div>
            <div className="mk-silver-line mt-12 max-w-lg" />
            <dl className="mt-6 grid max-w-lg grid-cols-3 gap-6">
              {[[String(PLATFORMS.length), 'Business platforms'], [String(ENGINE_ORDER.length), 'Industry engines'], ['24/7', 'Expert support']].map(([v, l]) => (
                <div key={l}><dt className="sr-only">{l}</dt><dd className="text-3xl font-semibold tracking-tight text-[#0A1A3F] dark:text-white">{v}</dd><p className="mt-1 text-xs text-slate-500 dark:text-[#8B95A9]">{l}</p></div>
              ))}
            </dl>
          </Reveal>
          <Reveal delay={150} variant="scale" className="py-10 lg:py-0">
            <Stage3D label="Abacco billing dashboard with invoice, payment and analytics cards (illustration with sample data)" parallax={0.04} max={7}>
              <BillingDashboard />
            </Stage3D>
          </Reveal>
        </div>
      </section>

      {/* Industries (logo colours) */}
      <section className="relative border-y border-[#E6EAF0] bg-[#F6F7FA] py-16 dark:border-white/[.06] dark:bg-[#0A101E]">
        <div className={mk.container}>
          <Reveal className="flex flex-wrap items-end justify-between gap-4">
            <div><p className={mk.eyebrow}><span className="h-px w-5 bg-current opacity-60" />All industries. One platform.</p><h2 className="mt-3 text-2xl font-semibold tracking-tight text-[#0A1A3F] sm:text-3xl dark:text-white">Four industry engines on one shared core</h2></div>
            <Link to="/industries" className={mk.link}>Explore industries <MkIcon name="arrow" className="h-4 w-4" /></Link>
          </Reveal>
          <div className="mt-10 grid gap-5 sm:grid-cols-2 lg:grid-cols-4">
            {ENGINE_ORDER.map((e, i) => <Reveal key={e} delay={i * 80}><IndustryTile engine={e} /></Reveal>)}
          </div>
        </div>
      </section>

      {/* Product tour */}
      <section className={mk.section}>
        <div className={mk.container}>
          <SectionHeading eyebrow="Product tour" title="One system from the counter" accent="to the back office" subtitle="Click through the screens your team uses every day." />
          <div className="mt-16"><ProductTour /></div>
        </div>
      </section>

      {/* Supermarket spotlight */}
      <section className={`${mk.sectionAlt} overflow-hidden`}>
        <div className={`${mk.container} grid items-center gap-14 lg:grid-cols-2`}>
          <Reveal variant="scale" className="order-2 px-4 py-6 lg:order-1">
            <Stage3D variant="mk-tilt-soft" label="Supermarket lane with scanned items, scale and promotion (illustration with sample data)"><SupermarketMockup /></Stage3D>
          </Reveal>
          <Reveal className="order-1 lg:order-2">
            <StatusBadge status="live" />
            <h2 className={`${mk.h2} mt-5`}>Fast lanes for <span className={mk.accent}>busy stores</span></h2>
            <p className={`${mk.lead} mt-5`}>Scan, weigh and pay in seconds. Promotions apply themselves, held bills wait safely, and stock updates as you sell.</p>
            <ul className="mt-7 grid gap-3 sm:grid-cols-2">
              {['Barcode and price-embedded scale labels', 'Hold, resume, returns and exchanges', 'Promotions, coupons and member prices', 'Multi-branch stock and prices'].map((x) => <li key={x} className="flex gap-2.5 text-[15px] text-slate-600 dark:text-[#A3ADC2]"><MkIcon name="check" className={mk.check} />{x}</li>)}
            </ul>
            <Link to="/services#supermarket" className={`${mk.btnGhost} mt-9`}>See the Supermarket platform <MkIcon name="arrow" className="h-4 w-4" /></Link>
          </Reveal>
        </div>
      </section>

      {/* Pillars: one bento-style grid instead of repeated equal cards */}
      <section className={mk.section}>
        <div className={mk.container}>
          <SectionHeading eyebrow="Why Abacco" title="Engineered for the way" accent="real businesses run" />
          <div className="mt-14 grid gap-5 md:grid-cols-2 lg:grid-cols-3">
            {PILLARS.map((p, i) => (
              <Reveal key={p.title} delay={(i % 3) * 70} className={`${mk.card} mk-lift ${[0, 3, 4].includes(i) ? 'lg:col-span-2' : ''}`}>
                <span className={mk.iconTile}><MkIcon name={p.icon} className="h-[18px] w-[18px]" /></span>
                <h3 className={`${mk.h3} mt-5`}>{p.title}</h3>
                <p className={`${mk.body} mt-2`}>{p.text}</p>
              </Reveal>
            ))}
          </div>
        </div>
      </section>

      {/* Steps */}
      <section className={mk.sectionAlt}>
        <div className={mk.container}>
          <SectionHeading eyebrow="Get started" title="Up and running" accent="in three steps" />
          <ol className="relative mt-14 grid gap-8 md:grid-cols-3">
            <div className="mk-silver-line absolute top-5 right-[16%] left-[16%] hidden md:block" />
            {STEPS.map((s, i) => (
              <Reveal as="li" key={s.n} delay={i * 110} className="relative text-center">
                <span className="relative mx-auto grid h-10 w-10 place-items-center rounded-full border border-[#C5CCD8] bg-white text-sm font-semibold text-[#13307A] shadow-sm dark:border-white/15 dark:bg-[#0E1628] dark:text-white">{s.n}</span>
                <h3 className={`${mk.h3} mt-5`}>{s.title}</h3>
                <p className={`${mk.body} mx-auto mt-2 max-w-xs`}>{s.text}</p>
              </Reveal>
            ))}
          </ol>
        </div>
      </section>

      <CtaBanner />
    </>
  );
}
