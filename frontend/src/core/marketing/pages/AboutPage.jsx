import { CtaBanner } from '../components/CtaBanner.jsx';
import { MkIcon } from '../components/MkIcon.jsx';
import { PageHero } from '../components/PageHero.jsx';
import { Reveal } from '../components/Reveal.jsx';
import { SectionHeading } from '../components/SectionHeading.jsx';
import { mk } from '../components/ui.js';
import { COMPANY } from '../data/company.js';
import { usePageMeta } from '../hooks/usePageMeta.js';

const VALUE_ICONS = { Innovation: 'rocket', Quality: 'award', Collaboration: 'handshake', Integrity: 'shield' };
const SERVICE_ICONS = ['globe', 'customers', 'code', 'cloud', 'database', 'layers'];

export function AboutPage() {
  usePageMeta('About us', `${COMPANY.legalName} builds Abacco All-in-One. Learn who we are, our mission, vision and values.`);
  return (
    <>
      <PageHero eyebrow="About us" title="Building" accent="digital excellence" subtitle="We design, build and scale digital products that accelerate business growth and drive innovation across industries." />
      <section className="pb-20 sm:pb-28">
        <div className={`${mk.container} grid items-start gap-12 lg:grid-cols-[1.1fr_1fr]`}>
          <Reveal>
            <span className={mk.eyebrow}>Who we are</span>
            <h2 className={`${mk.h2} mt-5`}>{COMPANY.legalName}</h2>
            {COMPANY.who.map((p) => <p key={p.slice(0, 20)} className={`${mk.lead} mt-5`}>{p}</p>)}
            <p className={`${mk.lead} mt-5`}><strong className="font-semibold text-[#0B1B3F] dark:text-white">{COMPANY.product}</strong> brings that experience to point of sale, billing and business management: one platform for restaurants, stores and, soon, hotels, wholesalers and clinics.</p>
          </Reveal>
          <Reveal delay={120} className="grid gap-5">
            <div className="relative overflow-hidden rounded-[2rem] bg-[#0B1B3F] p-8 text-white shadow-[0_40px_80px_-40px_rgba(11,27,63,.8)] dark:ring-1 dark:ring-white/10">
              <div className="pointer-events-none absolute inset-0 bg-[radial-gradient(60%_80%_at_100%_0%,rgba(76,123,255,.4),transparent)]" />
              <div className="relative">
                <MkIcon name="target" className="h-6 w-6 text-[#E6CB7E]" />
                <h3 className="mt-4 text-lg font-semibold">Our mission</h3>
                <p className="mt-2 text-sm leading-relaxed text-blue-100/80">{COMPANY.mission}</p>
                <div className="my-7 h-px bg-white/10" />
                <MkIcon name="globe" className="h-6 w-6 text-[#E6CB7E]" />
                <h3 className="mt-4 text-lg font-semibold">Our vision</h3>
                <p className="mt-2 text-sm leading-relaxed text-blue-100/80">{COMPANY.vision}</p>
              </div>
            </div>
            <div className="grid grid-cols-3 gap-4">
              {COMPANY.facts.map((f) => <div key={f.label} className={`${mk.card} !p-5 text-center`}><p className="text-2xl font-semibold text-[#0B1B3F] dark:text-white">{f.value}</p><p className="mt-1 text-xs text-slate-500 dark:text-slate-400">{f.label}</p></div>)}
            </div>
          </Reveal>
        </div>
      </section>
      <section className={mk.sectionAlt}>
        <div className={mk.container}>
          <SectionHeading eyebrow="Core values" title="The principles that" accent="guide everything we do" />
          <div className="mt-14 grid gap-6 sm:grid-cols-2 lg:grid-cols-4">
            {COMPANY.values.map((v, i) => (
              <Reveal key={v.title} delay={i * 70} className={`${mk.card} mk-lift`}>
                <span className={mk.iconTile}><MkIcon name={VALUE_ICONS[v.title]} /></span>
                <h3 className="mt-6 font-semibold text-[#0B1B3F] dark:text-white">{v.title}</h3>
                <p className="mt-2 text-sm text-slate-500 dark:text-slate-400">{v.text}</p>
              </Reveal>
            ))}
          </div>
        </div>
      </section>
      <section className={mk.section}>
        <div className={mk.container}>
          <SectionHeading eyebrow="What we do" title="Beyond Abacco All-in-One" subtitle="Abacco Technology is a full-stack IT partner. These services are available to every Abacco customer." />
          <div className="mt-14 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {COMPANY.services.map((s, i) => (
              <Reveal key={s} delay={(i % 3) * 70} className="mk-lift flex items-center gap-4 rounded-2xl border border-slate-200/80 bg-white p-5 dark:border-white/10 dark:bg-[#0C1630]">
                <span className="grid h-10 w-10 place-items-center rounded-xl bg-[#13307A]/[.07] text-[#13307A] dark:bg-white/5 dark:text-[#9DB6FF]"><MkIcon name={SERVICE_ICONS[i]} /></span>
                <span className="font-medium text-[#0B1B3F] dark:text-white">{s}</span>
              </Reveal>
            ))}
          </div>
        </div>
      </section>
      <CtaBanner title="Let's build something extraordinary together" text="Talk to Abacco Technology about your business, or start your free trial today." />
    </>
  );
}
