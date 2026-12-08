import { Link } from 'react-router-dom';
import { CtaBanner } from '../components/CtaBanner.jsx';
import { MkIcon } from '../components/MkIcon.jsx';
import { PageHero } from '../components/PageHero.jsx';
import { PricingPlans } from '../components/PricingPlans.jsx';
import { Reveal } from '../components/Reveal.jsx';
import { mk } from '../components/ui.js';
import { usePublicPlans } from '../hooks/usePublicPlans.js';
import { usePageMeta } from '../hooks/usePageMeta.js';

const FAQ = [
  ['Do I need a card for the free trial?', 'No. The trial includes every feature for your business type. Choose a plan from Plan & billing whenever you are ready.'],
  ['Can I change plans later?', 'Yes. Upgrade from Plan & billing inside the app at any time; new modules switch on straight away.'],
  ['Is hardware included?', 'Plans cover the software. Abacco is designed for standard ESC/POS receipt printers, cash drawers, barcode scanners and scales, connected through the Abacco Bridge desktop app. Ask us before you buy hardware.'],
  ['Do you offer multi-branch pricing?', 'Premium plans include up to five branches. For larger groups, contact us for a quote.'],
];

export function PricingPage() {
  usePageMeta('Pricing', 'Simple monthly and yearly Abacco plans for food and retail businesses, with a 14-day free trial and no card required.');
  const { plans } = usePublicPlans();
  const trial = plans.find((p) => p.isTrial);
  return (
    <>
      <PageHero eyebrow="Pricing" title="Simple pricing." accent="No surprises." subtitle={`Start with a ${trial?.trialDays || 14}-day free trial with every feature. Pick a plan when you are ready; switch or cancel any time.`} />
      <section className="pb-20 sm:pb-28">
        <div className={mk.container}><PricingPlans plans={plans} /></div>
      </section>
      <section className={mk.sectionAlt}>
        <div className={`${mk.container} grid gap-12 lg:grid-cols-[1fr_1.4fr]`}>
          <Reveal>
            <h2 className={mk.h2}>Pricing questions</h2>
            <p className={`${mk.lead} mt-4`}>Need something else? Our team is here around the clock.</p>
            <Link to="/help#contact" className={`${mk.btnGhost} mt-8`}>Contact sales <MkIcon name="arrow" className="h-4 w-4" /></Link>
          </Reveal>
          <div className="space-y-3">
            {FAQ.map(([q, a]) => (
              <details key={q} className="mk-faq group rounded-xl border border-[#DDE2EA] bg-white px-6 py-5 transition hover:border-[#C5CCD8] dark:border-white/10 dark:bg-[#0E1628]">
                <summary className="flex cursor-pointer list-none items-center justify-between gap-4 font-semibold text-[#0A1A3F] dark:text-white">{q}<span className="mk-faq-chevron transition"><MkIcon name="arrow" className="h-4 w-4 rotate-90" /></span></summary>
                <p className="mt-3 text-sm leading-relaxed text-slate-600 dark:text-slate-400">{a}</p>
              </details>
            ))}
          </div>
        </div>
      </section>
      <CtaBanner />
    </>
  );
}
