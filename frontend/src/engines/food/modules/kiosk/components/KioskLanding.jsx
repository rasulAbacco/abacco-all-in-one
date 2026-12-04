import { useEffect, useMemo, useState } from 'react';
import { LuHand, LuSparkles } from 'react-icons/lu';
import { money } from '../../../../../shared/utils/format.js';
import { foodEmoji, foodGradient } from '../utils/foodArt.js';

const COLUMNS = 3;
const PER_COLUMN = 5;

function Tile({ product, currency }) {
  return (
    <div className="ko-tile w-full" style={product.imageUrl ? undefined : { background: foodGradient(product.name) }}>
      {product.imageUrl
        ? <img src={product.imageUrl} alt="" loading="eager" />
        : <span aria-hidden className="grid h-full w-full place-items-center text-[5.5rem] drop-shadow-xl">{foodEmoji(product.name)}</span>}
      <div className="absolute inset-x-0 bottom-0 bg-gradient-to-t from-black/80 via-black/30 to-transparent px-4 pb-4 pt-12">
        <p className="truncate text-lg font-bold text-white">{product.name}</p>
        <p className="text-base font-semibold text-white/80">{money(product.priceCents, currency)}</p>
      </div>
    </div>
  );
}

/**
 * Attract screen: drifting colour, endless columns of dishes from the menu (photos where the menu has them, warm
 * gradients with an emoji where not), a floating hero dish that changes every few seconds and a deals ticker.
 * The whole screen is one big button: touching anywhere starts an order.
 */
export function KioskLanding({ session, menu, currency, onStart }) {
  const pool = useMemo(() => {
    const seen = new Set();
    const ordered = [...menu.featured, ...menu.combos, ...menu.offerProducts, ...menu.products].filter((p) => !p.soldOut && !seen.has(p.id) && seen.add(p.id));
    // Photos first so the busiest part of the screen looks like food.
    return [...ordered.filter((p) => p.imageUrl), ...ordered.filter((p) => !p.imageUrl)];
  }, [menu]);
  const columns = useMemo(() => {
    if (!pool.length) return [];
    return Array.from({ length: COLUMNS }, (_, c) => Array.from({ length: PER_COLUMN }, (__, i) => pool[(c * PER_COLUMN + i * 2 + c) % pool.length]));
  }, [pool]);
  const heroes = useMemo(() => (pool.filter((p) => p.imageUrl).length ? pool.filter((p) => p.imageUrl) : pool).slice(0, 8), [pool]);
  const [hero, setHero] = useState(0);
  useEffect(() => {
    if (heroes.length < 2) return undefined;
    const id = setInterval(() => setHero((h) => (h + 1) % heroes.length), 4200);
    return () => clearInterval(id);
  }, [heroes.length]);
  const featured = heroes[hero];
  const ticker = useMemo(() => {
    const items = [
      ...menu.offers.map((o) => `🔥 ${o.label} · ${o.name}`),
      ...menu.combos.slice(0, 4).map((p) => `${foodEmoji(p.name)} ${p.name} combo · ${money(p.priceCents, currency)}`),
      ...menu.featured.slice(0, 6).map((p) => `⭐ ${p.name} · ${money(p.priceCents, currency)}`),
    ];
    return items.length ? items : [`${foodEmoji()} Fresh from our kitchen`];
  }, [menu, currency]);

  return (
    <button type="button" onClick={onStart} aria-label="Touch to start your order" className="relative flex h-full w-full flex-1 overflow-hidden bg-[#0d0b0a] text-left text-white">
      {/* Drifting colour */}
      <span className="ko-blob left-[-10%] top-[-15%] h-[60vh] w-[60vh]" style={{ background: 'var(--accent)' }} />
      <span className="ko-blob bottom-[-20%] left-[20%] h-[55vh] w-[55vh] bg-orange-500" style={{ animationDelay: '-6s' }} />
      <span className="ko-blob right-[-10%] top-[10%] h-[50vh] w-[50vh] bg-pink-600" style={{ animationDelay: '-12s' }} />

      {/* Endless food columns (right half) */}
      {columns.length > 0 && (
        <div aria-hidden className="pointer-events-none absolute inset-y-[-12%] right-[-4%] flex w-[58%] rotate-[-7deg] gap-5">
          {columns.map((col, i) => (
            <div key={i} className="relative flex-1 overflow-hidden">
              <div className={`ko-col ${i % 2 ? 'ko-col-down' : 'ko-col-up'}`} style={{ '--ko-speed': `${38 + i * 9}s` }}>
                {[...col, ...col].map((p, k) => <Tile key={`${p.id}-${k}`} product={p} currency={currency} />)}
              </div>
            </div>
          ))}
        </div>
      )}
      <div aria-hidden className="pointer-events-none absolute inset-0 bg-gradient-to-r from-[#0d0b0a] via-[#0d0b0a]/85 to-[#0d0b0a]/10" />
      <div aria-hidden className="pointer-events-none absolute inset-x-0 bottom-0 h-48 bg-gradient-to-t from-[#0d0b0a] to-transparent" />

      {/* Copy + hero dish */}
      <div className="relative z-10 flex h-full w-full flex-col justify-center px-[6vw] pb-28">
        <span className="ko-fade-up ko-glass inline-flex w-max items-center gap-2 rounded-full px-5 py-2 text-lg font-semibold tracking-wide text-white/90">
          <LuSparkles className="h-5 w-5 text-[var(--accent)]" />{session.business.name}
        </span>
        <h1 className="ko-fade-up mt-6 max-w-[48vw] bg-gradient-to-br from-white via-white to-white/60 bg-clip-text text-[clamp(3.5rem,7vw,7.5rem)] font-black leading-[0.95] tracking-tight text-transparent" style={{ animationDelay: '80ms' }}>
          {session.branding.welcomeTitle}
        </h1>
        {session.branding.welcomeSubtitle && <p className="ko-fade-up mt-5 max-w-[42vw] text-2xl text-white/75" style={{ animationDelay: '160ms' }}>{session.branding.welcomeSubtitle}</p>}

        {featured && (
          <div className="ko-fade-up mt-10 flex items-center gap-6" style={{ animationDelay: '240ms' }}>
            <div className="relative h-44 w-44 shrink-0">
              <span aria-hidden className="ko-spin-slow absolute inset-[-14px] rounded-full border-2 border-dashed border-white/25" />
              <div key={featured.id} className="ko-hero-img ko-float h-full w-full overflow-hidden rounded-full shadow-[0_30px_60px_-15px_rgba(0,0,0,0.8)] ring-4 ring-white/15" style={featured.imageUrl ? undefined : { background: foodGradient(featured.name) }}>
                {featured.imageUrl
                  ? <img src={featured.imageUrl} alt="" className="h-full w-full object-cover" />
                  : <span aria-hidden className="grid h-full w-full place-items-center text-7xl">{foodEmoji(featured.name)}</span>}
              </div>
            </div>
            <div key={`t-${featured.id}`} className="ko-fade-up ko-glass rounded-3xl px-6 py-4">
              <p className="text-sm font-bold uppercase tracking-[0.25em] text-white/60">Today&apos;s pick</p>
              <p className="mt-1 max-w-[22vw] truncate text-3xl font-black">{featured.name}</p>
              <p className="text-2xl font-bold text-[var(--accent)]">{money(featured.priceCents, currency)}</p>
            </div>
          </div>
        )}

        <span className="ko-cta mt-12 inline-flex w-max items-center gap-4 rounded-full bg-[var(--accent)] px-12 py-6 text-3xl font-black text-white shadow-2xl">
          <LuHand className="h-9 w-9" />Touch to order
        </span>
      </div>

      {/* Deals ticker */}
      <div aria-hidden className="ko-glass absolute inset-x-0 bottom-0 z-10 overflow-hidden border-x-0 border-b-0 py-5">
        <div className="ko-marquee">
          {[0, 1].map((dup) => (
            <div key={dup} className="flex shrink-0 items-center">
              {Array.from({ length: Math.max(1, Math.ceil(8 / ticker.length)) }).flatMap((_, r) => ticker.map((t, i) => (
                <span key={`${dup}-${r}-${i}`} className="mx-8 whitespace-nowrap text-2xl font-bold text-white/90">{t}<span className="ml-16 text-white/30">•</span></span>
              )))}
            </div>
          ))}
        </div>
      </div>
    </button>
  );
}
