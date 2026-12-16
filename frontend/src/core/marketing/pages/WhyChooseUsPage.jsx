import { CoreEnginesDiagram } from '../components/CoreEnginesDiagram.jsx';
import { CtaBanner } from '../components/CtaBanner.jsx';
import { MkIcon } from '../components/MkIcon.jsx';
import { NetworkGlobe } from '../components/NetworkGlobe.jsx';
import { PageHero } from '../components/PageHero.jsx';
import { Reveal } from '../components/Reveal.jsx';
import { SectionHeading } from '../components/SectionHeading.jsx';
import { mk } from '../components/ui.js';
import { PILLARS } from '../data/features.js';
import { usePageMeta } from '../hooks/usePageMeta.js';

/** From abaccotech.com/why-choose-us, shortened. */
const PARTNER = [
  { icon: 'code', title: 'Expert developers & designers', text: 'A skilled team that follows modern practices to build fast, reliable software.' },
  { icon: 'layers', title: 'Customized & scalable', text: 'Configured for your business today, ready for more branches, users and devices tomorrow.' },
  { icon: 'clock', title: 'On-time delivery', text: 'Agile delivery with regular updates and clear milestones.' },
  { icon: 'receipt', title: 'Transparent pricing', text: 'No hidden costs. Clear plans for startups, growing businesses and enterprises.' },
  { icon: 'support', title: '24/7 technical support', text: 'Your business does not keep office hours, and neither does our support team.' },
  { icon: 'handshake', title: 'Long-term partnership', text: 'Continuous improvement, new features and support as you grow.' },
];

const COMPARE = [
  ['One system for POS, stock, customers, staff and reports', 'Separate tools that do not talk to each other'],
  ['Keeps selling offline and syncs later', 'Till stops when the internet drops'],
  ['Screens made for your business type', 'Generic screens with features you never use'],
  ['Roles, permissions and an audit trail', 'Shared logins and no record of who did what'],
];

export function WhyChooseUsPage() {
  usePageMeta('Why choose us', 'Why businesses choose Abacco: one platform for every workflow, offline selling, security by design and 24/7 support from Abacco Technology.');
  return (
    <>
      <PageHero eyebrow="Why choose us" title="A platform you can rely on." accent="A partner who stays." subtitle="Abacco combines a carefully engineered product with the people of Abacco Technology behind it."
        visual={<NetworkGlobe className="mx-auto aspect-square w-full max-w-[440px]" />} />

      <section className={mk.sectionAlt}>
        <div className={mk.container}>
          <SectionHeading eyebrow="The architecture" title="One core." accent="Four industry engines." subtitle="Billing, payments, stock, customers, staff, reports and security are built once and shared. Each engine adds what its industry needs, so every improvement reaches every business." />
          <Reveal variant="scale" className="mt-14"><CoreEnginesDiagram /></Reveal>
        </div>
      </section>

      <section className={mk.section}>
        <div className={mk.container}>
          <div className="grid gap-x-12 gap-y-10 sm:grid-cols-2 lg:grid-cols-3">
            {PILLARS.map((p, i) => (
              <Reveal key={p.title} delay={(i % 3) * 70}>
                <span className={mk.iconTile}><MkIcon name={p.icon} className="h-[18px] w-[18px]" /></span>
                <h2 className={`${mk.h3} mt-5`}>{p.title}</h2>
                <p className={`${mk.body} mt-2`}>{p.text}</p>
              </Reveal>
            ))}
          </div>
        </div>
      </section>

      <section className={mk.sectionAlt}>
        <div className={mk.container}>
          <SectionHeading eyebrow="The difference" title="Abacco vs." accent="patchwork tools" />
          <Reveal className="mx-auto mt-12 max-w-4xl overflow-hidden rounded-2xl border border-[#DDE2EA] bg-white dark:border-white/10 dark:bg-[#0E1628]">
            <div className="grid grid-cols-2 border-b border-[#E6EAF0] text-sm font-semibold dark:border-white/[.06]"><p className="flex items-center gap-2 px-6 py-4 text-[#0A1A3F] dark:text-white"><img src="/brand/abacco-mark.webp" alt="" loading="lazy" className="h-5 w-auto" />With Abacco</p><p className="border-l border-[#E6EAF0] px-6 py-4 text-slate-400 dark:border-white/[.06]">Without</p></div>
            {COMPARE.map(([a, b], i) => (
              <Reveal key={a} delay={i * 80} className="grid grid-cols-2 border-b border-[#EEF1F6] text-sm last:border-0 dark:border-white/[.04]">
                <p className="flex gap-3 px-6 py-4 text-[#0A1A3F] dark:text-white"><MkIcon name="check" className="mt-0.5 h-4 w-4 shrink-0 text-emerald-500" />{a}</p>
                <p className="flex gap-3 border-l border-[#EEF1F6] px-6 py-4 text-slate-500 dark:border-white/[.04] dark:text-[#8B95A9]"><MkIcon name="close" className="mt-0.5 h-4 w-4 shrink-0 text-slate-400" />{b}</p>
              </Reveal>
            ))}
          </Reveal>
        </div>
      </section>

      <section className={mk.section}>
        <div className={mk.container}>
          <SectionHeading eyebrow="Abacco Technology" title="The team" accent="behind the product" />
          <div className="mt-14 grid gap-px overflow-hidden rounded-2xl border border-[#DDE2EA] bg-[#DDE2EA] sm:grid-cols-2 lg:grid-cols-3 dark:border-white/10 dark:bg-white/10">
            {PARTNER.map((p, i) => (
              <Reveal key={p.title} delay={(i % 3) * 70} className="flex gap-4 bg-white p-6 dark:bg-[#0E1628]">
                <MkIcon name={p.icon} className="mt-0.5 h-5 w-5 shrink-0 text-[#8A94A8]" />
                <div><h3 className="font-semibold text-[#0A1A3F] dark:text-white">{p.title}</h3><p className="mt-1 text-sm text-slate-500 dark:text-[#98A2B6]">{p.text}</p></div>
              </Reveal>
            ))}
          </div>
        </div>
      </section>
      <CtaBanner />
    </>
  );
}
