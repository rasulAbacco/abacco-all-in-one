import { Link } from 'react-router-dom';
import { MkIcon } from './MkIcon.jsx';
import { Reveal } from './Reveal.jsx';
import { mk } from './ui.js';

export function CtaBanner({ title = 'Run your whole business on Abacco', text = 'Start a 14-day free trial on a live platform. No card needed.' }) {
  return (
    <section className="py-16 sm:py-24">
      <div className={mk.container}>
        <Reveal variant="scale" className="relative overflow-hidden rounded-2xl bg-[#0A1A3F] px-8 py-14 sm:px-14 dark:bg-[#0E1A38] dark:ring-1 dark:ring-white/10">
          <div className="pointer-events-none absolute inset-0 bg-[radial-gradient(50%_90%_at_85%_0%,rgba(47,91,234,.5),transparent),radial-gradient(40%_70%_at_0%_100%,rgba(197,204,216,.18),transparent)]" />
          <div className="mk-gridbg-light" />
          <div className="relative flex flex-col items-start justify-between gap-8 md:flex-row md:items-center">
            <div>
              <h2 className="max-w-xl text-3xl font-semibold tracking-[-0.035em] text-white sm:text-[2.2rem]">{title}</h2>
              <p className="mt-3 max-w-lg text-base text-[#C9D3E6]">{text}</p>
            </div>
            <div className="flex shrink-0 flex-wrap gap-3">
              <Link to="/register" className="mk-btn inline-flex items-center gap-2 rounded-lg bg-white px-5 py-3 text-sm font-semibold text-[#0A1A3F] shadow-lg transition hover:bg-[#E9EDF5]">Start free trial <MkIcon name="arrow" className="h-4 w-4" /></Link>
              <Link to="/help#contact" className="mk-btn inline-flex items-center gap-2 rounded-lg border border-white/25 px-5 py-3 text-sm font-semibold text-white transition hover:bg-white/10">Talk to us</Link>
            </div>
          </div>
        </Reveal>
      </div>
    </section>
  );
}
