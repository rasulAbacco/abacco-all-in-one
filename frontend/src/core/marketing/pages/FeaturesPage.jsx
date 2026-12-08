import { CtaBanner } from '../components/CtaBanner.jsx';
import { MkIcon } from '../components/MkIcon.jsx';
import { PageHero } from '../components/PageHero.jsx';
import { Reveal } from '../components/Reveal.jsx';
import { SectionHeading } from '../components/SectionHeading.jsx';
import { Stage3D } from '../components/Stage3D.jsx';
import { InventoryMockup, KitchenMockup, OfflineMockup, ReportsMockup } from '../components/mockups/ProductMockups.jsx';
import { mk } from '../components/ui.js';
import { FEATURE_GROUPS } from '../data/features.js';
import { usePageMeta } from '../hooks/usePageMeta.js';

/** Feature stories: text on one side, a live animated screen on the other. */
const DEMOS = [
  { eyebrow: 'Kitchen & service', title: 'Orders reach the kitchen', accent: 'the moment they are sent', text: 'Each station sees its own tickets. Cooks move them from New to Preparing to Ready, and servers see when a table is ready to serve.', points: ['Stations, priorities and recall', 'Split bills keep tickets in sync', 'Self-order kiosk and table QR feed the same board'], el: <KitchenMockup /> },
  { eyebrow: 'Offline & hardware', title: 'Keep selling', accent: 'when the internet drops', text: 'Counter and takeaway sales queue safely on the device and sync on their own as soon as the connection returns. The till always shows the connection and how many sales are waiting.', points: ['Installable web app', 'Sales queue on the device', 'Printers, drawers, scanners and scales through the Abacco Bridge'], el: <OfflineMockup /> },
  { eyebrow: 'Inventory & purchasing', title: 'Stock that', accent: 'keeps up with sales', text: 'Every sale moves stock. Low items are flagged before they run out, and purchase orders turn into received stock in a few clicks.', points: ['Counts, adjustments and transfers', 'Suppliers, purchase orders and receiving', 'Batches, expiry and shelf labels'], el: <InventoryMockup /> },
  { eyebrow: 'Reports & analytics', title: 'Know your numbers', accent: 'every day', text: 'Live dashboard widgets and reports for sales, items, staff and channels, plus side-by-side branches for multi-store owners.', points: ['Sales, margins and channels', 'Advanced analytics', 'Daily journal for QuickBooks / Xero'], el: <ReportsMockup /> },
];

const SECURITY = [
  { icon: 'lock', title: 'Tenant isolation', text: 'Every record belongs to one account and one business, and access is checked on every request.' },
  { icon: 'shield', title: 'Two-step sign-in', text: 'Authenticator-app verification for staff accounts, with backup codes.' },
  { icon: 'book', title: 'Audit trail', text: 'Voids, refunds, overrides and permission changes are logged with who and when.' },
  { icon: 'health', title: 'Health data kept apart', text: 'Patient data lives in a separate, encrypted health database.' },
];

export function FeaturesPage() {
  usePageMeta('Features', 'POS, kitchen display, inventory, purchasing, customers, loyalty, billing, tax, reports, staff and offline selling: every Abacco feature.');
  return (
    <>
      <PageHero eyebrow="Features" title="Every tool you need." accent="Nothing you don't." subtitle="Abacco turns on the modules your business type and plan include, so screens stay simple and your team only sees what they use." />

      {DEMOS.map((d, i) => (
        <section key={d.eyebrow} className={`${i % 2 ? mk.sectionAlt : mk.section} overflow-hidden`}>
          <div className={`${mk.container} grid items-center gap-14 lg:grid-cols-2`}>
            <Reveal className={i % 2 ? 'lg:order-2' : ''}>
              <p className={mk.eyebrow}><span className="h-px w-5 bg-current opacity-60" />{d.eyebrow}</p>
              <h2 className={`${mk.h2} mt-4`}>{d.title} <span className={mk.accent}>{d.accent}</span></h2>
              <p className={`${mk.lead} mt-5`}>{d.text}</p>
              <ul className="mt-7 space-y-3">{d.points.map((p) => <li key={p} className="flex gap-2.5 text-[15px] text-slate-600 dark:text-[#A3ADC2]"><MkIcon name="check" className={mk.check} />{p}</li>)}</ul>
            </Reveal>
            <Reveal variant="scale" className={`px-2 py-6 sm:px-8 ${i % 2 ? 'lg:order-1' : ''}`}>
              <Stage3D variant={i % 2 ? 'mk-tilt-soft' : ''} label={`${d.eyebrow} screen (illustration with sample data)`}>{d.el}</Stage3D>
            </Reveal>
          </div>
        </section>
      ))}

      <section className={mk.section}>
        <div className={mk.container}>
          <SectionHeading eyebrow="Everything included" title="The complete toolkit" />
          <div className="mt-12 grid overflow-hidden rounded-2xl border border-[#DDE2EA] sm:grid-cols-2 lg:grid-cols-4 dark:border-white/10">
            {FEATURE_GROUPS.map((g, i) => (
              <Reveal key={g.title} delay={(i % 4) * 60} className="group border-[#E6EAF0] bg-white p-6 transition hover:bg-[#F6F7FA] sm:border-r sm:border-b dark:border-white/[.06] dark:bg-[#0E1628] dark:hover:bg-[#111C34]">
                <span className={`${mk.iconTile} transition group-hover:-translate-y-0.5`}><MkIcon name={g.icon} className="h-[18px] w-[18px]" /></span>
                <h3 className="mt-4 font-semibold text-[#0A1A3F] dark:text-white">{g.title}</h3>
                <ul className="mt-3 space-y-1.5">{g.items.map((it) => <li key={it} className="text-[13px] leading-snug text-slate-500 dark:text-[#98A2B6]">{it}</li>)}</ul>
              </Reveal>
            ))}
          </div>
        </div>
      </section>

      <section className={mk.sectionAlt}>
        <div className={`${mk.container} grid gap-12 lg:grid-cols-[.9fr_1.1fr] lg:items-center`}>
          <SectionHeading center={false} eyebrow="Security" title="Security built in," accent="not bolted on" subtitle="Your business data is separated, verified and audited by design." />
          <div className="grid gap-4 sm:grid-cols-2">
            {SECURITY.map((s, i) => (
              <Reveal key={s.title} delay={i * 70} className={`${mk.card} mk-lift !p-6`}>
                <span className={mk.iconTile}><MkIcon name={s.icon} className="h-[18px] w-[18px]" /></span>
                <h3 className="mt-4 font-semibold text-[#0A1A3F] dark:text-white">{s.title}</h3>
                <p className="mt-1.5 text-sm text-slate-500 dark:text-[#98A2B6]">{s.text}</p>
              </Reveal>
            ))}
          </div>
        </div>
      </section>
      <CtaBanner />
    </>
  );
}
