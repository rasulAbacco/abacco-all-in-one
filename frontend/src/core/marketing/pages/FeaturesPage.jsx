import { CtaBanner } from '../components/CtaBanner.jsx';
import { MkIcon } from '../components/MkIcon.jsx';
import { PageHero } from '../components/PageHero.jsx';
import { Reveal } from '../components/Reveal.jsx';
import { SectionHeading } from '../components/SectionHeading.jsx';
import { mk } from '../components/ui.js';
import { FEATURE_GROUPS, PILLARS } from '../data/features.js';
import { usePageMeta } from '../hooks/usePageMeta.js';

const SECURITY = [
  { icon: 'lock', title: 'Tenant isolation', text: 'Every record belongs to one account and one business, and access is checked on every request.' },
  { icon: 'shield', title: 'Two-step sign-in', text: 'Authenticator-app verification for staff accounts, with backup codes.' },
  { icon: 'book', title: 'Audit trail', text: 'Voids, refunds, overrides and permission changes are logged with who and when.' },
  { icon: 'health', title: 'Health data kept apart', text: 'Patient data lives in a separate, encrypted health database. Only non-identifying revenue totals reach the main system.' },
];

export function FeaturesPage() {
  usePageMeta('Features', 'POS, kitchen display, inventory, purchasing, customers, loyalty, billing, tax, reports, staff and offline selling: every Abacco feature.');
  return (
    <>
      <PageHero eyebrow="Features" title="Every tool you need," accent="nothing you don't" subtitle="Abacco turns on the modules your business type and plan include, so screens stay simple and your team only sees what they use." />
      <section className="pb-20 sm:pb-28">
        <div className={`${mk.container} grid gap-6 md:grid-cols-2`}>
          {FEATURE_GROUPS.map((g, i) => (
            <Reveal key={g.title} delay={(i % 2) * 80} className={`${mk.card} mk-lift`}>
              <div className="flex items-start gap-4">
                <span className={mk.iconTile}><MkIcon name={g.icon} /></span>
                <div><h2 className="text-xl font-semibold text-[#0B1B3F] dark:text-white">{g.title}</h2><p className={`${mk.body} mt-1`}>{g.text}</p></div>
              </div>
              <ul className="mt-6 grid gap-2.5 sm:grid-cols-2">
                {g.items.map((it) => <li key={it} className="flex gap-2.5 text-sm text-slate-600 dark:text-slate-300"><MkIcon name="check" className="mt-0.5 h-4 w-4 shrink-0 text-[#2F5BEA] dark:text-[#8FB0FF]" />{it}</li>)}
              </ul>
            </Reveal>
          ))}
        </div>
      </section>
      <section className={mk.sectionAlt}>
        <div className={mk.container}>
          <SectionHeading eyebrow="Security" title="Security built in," accent="not bolted on" />
          <div className="mt-14 grid gap-6 sm:grid-cols-2 lg:grid-cols-4">
            {SECURITY.map((s, i) => (
              <Reveal key={s.title} delay={i * 70} className={mk.card}>
                <MkIcon name={s.icon} className="h-6 w-6 text-[#2F5BEA] dark:text-[#8FB0FF]" />
                <h3 className="mt-4 font-semibold text-[#0B1B3F] dark:text-white">{s.title}</h3>
                <p className="mt-2 text-sm text-slate-500 dark:text-slate-400">{s.text}</p>
              </Reveal>
            ))}
          </div>
        </div>
      </section>
      <section className={mk.section}>
        <div className={mk.container}>
          <SectionHeading eyebrow="Platform" title="The foundation under every screen" />
          <div className="mt-14 grid gap-x-10 gap-y-8 sm:grid-cols-2 lg:grid-cols-3">
            {PILLARS.map((p, i) => (
              <Reveal key={p.title} delay={(i % 3) * 70} className="flex gap-4">
                <MkIcon name={p.icon} className="mt-1 h-5 w-5 shrink-0 text-[#C9A54C]" />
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
