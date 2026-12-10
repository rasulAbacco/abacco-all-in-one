/** Full-screen call-out while a number is being called (chime + voice): "Order 42 · Ana — please collect". */
export function CallBanner({ call }) {
  if (!call) return null;
  return (
    <div className="absolute inset-0 z-30 grid place-items-center bg-black/75 backdrop-blur-sm" role="alert" aria-live="assertive" data-testid="pickup-callout">
      <div className="pickup-pop flex flex-col items-center rounded-[3rem] px-24 py-14 text-center text-white shadow-2xl pickup-glow" style={{ background: 'var(--pickup-brand)' }}>
        <div className="text-3xl font-bold uppercase tracking-[0.3em] text-white/80">Order</div>
        <div className="text-[min(34vh,22rem)] font-black leading-none tabular-nums">{call.callNumber}</div>
        {call.name && <div className="mt-2 text-5xl font-bold">{call.name}</div>}
        <div className="mt-6 rounded-full bg-white/20 px-8 py-3 text-3xl font-semibold">Please collect your order</div>
      </div>
    </div>
  );
}
