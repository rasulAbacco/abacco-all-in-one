import { Link } from 'react-router-dom';
import { MkIcon } from './MkIcon.jsx';
import { Reveal } from './Reveal.jsx';
import { mk } from './ui.js';

export function CtaBanner({ title = 'Ready to run your business on Abacco?', text = 'Start a 14-day free trial on a live platform. No card needed.' }) {
  return (
    <section className="py-20 sm:py-24">
      <div className={mk.container}>
        <Reveal className="relative overflow-hidden rounded-[2rem] bg-[#0B1B3F] px-8 py-14 text-center shadow-[0_40px_80px_-40px_rgba(11,27,63,.8)] sm:px-16 dark:bg-gradient-to-br dark:from-[#13307A] dark:to-[#0A1530] dark:ring-1 dark:ring-white/10">
          <div className="pointer-events-none absolute inset-0 bg-[radial-gradient(60%_80%_at_80%_0%,rgba(76,123,255,.45),transparent),radial-gradient(40%_60%_at_0%_100%,rgba(201,165,76,.18),transparent)]" />
          <div className="mk-grid-lines pointer-events-none absolute inset-0 opacity-30" />
          <div className="relative">
            <h2 className="mx-auto max-w-2xl text-3xl font-semibold tracking-[-0.03em] text-white sm:text-4xl">{title}</h2>
            <p className="mx-auto mt-4 max-w-xl text-base text-blue-100/80">{text}</p>
            <div className="mt-8 flex flex-wrap justify-center gap-3">
              <Link to="/register" className="mk-btn inline-flex items-center gap-2 rounded-full bg-white px-6 py-3 text-sm font-semibold text-[#0B1B3F] shadow-lg transition hover:bg-blue-50">Start free trial <MkIcon name="arrow" className="h-4 w-4" /></Link>
              <Link to="/help#contact" className="mk-btn inline-flex items-center gap-2 rounded-full border border-white/25 px-6 py-3 text-sm font-semibold text-white transition hover:bg-white/10">Talk to us</Link>
            </div>
          </div>
        </Reveal>
      </div>
    </section>
  );
}
