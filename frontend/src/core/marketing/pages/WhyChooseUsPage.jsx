import { CtaBanner } from '../components/CtaBanner.jsx';
import { MkIcon } from '../components/MkIcon.jsx';
import { PageHero } from '../components/PageHero.jsx';
import { Reveal } from '../components/Reveal.jsx';
import { SectionHeading } from '../components/SectionHeading.jsx';
import { mk } from '../components/ui.js';
import { PILLARS } from '../data/features.js';
import { usePageMeta } from '../hooks/usePageMeta.js';

/** From abaccotech.com/why-choose-us, shortened. */
const PARTNER = [
  { icon: 'code', title: 'Expert developers & designers', text: 'A skilled team that follows modern practices to build fast, reliable, beautiful software.' },
  { icon: 'layers', title: 'Customized & scalable', text: 'Configured for your business today and ready to grow with more branches, users and devices tomorrow.' },
  { icon: 'clock', title: 'On-time delivery', text: 'Agile delivery with regular updates and clear milestones, so you always know what is coming.' },
  { icon: 'receipt', title: 'Transparent pricing', text: 'No hidden costs. Clear plans for startups, growing businesses and enterprises.' },
  { icon: 'support', title: '24/7 technical support', text: 'Your business does not keep office hours, and neither does our support team.' },
  { icon: 'handshake', title: 'Long-term partnership', text: 'We do not build and disappear: continuous improvement, new features and support as you grow.' },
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
      <PageHero eyebrow="Why choose us" title="A platform you can rely on," accent="a partner who stays" subtitle="Abacco combines a carefully engineered product with the people of Abacco Technology behind it." />
      <section className="pb-20 sm:pb-28">
        <div className={`${mk.container} grid gap-6 sm:grid-cols-2 lg:grid-cols-3`}>
          {PILLARS.map((p, i) => (
            <Reveal key={p.title} delay={(i % 3) * 70} className={`${mk.card} mk-lift`}>
              <span className={mk.iconTile}><MkIcon name={p.icon} /></span>
              <h2 className="mt-6 text-lg font-semibold text-[#0B1B3F] dark:text-white">{p.title}</h2>
              <p className={`${mk.body} mt-2`}>{p.text}</p>
            </Reveal>
          ))}
        </div>
      </section>
      <section className={mk.sectionAlt}>
        <div className={mk.container}>
          <SectionHeading eyebrow="The difference" title="Abacco vs." accent="patchwork tools" />
          <Reveal className="mx-auto mt-14 max-w-4xl overflow-hidden rounded-3xl border border-slate-200 bg-white dark:border-white/10 dark:bg-[#0C1630]">
            <div className="grid grid-cols-2 bg-[#0B1B3F] text-sm font-semibold text-white"><p className="px-6 py-4">With Abacco</p><p className="border-l border-white/10 px-6 py-4 text-blue-100/70">Without</p></div>
            {COMPARE.map(([a, b]) => (
              <div key={a} className="grid grid-cols-2 border-t border-slate-100 text-sm dark:border-white/5">
                <p className="flex gap-3 px-6 py-4 text-[#0B1B3F] dark:text-white"><MkIcon name="check" className="mt-0.5 h-4 w-4 shrink-0 text-emerald-500" />{a}</p>
                <p className="flex gap-3 border-l border-slate-100 px-6 py-4 text-slate-500 dark:border-white/5 dark:text-slate-400"><MkIcon name="close" className="mt-0.5 h-4 w-4 shrink-0 text-slate-400" />{b}</p>
              </div>
            ))}
          </Reveal>
        </div>
      </section>
      <section className={mk.section}>
        <div className={mk.container}>
          <SectionHeading eyebrow="Abacco Technology" title="The team" accent="behind the product" />
          <div className="mt-14 grid gap-x-10 gap-y-10 sm:grid-cols-2 lg:grid-cols-3">
            {PARTNER.map((p, i) => (
              <Reveal key={p.title} delay={(i % 3) * 70} className="flex gap-4">
                <span className="grid h-10 w-10 shrink-0 place-items-center rounded-xl bg-[#C9A54C]/15 text-[#9A7A2A] dark:text-[#E6CB7E]"><MkIcon name={p.icon} /></span>
                <div><h3 className="font-semibold text-[#0B1B3F] dark:text-white">{p.title}</h3><p className="mt-1 text-sm text-slate-500 dark:text-slate-400">{p.text}</p></div>
              </Reveal>
            ))}
          </div>
        </div>
      </section>
      <CtaBanner />
    </>
  );
}
