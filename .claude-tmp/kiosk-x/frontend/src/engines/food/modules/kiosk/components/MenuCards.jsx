import { money } from '../../../../../shared/utils/format.js';
import { offersFor } from '../utils/cart.js';
import { ItemImage, OfferBadge } from './parts.jsx';

/** Menu tile. Sold-out items stay visible (greyed) so guests are not left wondering where they went. */
export function ProductCard({ product, offers, currency, onPick, layout = 'kiosk' }) {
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
    <button type="button" disabled={product.soldOut} onClick={() => onPick(product)} aria-label={label} className="group relative flex flex-col overflow-hidden rounded-3xl bg-white text-left shadow-md ring-1 ring-slate-100 transition active:scale-[0.98] disabled:opacity-50">
      <ItemImage product={product} className="h-40 w-full xl:h-48" />
      {deal && <OfferBadge className="absolute left-3 top-3">{deal.label}</OfferBadge>}
      {product.soldOut && <span className="absolute inset-x-0 top-16 mx-auto w-max rounded-full bg-slate-900/80 px-4 py-1.5 text-sm font-bold uppercase text-white">Sold out</span>}
      <div className="flex flex-1 flex-col p-4">
        <span className="text-lg font-bold leading-tight text-slate-900">{product.name}</span>
        {product.kind === 'BUNDLE' && product.includes.length > 0 && <span className="mt-1 line-clamp-2 text-sm text-slate-500">{product.includes.map((i) => i.name).join(' + ')}</span>}
        {product.kind !== 'BUNDLE' && product.description && <span className="mt-1 line-clamp-2 text-sm text-slate-500">{product.description}</span>}
        <span className="mt-auto flex items-baseline justify-between pt-3">
          <span className="text-xl font-black text-slate-900">{product.variants.length ? <small className="mr-1 text-xs font-semibold text-slate-500">from</small> : null}{money(from, currency)}</span>
          {product.fewLeft && <span className="text-xs font-semibold text-amber-600">Only {product.fewLeft} left</span>}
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
    <div className={layout === 'kiosk' ? 'grid grid-cols-1 gap-4 lg:grid-cols-2' : 'flex snap-x gap-3 overflow-x-auto pb-1'}>
      {cards.map((o) => (
        <div key={o.id} className={`relative shrink-0 snap-start overflow-hidden rounded-3xl bg-gradient-to-br from-rose-600 to-orange-500 p-5 text-white shadow-lg ${layout === 'kiosk' ? '' : 'w-[85%]'}`}>
          <p className="text-xs font-bold uppercase tracking-widest text-white/80">Deal</p>
          <p className={`${layout === 'kiosk' ? 'text-3xl' : 'text-2xl'} font-black leading-tight`}>{o.label}</p>
          <p className="text-sm text-white/90">{o.name}{o.endsAt ? ` · until ${new Date(o.endsAt).toLocaleDateString([], { month: 'short', day: 'numeric' })}` : ''}</p>
          <div className="mt-3 flex flex-wrap gap-2">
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
