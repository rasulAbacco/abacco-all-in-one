import { Fragment } from 'react';
import { Link } from 'react-router-dom';
import { BillingDashboard } from '../components/mockups/BillingDashboard.jsx';
import { Carousel } from '../components/home/Carousel.jsx';
import { HeroHub } from '../components/home/HeroHub.jsx';
import { BrandPedestal, HomeArt, Icon3D } from '../components/home/HomeArt.jsx';
import { IndustryImage } from '../components/IndustryImage.jsx';
import { MkIcon } from '../components/MkIcon.jsx';
import { ProductTour } from '../components/ProductTour.jsx';
import { Reveal } from '../components/Reveal.jsx';
import { SectionHeading } from '../components/SectionHeading.jsx';
import { Stage3D } from '../components/Stage3D.jsx';
import { StatusBadge } from '../components/StatusBadge.jsx';
import { mk } from '../components/ui.js';
import { COMMITMENTS, CONNECTED_POINTS, HOME_MODULES, HOME_STEPS, TESTIMONIALS } from '../data/home.js';
import { industryList } from '../data/industries.js';
import { platformImage, platformEmoji } from '../data/platformMedia.js';
import { ENGINE_ORDER, PLATFORMS, STATUS, platformsByStatus } from '../data/platforms.js';
import { PILLARS } from '../data/features.js';
import { usePageMeta } from '../hooks/usePageMeta.js';

/** "A", "A & B", "A, B & C" */
const listNames = (names) => (names.length < 2 ? names.join('') : `${names.slice(0, -1).join(', ')} & ${names[names.length - 1]}`);

const INDUSTRIES = industryList();
const PLATFORM_COUNT = INDUSTRIES.reduce((s, i) => s + i.items.length, 0);
/** Platforms open for sign-up first, then the ones being tested, each with its 3D image. */
const READY = [...platformsByStatus(STATUS.LIVE), ...platformsByStatus(STATUS.DEV)].map((p) => ({ ...p, image: platformImage(p.slug) }));

/** Small eyebrow + heading used by the left-aligned sections. */
function Heading({ eyebrow, title, accent, id, className = '' }) {
  return (
    <div className={className}>
      <p className={mk.eyebrow}><span className="h-px w-5 bg-current opacity-60" />{eyebrow}</p>
      <h2 id={id} className={`${mk.h2} mt-3`}>{title}{accent && <> <span className={mk.accent}>{accent}</span></>}</h2>
    </div>
  );
}

function IndustrySlide({ ind }) {
  return (
    <Link to={`/industries#${ind.key}`} className="group flex h-full flex-col rounded-2xl border border-[#DDE2EA] bg-white/90 p-4 shadow-[0_1px_0_#fff_inset] backdrop-blur transition hover:-translate-y-1 hover:border-[#C5CCD8] hover:shadow-[0_30px_60px_-30px_rgba(10,26,63,.4)] dark:border-white/10 dark:bg-[#0E1628]/90 dark:hover:border-white/20">
      <div className="transition-transform duration-500 group-hover:scale-[1.05]"><IndustryImage src={ind.image} alt="" icon={ind.icon} tint={ind.tint} size="sm" /></div>
      <div className="mt-3 flex items-start justify-between gap-2">
        <h3 className="text-base font-semibold text-[#0A1A3F] dark:text-white">{ind.title}</h3>
        <MkIcon name="arrow" className="mt-1 h-4 w-4 shrink-0 text-slate-400 transition group-hover:translate-x-0.5 group-hover:text-[#2F5BEA]" />
      </div>
      <p className="mt-1.5 line-clamp-2 text-sm leading-relaxed text-slate-500 dark:text-[#98A2B6]">{ind.text}</p>
      <div className="mt-auto flex items-center justify-between gap-2 pt-4">
        <span className="text-xs font-medium text-slate-400">{ind.items.length} platform{ind.items.length === 1 ? '' : 's'}</span>
        <StatusBadge status={ind.status} />
      </div>
    </Link>
  );
}

function PlatformSlide({ p }) {
  return (
    <Link to={`/services#${p.slug}`} className="group flex h-full flex-col overflow-hidden rounded-2xl border border-[#DDE2EA] bg-white transition hover:-translate-y-1 hover:shadow-[0_30px_60px_-30px_rgba(10,26,63,.4)] dark:border-white/10 dark:bg-[#0E1628]">
      <div className="relative grid aspect-[4/3] place-items-center bg-[radial-gradient(70%_60%_at_50%_60%,#E8EEFC,transparent)] p-3 dark:bg-[radial-gradient(70%_60%_at_50%_60%,rgba(47,91,234,.18),transparent)]">
        {p.image
          ? <img src={p.image} alt="" loading="lazy" decoding="async" className="h-full w-full object-contain drop-shadow-[0_18px_22px_rgba(10,26,63,.25)] transition-transform duration-500 group-hover:scale-[1.06]" />
          : <span className="text-6xl" aria-hidden>{platformEmoji(p.slug)}</span>}
        <StatusBadge status={p.status} className="absolute top-3 left-3" />
      </div>
      <div className="flex flex-1 flex-col p-5 pt-3">
        <p className="text-[11px] font-semibold tracking-[0.14em] text-slate-400 uppercase">{p.engineName}</p>
        <h3 className="mt-1 text-base font-semibold text-[#0A1A3F] dark:text-white">{p.name}</h3>
        <p className="mt-1.5 line-clamp-2 text-sm leading-relaxed text-slate-500 dark:text-[#98A2B6]">{p.tagline}</p>
      </div>
    </Link>
  );
}

function QuoteCard({ t }) {
  return (
    <figure className="flex h-full flex-col rounded-2xl border border-[#DDE2EA] bg-white p-7 dark:border-white/10 dark:bg-[#0E1628]">
      <span className="font-serif text-5xl leading-none text-[#2F5BEA]/30" aria-hidden>&ldquo;</span>
      <blockquote className="mt-1 flex-1 text-[15px] leading-relaxed text-slate-700 dark:text-[#C9D3E6]">{t.quote}</blockquote>
      <figcaption className="mt-6 flex items-center gap-3">
        {t.photo ? <img src={t.photo} alt="" loading="lazy" className="h-10 w-10 rounded-full object-cover" /> : <span className="grid h-10 w-10 place-items-center rounded-full bg-[#13307A] text-sm font-semibold text-white">{t.name[0]}</span>}
        <span><span className="block text-sm font-semibold text-[#0A1A3F] dark:text-white">{t.name}</span><span className="block text-xs text-slate-500">{t.role}</span></span>
      </figcaption>
    </figure>
  );
}

export function HomePage() {
  usePageMeta(null, 'Abacco All-in-One Billing: POS, billing, inventory and business management for restaurants, supermarkets, clinics, hotels and more. One platform, built to work offline.');
  const live = platformsByStatus(STATUS.LIVE);
  const stats = [
    { icon: 'building', value: String(INDUSTRIES.length), label: 'Industries' },
    { icon: 'store', value: `${PLATFORM_COUNT}`, label: 'Business platforms' },
    { icon: 'layers', value: String(ENGINE_ORDER.length), label: 'Industry engines' },
    { icon: 'offline', value: 'Offline', label: 'ready tills' },
  ];

  return (
    <>
      {/* Hero */}
      <section className="mk-home-hero relative overflow-hidden pt-24 pb-16 sm:pt-32 lg:pt-28 lg:pb-20">
        <div className="mk-aurora" /><div className="mk-gridbg" />
        <div className={`${mk.container} relative grid grid-cols-1 items-center gap-10 lg:max-w-[1320px] lg:grid-cols-[minmax(0,.85fr)_minmax(0,1.15fr)] lg:gap-6`}>
          <Reveal className="relative z-10">
            <Link to="/services" className="inline-flex max-w-full items-center gap-2 rounded-full border border-[#DDE2EA] bg-white/80 py-1 pr-3 pl-1 text-xs font-medium text-slate-600 backdrop-blur transition hover:border-[#A9B4C6] dark:border-white/10 dark:bg-white/[.04] dark:text-slate-300">
              <span className="rounded-full bg-emerald-50 px-2 py-0.5 font-semibold text-emerald-700 dark:bg-emerald-400/10 dark:text-emerald-300">Live</span><span className="truncate">{listNames(live.map((p) => p.name))} are ready today</span><MkIcon name="arrow" className="h-3.5 w-3.5 shrink-0" />
            </Link>
            <h1 className="mt-6 text-[2.5rem] leading-[1.05] font-semibold tracking-[-0.04em] text-[#0A1A3F] sm:text-[3.4rem] lg:text-[3.25rem] xl:text-[4rem] dark:text-white">One platform to run, bill and <span className={mk.accent}>grow your business</span></h1>
            <p className={`${mk.lead} mt-6 max-w-xl`}>Point of sale, invoices, payments, stock, customers, staff and reports in one secure platform, configured for {INDUSTRIES.length} industries and built to keep selling when the internet doesn&apos;t.</p>
            <div className="mt-8 flex flex-wrap gap-3">
              <Link to="/register" className={mk.btnPrimary}>Start 14-day free trial <MkIcon name="arrow" className="h-4 w-4" /></Link>
              <a href="#industries" className={mk.btnGhost}><MkIcon name="globe" className="h-4 w-4" />Explore industries</a>
            </div>
            <dl className="mt-10 grid max-w-xl grid-cols-2 gap-x-6 gap-y-5 sm:grid-cols-4">
              {stats.map((s) => (
                <div key={s.label} className="flex items-center gap-3 sm:block">
                  <span className={`${mk.iconTile} sm:mb-2 !h-9 !w-9`}><MkIcon name={s.icon} className="h-4 w-4" /></span>
                  <div><dt className="sr-only">{s.label}</dt><dd className="text-2xl font-semibold tracking-tight text-[#0A1A3F] dark:text-white">{s.value}</dd><p className="text-xs text-slate-500 dark:text-[#8B95A9]">{s.label}</p></div>
                </div>
              ))}
            </dl>
          </Reveal>
          <Reveal delay={150} variant="scale"><HeroHub /></Reveal>
        </div>
      </section>

      {/* Industry carousel */}
      <section id="industries" className="relative scroll-mt-20 border-y border-[#E6EAF0] bg-[#F6F7FA] py-16 sm:py-20 dark:border-white/[.06] dark:bg-[#0A101E]" aria-labelledby="home-industries">
        <div className={`${mk.container} lg:max-w-[1320px]`}>
          <Reveal className="flex flex-wrap items-end justify-between gap-4">
            <div>
              <Heading id="home-industries" eyebrow="Our industries" title="Industry-specific" accent="billing platforms" />
              <p className={`${mk.body} mt-3 max-w-2xl`}>Purpose-built screens and workflows for {INDUSTRIES.length} industries, all running on one shared, secure core.</p>
            </div>
            <Link to="/industries" className={mk.link}>Explore all industries <MkIcon name="arrow" className="h-4 w-4" /></Link>
          </Reveal>
          <Reveal className="mt-10"><Carousel label="Industries" items={INDUSTRIES} renderItem={(ind) => <IndustrySlide ind={ind} />} /></Reveal>
        </div>
      </section>

      {/* One connected platform */}
      <section className={`${mk.section} overflow-hidden`} aria-labelledby="home-connected">
        <div className={`${mk.container} grid grid-cols-1 items-center gap-14 lg:max-w-[1320px] lg:grid-cols-[minmax(0,1.1fr)_minmax(0,.9fr)]`}>
          <Reveal variant="scale" className="px-2 py-6">
            <HomeArt slot="connected-platform" alt="Abacco on a laptop, tablet and phone" className="mk-home-art mx-auto"
              fallback={<Stage3D label="Abacco billing dashboard with invoice, payment and analytics cards (illustration with sample data)" parallax={0.015} max={7}><BillingDashboard /></Stage3D>} />
          </Reveal>
          <Reveal className="relative z-10">
            <Heading id="home-connected" eyebrow="One connected platform" title="Complete business management from" accent="counter to growth" />
            <p className={`${mk.lead} mt-5`}>Unify your people, sales, stock and money in one platform designed for real businesses, from a single counter to many branches.</p>
            <ul className="mt-7 space-y-3.5">
              {CONNECTED_POINTS.map((x) => <li key={x} className="flex gap-3 text-[15px] text-slate-600 dark:text-[#A3ADC2]"><span className="mt-0.5 grid h-5 w-5 shrink-0 place-items-center rounded-full bg-[#2F5BEA] text-white dark:bg-[#8EA8FF] dark:text-[#0A1A3F]"><MkIcon name="check" className="h-3 w-3" /></span>{x}</li>)}
            </ul>
            <div className="mt-8 flex flex-wrap gap-2">{['Web', 'Tablet', 'Desktop bridge', 'Multi-branch'].map((c) => <span key={c} className={mk.chip}>{c}</span>)}</div>
          </Reveal>
        </div>
      </section>

      {/* Key modules */}
      <section className={mk.sectionAlt} aria-labelledby="home-modules">
        <div className={`${mk.container} lg:max-w-[1320px]`}>
          <Reveal className="flex flex-wrap items-end justify-between gap-4">
            <Heading id="home-modules" eyebrow="Key business modules" title="Everything your business" accent="needs" />
            <Link to="/features" className={mk.link}>View all features <MkIcon name="arrow" className="h-4 w-4" /></Link>
          </Reveal>
          <ul className="mt-12 grid grid-cols-2 gap-4 sm:gap-5 lg:grid-cols-4">
            {HOME_MODULES.map((m, i) => (
              <Reveal as="li" key={m.slot} delay={(i % 4) * 70} className={`${mk.card} mk-lift flex flex-col items-center !p-5 text-center sm:!p-6`}>
                <HomeArt slot={m.slot} className="aspect-[4/3] w-full max-w-[220px]" glow={m.tint[0]}
                  fallback={<Icon3D icon={m.icon} tint={m.tint} className="aspect-[4/3] w-full max-w-[220px]" />} />
                <h3 className={`${mk.h3} mt-4 !text-base sm:!text-lg`}>{m.title}</h3>
                <p className={`${mk.muted} mt-1.5`}>{m.text}</p>
              </Reveal>
            ))}
          </ul>
        </div>
      </section>

      {/* Ready-today platforms */}
      <section className={mk.section} aria-labelledby="home-ready">
        <div className={`${mk.container} lg:max-w-[1320px]`}>
          <Reveal className="flex flex-wrap items-end justify-between gap-4">
            <div>
              <Heading id="home-ready" eyebrow="Ready today" title="Platforms you can" accent="start on now" />
              <p className={`${mk.body} mt-3 max-w-2xl`}>Live platforms are open for sign-up. Developing platforms are built and in final testing.</p>
            </div>
            <Link to="/services" className={mk.link}>See all {PLATFORMS.length} configured platforms <MkIcon name="arrow" className="h-4 w-4" /></Link>
          </Reveal>
          <Reveal className="mt-10"><Carousel label="Ready-today platforms" items={READY} getKey={(p) => p.slug} interval={5200} renderItem={(p) => <PlatformSlide p={p} />} /></Reveal>
        </div>
      </section>

      {/* Product tour */}
      <section className={mk.sectionAlt}>
        <div className={mk.container}>
          <SectionHeading eyebrow="Product tour" title="One system from the counter" accent="to the back office" subtitle="Click through the screens your team uses every day." />
          <div className="mt-16"><ProductTour /></div>
        </div>
      </section>

      {/* How it works */}
      <section id="how-it-works" className={`${mk.section} scroll-mt-20 overflow-hidden`} aria-labelledby="home-how">
        <div className={`${mk.container} grid grid-cols-1 items-center gap-12 lg:max-w-[1320px] lg:grid-cols-[minmax(0,1.5fr)_minmax(0,1fr)]`}>
          <div>
            <Reveal><Heading id="home-how" eyebrow="How it works" title="Get started in" accent="three simple steps" /></Reveal>
            <ol className="mt-10 grid gap-4 md:grid-cols-3 md:gap-3">
              {HOME_STEPS.map((s, i) => (
                <Fragment key={s.n}>
                  <Reveal as="li" delay={i * 110} className={`${mk.card} mk-lift relative !p-6`}>
                    <div className="flex items-center gap-3">
                      <span className={mk.iconTile}><MkIcon name={s.icon} className="h-[18px] w-[18px]" /></span>
                      <span className="rounded-full bg-[#13307A] px-2 py-0.5 text-[11px] font-bold text-white dark:bg-white dark:text-[#13307A]">{s.n}</span>
                    </div>
                    <h3 className={`${mk.h3} mt-4`}>{s.title}</h3>
                    <p className={`${mk.muted} mt-2 leading-relaxed`}>{s.text}</p>
                    {i < HOME_STEPS.length - 1 && <MkIcon name="arrow" className="absolute top-1/2 -right-[13px] z-10 hidden h-5 w-5 -translate-y-1/2 rounded-full bg-white p-0.5 text-[#2F5BEA] shadow md:block dark:bg-[#0E1628]" />}
                  </Reveal>
                </Fragment>
              ))}
            </ol>
          </div>
          <Reveal variant="scale">
            <HomeArt slot="how-it-works" alt="An Abacco-powered store opening for business" className="mk-home-art mx-auto"
              fallback={<IndustryImage src="/images/Retail.webp" alt="A retail store running on Abacco" icon="bag" tint={{ from: '#6BCB1F', to: '#3E9B0E' }} />} />
          </Reveal>
        </div>
      </section>

      {/* Why Abacco */}
      <section className={`${mk.sectionAlt} overflow-hidden`} aria-labelledby="home-why">
        <div className={`${mk.container} grid grid-cols-1 items-center gap-12 lg:max-w-[1320px] lg:grid-cols-[minmax(0,.8fr)_minmax(0,1.4fr)]`}>
          <Reveal>
            <Heading id="home-why" eyebrow="Why Abacco" title="More than software," accent="a growth partner" />
            <p className={`${mk.lead} mt-5`}>Industry know-how, reliable technology and support that keeps your business ahead.</p>
            <Link to="/why-choose-us" className={`${mk.btnPrimary} mt-8`}>Why businesses choose us <MkIcon name="arrow" className="h-4 w-4" /></Link>
            <HomeArt slot="why-abacco" alt="Abacco cloud platform" className="mt-10 aspect-[4/3] w-full max-w-sm max-lg:hidden" float
              fallback={<BrandPedestal className="mx-auto mt-10 aspect-square w-full max-w-[260px] max-lg:hidden" label="Secure cloud" />} />
          </Reveal>
          <ul className="grid gap-4 sm:grid-cols-2">
            {PILLARS.map((p, i) => (
              <Reveal as="li" key={p.title} delay={(i % 2) * 80} className={`${mk.card} mk-lift flex gap-4 !p-6`}>
                <span className={mk.iconTile}><MkIcon name={p.icon} className="h-[18px] w-[18px]" /></span>
                <div><h3 className={mk.h3}>{p.title}</h3><p className={`${mk.muted} mt-1.5 leading-relaxed`}>{p.text}</p></div>
              </Reveal>
            ))}
          </ul>
        </div>
      </section>

      {/* Customer success: real quotes when there are any, otherwise the commitments every customer gets */}
      <section className={`${mk.section} overflow-hidden`} aria-labelledby="home-trust">
        <div className={`${mk.container} grid grid-cols-1 items-center gap-12 lg:max-w-[1320px] lg:grid-cols-[minmax(0,.75fr)_minmax(0,1.5fr)]`}>
          <Reveal>
            <Heading id="home-trust" eyebrow={TESTIMONIALS.length ? 'Customer success' : 'Our promise'} title={TESTIMONIALS.length ? 'Trusted by' : 'Built to earn'} accent={TESTIMONIALS.length ? 'growing businesses' : 'your trust'} />
            <p className={`${mk.lead} mt-5`}>{TESTIMONIALS.length ? 'How businesses across industries run smarter with Abacco.' : 'What every business on Abacco gets from day one.'}</p>
            <HomeArt slot="customer-success" alt="Businesses running on Abacco" className="mt-8 aspect-[16/10] w-full max-w-md max-lg:hidden"
              fallback={<div className="mt-8 max-w-md max-lg:hidden"><IndustryImage src="/images/Hotels-resorts.webp" alt="" icon="hotel" tint={{ from: '#1EA0F0', to: '#1572D6' }} size="sm" /></div>} />
          </Reveal>
          <Reveal>
            {TESTIMONIALS.length
              ? <Carousel label="Customer stories" items={TESTIMONIALS} perView={2} interval={6000} getKey={(t) => t.name} renderItem={(t) => <QuoteCard t={t} />} />
              : (
                <ul className="grid gap-4 sm:grid-cols-2">
                  {COMMITMENTS.map((c) => (
                    <li key={c.title} className={`${mk.card} mk-lift !p-6`}>
                      <Icon3D icon={c.icon} className="h-16 w-20" />
                      <h3 className={`${mk.h3} mt-3`}>{c.title}</h3>
                      <p className={`${mk.muted} mt-1.5 leading-relaxed`}>{c.text}</p>
                    </li>
                  ))}
                </ul>
              )}
          </Reveal>
        </div>
      </section>

      {/* CTA with 3D city */}
      <section className="pb-16 sm:pb-24">
        <div className={`${mk.container} lg:max-w-[1320px]`}>
          <Reveal variant="scale" className="relative overflow-hidden rounded-3xl bg-gradient-to-r from-[#0A1A3F] via-[#13307A] to-[#2F5BEA] dark:ring-1 dark:ring-white/10">
            <div className="mk-gridbg-light" />
            <div className="relative grid items-center gap-6 px-6 py-10 sm:px-10 md:grid-cols-[minmax(0,.8fr)_minmax(0,1.2fr)] lg:py-6">
              <HomeArt slot="cta-city" alt="" className="aspect-[16/9] w-full max-w-md max-md:hidden" glow="#FFFFFF"
                fallback={(
                  <div className="relative aspect-[16/9] w-full max-w-md max-md:hidden" aria-hidden>
                    {[['/images/Food-drink.webp', 'left-0 top-[18%] w-[52%]'], ['/images/Healthcare.webp', 'right-0 top-[18%] w-[52%]'], ['/images/Retail.webp', 'left-1/2 bottom-0 w-[56%] -translate-x-1/2']].map(([src, pos], i) => (
                      <img key={src} src={src} alt="" loading="lazy" className={`mk-float ${i === 1 ? 'mk-float-b' : i === 2 ? 'mk-float-c' : ''} absolute aspect-[16/9] object-contain drop-shadow-[0_18px_20px_rgba(0,0,0,.35)] ${pos}`} />
                    ))}
                  </div>
                )} />
              <div className="flex flex-col items-start gap-6 lg:flex-row lg:items-center lg:justify-between">
                <div>
                  <h2 className="text-2xl font-semibold tracking-[-0.03em] text-white sm:text-[2rem]">Ready to transform your business?</h2>
                  <p className="mt-2 max-w-md text-[15px] text-[#C9D3E6]">Start a 14-day free trial on a live platform, or talk to our team about your industry.</p>
                </div>
                <div className="flex shrink-0 flex-wrap gap-3">
                  <Link to="/register" className="mk-btn inline-flex items-center gap-2 rounded-lg bg-white px-5 py-3 text-sm font-semibold text-[#0A1A3F] shadow-lg transition hover:bg-[#E9EDF5]">Start free trial <MkIcon name="arrow" className="h-4 w-4" /></Link>
                  <Link to="/help#contact" className="mk-btn inline-flex items-center gap-2 rounded-lg border border-white/30 px-5 py-3 text-sm font-semibold text-white transition hover:bg-white/10"><MkIcon name="phone" className="h-4 w-4" />Contact us</Link>
                </div>
              </div>
            </div>
          </Reveal>
        </div>
      </section>
    </>
  );
}
