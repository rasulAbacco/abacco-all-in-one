import { useEffect, useMemo, useState } from 'react';
import { LuArrowLeft, LuArrowRight, LuShoppingBag, LuUtensils } from 'react-icons/lu';
import { foodEmoji, foodGradient } from '../utils/foodArt.js';

const TYPES = {
  DINE_IN: { label: 'Eat here', hint: 'Grab a seat, we bring it to you', icon: LuUtensils, tone: 'from-orange-500 to-rose-600', glow: 'rgba(249,115,22,0.55)' },
  TAKEAWAY: { label: 'Take away', hint: 'Packed fresh and ready to go', icon: LuShoppingBag, tone: 'from-emerald-500 to-sky-600', glow: 'rgba(16,185,129,0.5)' },
};

function Dish({ product, className = '', style }) {
  return (
    <div className={`overflow-hidden rounded-full shadow-[0_25px_50px_-12px_rgba(0,0,0,0.7)] ring-4 ring-white/20 ${className}`} style={{ ...(product.imageUrl ? {} : { background: foodGradient(product.name) }), ...style }}>
      {product.imageUrl
        ? <img src={product.imageUrl} alt="" className="h-full w-full object-cover" />
        : <span aria-hidden className="grid h-full w-full place-items-center text-6xl">{foodEmoji(product.name)}</span>}
    </div>
  );
}

/**
 * "Eat here or take away?": two tall photo cards built from the menu. Each card slowly cross-fades through dishes
 * (Ken Burns), with floating plates and a glowing icon. Touch a card to choose.
 */
export function KioskTypePicker({ session, menu, orderTypes, onChoose, onBack }) {
  const pool = useMemo(() => {
    const seen = new Set();
    const all = [...menu.featured, ...menu.combos, ...menu.products].filter((p) => !p.soldOut && !seen.has(p.id) && seen.add(p.id));
    const photos = all.filter((p) => p.imageUrl);
    return photos.length >= 2 ? photos : all;
  }, [menu]);
  // Split the dishes between the cards so each card shows different food.
  const decks = useMemo(() => orderTypes.map((_, i) => {
    const mine = pool.filter((__, k) => k % orderTypes.length === i);
    return mine.length ? mine : pool;
  }), [pool, orderTypes]);
  const [tick, setTick] = useState(0);
  useEffect(() => {
    const id = setInterval(() => setTick((t) => t + 1), 3800);
    return () => clearInterval(id);
  }, []);

  return (
    <div className="relative flex flex-1 flex-col overflow-hidden bg-[#0d0b0a] text-white">
      <span className="ko-blob left-[-10%] top-[-20%] h-[55vh] w-[55vh]" style={{ background: 'var(--accent)' }} />
      <span className="ko-blob bottom-[-25%] right-[-5%] h-[50vh] w-[50vh] bg-orange-500" style={{ animationDelay: '-8s' }} />

      <header className="relative z-10 flex items-center justify-between px-10 pt-8">
        <button type="button" onClick={onBack} className="ko-glass flex items-center gap-2 rounded-full px-6 py-3 text-lg font-bold text-white/90 active:scale-95"><LuArrowLeft className="h-5 w-5" />Back</button>
        <p className="text-lg font-semibold uppercase tracking-[0.3em] text-white/50">{session.business.name}</p>
        <span className="w-28" />
      </header>

      <div className="relative z-10 flex flex-1 flex-col items-center justify-center px-10 pb-12">
        <p className="ko-fade-up text-lg font-bold uppercase tracking-[0.35em] text-[var(--accent)]">Step 1 of 3</p>
        <h1 className="ko-fade-up mt-2 text-center text-6xl font-black tracking-tight" style={{ animationDelay: '60ms' }}>How are you eating today?</h1>

        <div className={`mt-12 grid w-full max-w-6xl gap-8 ${orderTypes.length > 1 ? 'grid-cols-2' : 'max-w-xl grid-cols-1'}`}>
          {orderTypes.map((t, i) => {
            const T = TYPES[t];
            const I = T.icon;
            const deck = decks[i] || [];
            const hero = deck[(tick + i) % Math.max(1, deck.length)];
            const side = deck.length > 1 ? deck[(tick + i + 1) % deck.length] : null;
            return (
              <button
                type="button" key={t} onClick={() => onChoose(t)} style={{ animationDelay: `${150 + i * 140}ms` }}
                className="ko-pop group relative h-[56vh] min-h-[420px] overflow-hidden rounded-[2.5rem] text-left shadow-[0_40px_80px_-30px_rgba(0,0,0,0.9)] ring-1 ring-white/15 transition duration-300 hover:-translate-y-1 active:scale-[0.97]"
              >
                {/* Background dish, cross-fading with a slow zoom */}
                {hero && (
                  <div key={`${hero.id}-${tick}`} className="ko-xfade absolute inset-0" style={hero.imageUrl ? undefined : { background: foodGradient(hero.name) }}>
                    {hero.imageUrl
                      ? <img src={hero.imageUrl} alt="" className="ko-kenburns h-full w-full object-cover" />
                      : <span aria-hidden className="grid h-full w-full place-items-center text-[12rem] opacity-60">{foodEmoji(hero.name)}</span>}
                  </div>
                )}
                <span aria-hidden className="absolute inset-0 bg-gradient-to-t from-black via-black/55 to-black/10" />
                <span aria-hidden className={`absolute inset-0 bg-gradient-to-br ${T.tone} opacity-25 mix-blend-overlay`} />

                {/* Floating plate */}
                {side && <Dish product={side} className="ko-float absolute right-8 top-8 h-36 w-36" style={{ animationDelay: `${i * -2}s` }} />}

                {/* Shine on press / hover */}
                <span aria-hidden className="pointer-events-none absolute -inset-y-10 -left-1/2 w-1/3 rotate-12 bg-white/15 blur-xl transition-transform duration-700 group-hover:translate-x-[400%]" />

                <div className="absolute inset-x-0 bottom-0 p-9">
                  <span className={`grid h-20 w-20 place-items-center rounded-3xl bg-gradient-to-br ${T.tone} shadow-2xl transition duration-300 group-hover:scale-110`} style={{ boxShadow: `0 20px 50px -10px ${T.glow}` }}>
                    <I className="h-10 w-10 text-white" />
                  </span>
                  <p className="mt-5 text-5xl font-black tracking-tight">{T.label}</p>
                  <p className="mt-2 text-xl text-white/75">{T.hint}</p>
                  <span className="mt-6 inline-flex items-center gap-2 rounded-full bg-white px-6 py-3 text-lg font-black text-slate-900 shadow-lg transition group-hover:gap-4">
                    Choose<LuArrowRight className="h-5 w-5" />
                  </span>
                </div>
              </button>
            );
          })}
        </div>
      </div>
    </div>
  );
}
