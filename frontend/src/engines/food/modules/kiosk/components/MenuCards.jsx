import { LuPlus } from 'react-icons/lu';
import { money } from '../../../../../shared/utils/format.js';
import { offersFor } from '../utils/cart.js';
import { ItemImage, OfferBadge } from './parts.jsx';

/** Menu tile. Sold-out items stay visible (greyed) so guests are not left wondering where they went. */
export function ProductCard({ product, offers, currency, onPick, layout = 'kiosk', index = 0 }) {
  const deal = offersFor(product, offers)[0];
  const from = product.variants.length ? Math.min(...product.variants.map((v) => v.priceCents)) : product.priceCents;
  const label = `${product.name}, ${product.soldOut ? 'sold out' : money(from, currency)}`;
  if (layout === 'row') {
    return (
      <button type="button" disabled={product.soldOut} onClick={() => onPick(product)} aria-label={label} className="flex w-full items-center gap-3 rounded-2xl bg-white p-2.5 text-left shadow-sm ring-1 ring-slate-100 active:scale-[0.99] disabled:opacity-50">
        <div className="min-w-0 flex-1">
          <p className="font-bold text-slate-900">{product.name}</p>
          {product.description && <p className="line-clamp-2 text-sm text-slate-500">{product.description}</p>}
          <p className="mt-1 flex flex-wrap items-center gap-1.5 text-sm font-bold text-slate-900">
            {product.variants.length ? 'from ' : ''}{money(from, currency)}
            {deal && <OfferBadge className="!px-2 !py-0.5 !text-[10px]">{deal.label}</OfferBadge>}
            {product.soldOut && <span className="text-xs font-semibold uppercase text-slate-500">Sold out</span>}
            {product.fewLeft && <span className="text-xs font-semibold text-amber-600">Only {product.fewLeft} left</span>}
          </p>
        </div>
        <ItemImage product={product} className="h-24 w-24 shrink-0 rounded-xl" />
      </button>
    );
  }
  return (
    <button type="button" disabled={product.soldOut} onClick={() => onPick(product)} aria-label={label} style={{ animationDelay: `${Math.min(index, 16) * 30}ms` }} className="ko-card ko-fade-up group relative flex flex-col overflow-hidden rounded-3xl bg-white p-2.5 text-left ring-1 ring-slate-900/5 transition duration-300 hover:-translate-y-0.5 hover:shadow-xl active:scale-[0.97] disabled:opacity-50 dark:bg-[#181b22] dark:ring-white/10">
      <div className="relative">
        <ItemImage product={product} className="aspect-[4/3] w-full rounded-2xl text-5xl" />
        {deal && <OfferBadge className="absolute left-2 top-2 !bg-gradient-to-r !from-rose-600 !to-orange-500 !px-2.5 !py-1 !text-[11px]">{deal.label}</OfferBadge>}
        {product.kind === 'BUNDLE' && !deal && <span className="absolute left-2 top-2 rounded-full bg-slate-900/80 px-2.5 py-1 text-[11px] font-bold uppercase tracking-wide text-white backdrop-blur">Combo</span>}
        {product.fewLeft && <span className="absolute bottom-2 left-2 rounded-full bg-amber-400 px-2 py-0.5 text-[11px] font-bold text-amber-950">Only {product.fewLeft} left</span>}
        {product.soldOut && <span className="absolute inset-0 grid place-items-center rounded-2xl bg-white/60 backdrop-blur-[2px] dark:bg-black/50"><span className="rounded-full bg-slate-900/85 px-3 py-1 text-xs font-bold uppercase tracking-wide text-white">Sold out</span></span>}
      </div>
      <div className="flex flex-1 flex-col px-1.5 pb-1 pt-2.5">
        <span className="line-clamp-2 text-base font-bold leading-snug text-slate-900 dark:text-slate-100">{product.name}</span>
        {product.kind === 'BUNDLE' && product.includes.length > 0 && <span className="mt-0.5 line-clamp-1 text-xs text-slate-500 dark:text-slate-400">{product.includes.map((i) => i.name).join(' + ')}</span>}
        {product.kind !== 'BUNDLE' && product.description && <span className="mt-0.5 line-clamp-1 text-xs text-slate-500 dark:text-slate-400">{product.description}</span>}
        <span className="mt-auto flex items-center justify-between gap-2 pt-2">
          <span className="text-lg font-black tabular-nums text-slate-900 dark:text-white">{product.variants.length ? <small className="mr-1 text-[11px] font-semibold text-slate-500 dark:text-slate-400">from</small> : null}{money(from, currency)}</span>
          {!product.soldOut && <span aria-hidden className="grid h-9 w-9 shrink-0 place-items-center rounded-full bg-[var(--accent)] text-white shadow-md transition group-active:rotate-90"><LuPlus className="h-5 w-5" /></span>}
        </span>
      </div>
    </button>
  );
}

/** Offer banners: one card per live promotion with the items it covers (tap one to order it). */
export function OfferCards({ offers, products, currency, onPick, layout = 'kiosk' }) {
  const cards = offers.map((o) => ({ ...o, items: products.filter((p) => o.productIds.includes(p.id) || (p.categoryId && o.categoryIds.includes(p.categoryId))).slice(0, 4) })).filter((o) => o.items.length);
  if (!cards.length) return null;
  return (
    <div className={layout === 'kiosk' ? 'grid grid-cols-1 gap-4 lg:grid-cols-2 2xl:grid-cols-3' : 'flex snap-x gap-3 overflow-x-auto pb-1'}>
      {cards.map((o) => (
        <div key={o.id} className={`relative shrink-0 snap-start overflow-hidden rounded-[1.75rem] bg-gradient-to-br from-rose-600 via-orange-500 to-amber-400 p-5 text-white shadow-[0_20px_40px_-15px_rgba(225,29,72,0.6)] ${layout === 'kiosk' ? 'ko-fade-up' : 'w-[85%]'}`}>
          {layout === 'kiosk' && o.items.some((p) => p.imageUrl) && (
            <img aria-hidden src={o.items.find((p) => p.imageUrl).imageUrl} alt="" loading="lazy" className="ko-float pointer-events-none absolute -right-8 -top-6 h-36 w-36 rounded-full object-cover opacity-90 shadow-2xl ring-8 ring-white/20" />
          )}
          <p className="relative text-xs font-bold uppercase tracking-widest text-white/80">Deal</p>
          <p className={`relative max-w-[75%] ${layout === 'kiosk' ? 'text-3xl' : 'text-2xl'} font-black leading-tight`}>{o.label}</p>
          <p className="relative text-sm text-white/90">{o.name}{o.endsAt ? ` · until ${new Date(o.endsAt).toLocaleDateString([], { month: 'short', day: 'numeric' })}` : ''}</p>
          <div className="relative mt-3 flex flex-wrap gap-2">
            {o.items.map((p) => (
              <button type="button" key={p.id} disabled={p.soldOut} onClick={() => onPick(p)} className="rounded-full bg-white px-3 py-1.5 text-sm font-bold text-rose-700 shadow active:scale-95 disabled:opacity-50">
                {p.name} · {money(p.priceCents, currency)}
              </button>
            ))}
          </div>
        </div>
      ))}
    </div>
  );
}
