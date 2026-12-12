import { useState } from 'react';
import { Link } from 'react-router-dom';
import { CtaBanner } from '../components/CtaBanner.jsx';
import { MkIcon } from '../components/MkIcon.jsx';
import { PageHero } from '../components/PageHero.jsx';
import { Reveal } from '../components/Reveal.jsx';
import { SectionHeading } from '../components/SectionHeading.jsx';
import { mk } from '../components/ui.js';
import { COMPANY } from '../data/company.js';
import { usePageMeta } from '../hooks/usePageMeta.js';

const TOPICS = [
  { icon: 'rocket', title: 'Getting started', text: 'Create your account, pick your business type and add your first products.', to: '/register', cta: 'Create an account' },
  { icon: 'card', title: 'Plans & billing', text: 'Compare plans, start a trial and upgrade from Plan & billing in the app.', to: '/pricing', cta: 'See pricing' },
  { icon: 'lock', title: 'Signing in', text: 'Sign in with your email and password, plus your verification code if two-step sign-in is on.', to: '/login', cta: 'Go to sign in' },
  { icon: 'printer', title: 'Hardware', text: 'Receipt printers, cash drawers, scanners and scales connect through the Abacco Bridge app.', to: '#contact', cta: 'Ask our team' },
];

const FAQ = [
  ['I forgot my password. What do I do?', `Ask the owner or an admin of your business to reset it from Users, or email ${COMPANY.email} and we will help you get back in.`],
  ['What happens if the internet goes down?', 'Abacco keeps working offline. Counter and takeaway sales carry on on the device and are queued safely. They sync automatically as soon as the connection is back. The status pill at the top of the till shows the connection and how many sales are waiting.'],
  ['Can I run more than one business or branch?', 'Yes. Owners can add businesses under the same account and switch between them. Multi-branch plans let you compare stores and move stock between them.'],
  ['Which business types are available today?', 'Restaurant, Supermarket, Coffee shop, Pub & bar, Juice center, Fast food and Hardware store are live. Other platforms are in development or coming soon; see Platforms for the current status of each.'],
  ['Who can see what in my business?', 'Each person gets a role (for example owner, manager, cashier or waiter). Roles decide which screens and actions they can use, and sensitive actions are recorded in the audit log.'],
  ['How do I cancel or change my plan?', 'Owners can change plans from Plan & billing inside the app. For cancellations or refunds, contact us; our refund policy is published on abaccotech.com.'],
];

/** Search box in the hero: filters the FAQ below and scrolls to it. */
function FaqSearch({ q, onChange }) {
  return (
    <label className="relative block w-full max-w-xl">
      <span className="sr-only">Search help</span>
      <MkIcon name="search" className="pointer-events-none absolute top-1/2 left-4 h-5 w-5 -translate-y-1/2 text-slate-400" />
      <input type="search" value={q} placeholder="Search: password, offline, branches, plans…" onChange={(e) => onChange(e.target.value)}
        onKeyDown={(e) => { if (e.key === 'Enter') document.getElementById('faq')?.scrollIntoView({ behavior: 'smooth' }); }}
        className="w-full rounded-xl border border-[#C9D0DC] bg-white py-4 pr-4 pl-12 text-[15px] text-[#0A1A3F] shadow-[0_20px_40px_-28px_rgba(10,26,63,.5)] outline-none transition placeholder:text-slate-400 focus:border-[#2F5BEA]/60 focus:shadow-[0_0_0_4px_rgba(47,91,234,.12)] dark:border-white/10 dark:bg-[#0E1628] dark:text-white" />
    </label>
  );
}

function FaqList({ query }) {
  const q = query.trim().toLowerCase();
  const list = q ? FAQ.filter(([a, b]) => `${a} ${b}`.toLowerCase().includes(q)) : FAQ;
  return (
    <div className="mx-auto mt-12 max-w-3xl space-y-3" aria-live="polite">
      {list.map(([qq, a]) => (
        <details key={qq} open={!!q} className="mk-faq rounded-xl border border-[#DDE2EA] bg-white px-6 py-5 transition hover:border-[#C5CCD8] dark:border-white/10 dark:bg-[#0E1628]">
          <summary className="flex cursor-pointer list-none items-center justify-between gap-4 font-semibold text-[#0A1A3F] dark:text-white">{qq}<span className="mk-faq-chevron transition"><MkIcon name="arrow" className="h-4 w-4 rotate-90" /></span></summary>
          <p className="mt-3 text-sm leading-relaxed text-slate-600 dark:text-[#A3ADC2]">{a}</p>
        </details>
      ))}
      {!list.length && <p className="rounded-xl border border-dashed border-[#C5CCD8] p-8 text-center text-sm text-slate-500 dark:border-white/15">No answer found. <a href="#contact" className="font-semibold text-[#13307A] dark:text-[#AFC2FF]">Contact our team</a> and we will help.</p>}
    </div>
  );
}

export function HelpPage() {
  const [query, setQuery] = useState('');
  usePageMeta('Help & support', `Get help with Abacco All-in-One. Contact ${COMPANY.legalName} 24/7 by email or phone, or browse common questions.`);
  return (
    <>
      <PageHero eyebrow="Help & support" title="How can we" accent="help you today?" subtitle="Search common questions or reach the Abacco Technology support team, available 24/7.">
        <FaqSearch q={query} onChange={setQuery} />
      </PageHero>
      <section className="pb-20 sm:pb-28">
        <div className={`${mk.container} grid gap-6 sm:grid-cols-2 lg:grid-cols-4`}>
          {TOPICS.map((t, i) => (
            <Reveal key={t.title} delay={i * 70} className={`${mk.card} mk-lift flex flex-col`}>
              <span className={mk.iconTile}><MkIcon name={t.icon} /></span>
              <h2 className="mt-6 font-semibold text-[#0A1A3F] dark:text-white">{t.title}</h2>
              <p className="mt-2 flex-1 text-sm text-slate-500 dark:text-slate-400">{t.text}</p>
              {t.to.startsWith('#') ? <a href={t.to} className="mt-5 inline-flex items-center gap-1.5 text-sm font-semibold text-[#13307A] dark:text-[#AFC2FF]">{t.cta} <MkIcon name="arrow" className="h-4 w-4" /></a>
                : <Link to={t.to} className="mt-5 inline-flex items-center gap-1.5 text-sm font-semibold text-[#13307A] dark:text-[#AFC2FF]">{t.cta} <MkIcon name="arrow" className="h-4 w-4" /></Link>}
            </Reveal>
          ))}
        </div>
      </section>
      <section id="faq" className={`${mk.sectionAlt} scroll-mt-20`}>
        <div className={mk.container}>
          <SectionHeading eyebrow="FAQ" title="Frequently asked questions" />
          <FaqList query={query} />
        </div>
      </section>
      <section id="contact" className={`${mk.section} scroll-mt-20`}>
        <div className={mk.container}>
          <SectionHeading eyebrow="Contact" title="Talk to" accent="a real person" subtitle={`${COMPANY.legalName} support is available 24/7.`} />
          <div className="mt-14 grid gap-6 md:grid-cols-3">
            {[
              { icon: 'mail', title: 'Email', value: COMPANY.email, href: `mailto:${COMPANY.email}` },
              { icon: 'phone', title: 'Phone', value: COMPANY.phone, href: COMPANY.phoneHref },
              { icon: 'pin', title: 'Office', value: COMPANY.address, href: COMPANY.mapUrl, external: true },
            ].map((c, i) => (
              <Reveal key={c.title} delay={i * 80}>
                <a href={c.href} {...(c.external ? { target: '_blank', rel: 'noopener noreferrer' } : {})} className={`${mk.card} mk-lift flex h-full flex-col`}>
                  <span className={mk.iconTile}><MkIcon name={c.icon} /></span>
                  <h3 className="mt-6 text-sm font-semibold tracking-[0.12em] text-slate-400 uppercase">{c.title}</h3>
                  <p className="mt-2 text-[15px] font-medium text-[#0A1A3F] dark:text-white">{c.value}</p>
                  {c.external && <span className="mt-3 text-xs text-slate-500 dark:text-slate-400">Get directions (opens Google Maps)</span>}
                </a>
              </Reveal>
            ))}
          </div>
        </div>
      </section>
      <CtaBanner />
    </>
  );
}
