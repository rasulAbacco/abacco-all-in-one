import { CtaBanner } from '../components/CtaBanner.jsx';
import { MkIcon } from '../components/MkIcon.jsx';
import { NetworkGlobe } from '../components/NetworkGlobe.jsx';
import { PageHero } from '../components/PageHero.jsx';
import { Reveal } from '../components/Reveal.jsx';
import { SectionHeading } from '../components/SectionHeading.jsx';
import { Timeline } from '../components/Timeline.jsx';
import { mk } from '../components/ui.js';
import { COMPANY } from '../data/company.js';
import { usePageMeta } from '../hooks/usePageMeta.js';

const VALUE_ICONS = { Innovation: 'rocket', Quality: 'award', Collaboration: 'handshake', Integrity: 'shield' };
const SERVICE_ICONS = ['globe', 'customers', 'code', 'cloud', 'database', 'layers'];

export function AboutPage() {
  usePageMeta('About us', `${COMPANY.legalName} builds Abacco All-in-One Billing. Who we are, our mission, vision, values and journey.`);
  return (
    <>
      <PageHero eyebrow="About us" title="Building" accent="digital excellence" subtitle="We design, build and scale digital products that accelerate business growth and drive innovation across industries."
        visual={<NetworkGlobe className="mx-auto aspect-square w-full max-w-[460px]" />} />

      <section className={mk.section}>
        <div className={`${mk.container} grid items-start gap-14 lg:grid-cols-[1.1fr_1fr]`}>
          <Reveal>
            <p className={mk.eyebrow}><span className="h-px w-5 bg-current opacity-60" />Who we are</p>
            <h2 className={`${mk.h2} mt-4`}>{COMPANY.legalName}</h2>
            {COMPANY.who.map((p) => <p key={p.slice(0, 20)} className={`${mk.lead} mt-5`}>{p}</p>)}
            <p className={`${mk.lead} mt-5`}><strong className="font-semibold text-[#0A1A3F] dark:text-white">Abacco All-in-One Billing</strong> brings that experience to point of sale, billing and business management: one platform for restaurants, stores and, soon, hotels, wholesalers and clinics.</p>
          </Reveal>
          <Reveal delay={120} className="space-y-5">
            <div className="rounded-2xl border border-[#DDE2EA] bg-white p-6 dark:border-white/10 dark:bg-white">
              <img src="/brand/abacco-logo-full.webp" alt="Abacco All In One Billing, SaaS ERP platform. All industries. One platform." width="1066" height="225" className="h-auto w-full" loading="lazy" />
            </div>
            <div className="relative overflow-hidden rounded-2xl bg-[#0A1A3F] p-7 text-white dark:bg-[#0E1A38] dark:ring-1 dark:ring-white/10">
              <div className="pointer-events-none absolute inset-0 bg-[radial-gradient(60%_80%_at_100%_0%,rgba(47,91,234,.4),transparent)]" />
              <div className="relative grid gap-6 sm:grid-cols-2">
                <div><MkIcon name="target" className="h-5 w-5 text-[#C5CCD8]" /><h3 className="mt-3 font-semibold">Our mission</h3><p className="mt-2 text-sm leading-relaxed text-[#C9D3E6]">{COMPANY.mission}</p></div>
                <div><MkIcon name="globe" className="h-5 w-5 text-[#C5CCD8]" /><h3 className="mt-3 font-semibold">Our vision</h3><p className="mt-2 text-sm leading-relaxed text-[#C9D3E6]">{COMPANY.vision}</p></div>
              </div>
            </div>
            <dl className="grid grid-cols-3 divide-x divide-[#DDE2EA] rounded-2xl border border-[#DDE2EA] bg-white dark:divide-white/10 dark:border-white/10 dark:bg-[#0E1628]">
              {COMPANY.facts.map((f) => <div key={f.label} className="p-5 text-center"><dd className="text-2xl font-semibold text-[#0A1A3F] dark:text-white">{f.value}</dd><dt className="mt-1 text-xs text-slate-500 dark:text-[#8B95A9]">{f.label}</dt></div>)}
            </dl>
          </Reveal>
        </div>
      </section>

      <section className={mk.sectionAlt}>
        <div className={mk.container}>
          <SectionHeading eyebrow="Our journey" title="How Abacco All-in-One" accent="is being built" subtitle="One phase at a time, each tested before the next begins. Select a stage to see what it delivered." />
          <Reveal className="mt-14"><Timeline /></Reveal>
        </div>
      </section>

      <section className={mk.section}>
        <div className={mk.container}>
          <SectionHeading eyebrow="Core values" title="The principles that" accent="guide our work" />
          <div className="mt-14 grid gap-px overflow-hidden rounded-2xl border border-[#DDE2EA] bg-[#DDE2EA] sm:grid-cols-2 lg:grid-cols-4 dark:border-white/10 dark:bg-white/10">
            {COMPANY.values.map((v, i) => (
              <Reveal key={v.title} delay={i * 70} className="bg-white p-7 transition hover:bg-[#F6F7FA] dark:bg-[#0E1628] dark:hover:bg-[#111C34]">
                <span className={mk.iconTile}><MkIcon name={VALUE_ICONS[v.title]} className="h-[18px] w-[18px]" /></span>
                <h3 className={`${mk.h3} mt-5`}>{v.title}</h3>
                <p className="mt-2 text-sm leading-relaxed text-slate-500 dark:text-[#98A2B6]">{v.text}</p>
              </Reveal>
            ))}
          </div>
        </div>
      </section>

      <section className={mk.sectionAlt}>
        <div className={`${mk.container} grid gap-12 lg:grid-cols-[.8fr_1.2fr] lg:items-center`}>
          <SectionHeading center={false} eyebrow="What we do" title="Beyond billing" subtitle="Abacco Technology is a full-stack IT partner. These services are available to every Abacco customer." />
          <div className="grid gap-3 sm:grid-cols-2">
            {COMPANY.services.map((s, i) => (
              <Reveal key={s} delay={(i % 2) * 70} className="mk-card mk-lift flex items-center gap-4 rounded-xl border border-[#DDE2EA] bg-white p-4 dark:border-white/10 dark:bg-[#0E1628]">
                <span className={mk.iconTile}><MkIcon name={SERVICE_ICONS[i]} className="h-[18px] w-[18px]" /></span>
                <span className="font-medium text-[#0A1A3F] dark:text-white">{s}</span>
              </Reveal>
            ))}
          </div>
        </div>
      </section>
      <CtaBanner title="Let's build something extraordinary together" text="Talk to Abacco Technology about your business, or start your free trial today." />
    </>
  );
}
