/** One order number on the customer screen. `ready` tiles are large and in the brand colour; `lead` = newest call. */
export function NumberTile({ o, ready, lead }) {
  if (!ready) {
    return (
      <div className="pickup-in rounded-2xl bg-white/[0.07] px-3 py-3 text-center ring-1 ring-white/10" aria-label={`Order ${o.callNumber} preparing`}>
        <div className="text-5xl font-black tabular-nums leading-none text-white/90">{o.callNumber}</div>
        {o.name && <div className="mt-1 truncate text-base font-medium text-white/50">{o.name}</div>}
      </div>
    );
  }
  return (
    <div className={`pickup-pop rounded-3xl px-4 py-4 text-center text-white shadow-xl ${lead ? 'pickup-glow ring-4 ring-white/80' : 'ring-1 ring-white/20'}`} style={{ background: 'var(--pickup-brand)' }} aria-label={`Order ${o.callNumber} ready`}>
      <div className={`font-black tabular-nums leading-none ${lead ? 'text-8xl' : 'text-7xl'}`}>{o.callNumber}</div>
      {o.name && <div className="mt-2 truncate text-2xl font-semibold text-white/90">{o.name}</div>}
    </div>
  );
}
