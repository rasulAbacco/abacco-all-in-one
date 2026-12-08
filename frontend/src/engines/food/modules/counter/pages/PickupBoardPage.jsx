import { useEffect, useRef } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { useAuth } from '../../../../../shared/auth/AuthContext.jsx';
import { ErrorText, Spinner } from '../../../../../shared/ui/index.jsx';
import { Icon } from '../../../../../shared/ui/icons.jsx';
import { minutesSince } from '../../../../../shared/utils/format.js';
import { KDSLayout } from '../../../../../layouts/KDSLayout.jsx';
import { useCollected, usePickupBoard } from '../hooks/useCounter.js';

/** Short two-tone chime when a new number turns ready (Web Audio, no asset; silent until the screen was tapped once). */
function useReadyChime(ready) {
  const seen = useRef(null);
  useEffect(() => {
    if (!ready) return;
    const ids = new Set(ready.map((r) => r.orderId));
    if (seen.current && [...ids].some((id) => !seen.current.has(id))) {
      try {
        const Ctx = window.AudioContext || window.webkitAudioContext;
        const ctx = new Ctx(); const g = ctx.createGain(); g.connect(ctx.destination); g.gain.setValueAtTime(0.12, ctx.currentTime);
        [660, 990].forEach((f, i) => { const o = ctx.createOscillator(); o.frequency.value = f; o.connect(g); o.start(ctx.currentTime + i * 0.18); o.stop(ctx.currentTime + i * 0.18 + 0.16); });
        setTimeout(() => ctx.close(), 600);
      } catch { /* audio blocked: ignore */ }
    }
    seen.current = ids;
  }, [ready]);
}

const Num = ({ o, big }) => (
  <div className={`rounded-2xl px-4 py-3 text-center ${big ? 'bg-emerald-500 text-white shadow-lg shadow-emerald-500/30' : 'bg-white/10'}`}>
    <div className={`font-black tabular-nums leading-none ${big ? 'text-6xl' : 'text-4xl'}`}>{o.callNumber}</div>
    {o.name && <div className={`mt-1 truncate font-semibold ${big ? 'text-xl' : 'text-base text-slate-300'}`}>{o.name}</div>}
  </div>
);

/** Customer-facing TV: call numbers being made and ready to collect (first names only, nothing else). */
function CustomerDisplay({ board, businessName }) {
  return (
    <div className="flex h-screen flex-col bg-[#1c1410] text-white">
      <header className="flex items-center justify-between px-8 py-5">
        <h1 className="text-3xl font-bold tracking-tight">{businessName}</h1>
        <Link to="/pickup?view=staff" className="rounded-lg px-3 py-1.5 text-sm text-white/40 hover:bg-white/10 hover:text-white" aria-label="Staff view">Staff view</Link>
      </header>
      <div className="grid min-h-0 flex-1 grid-cols-1 gap-6 px-8 pb-8 md:grid-cols-[2fr_3fr]">
        <section aria-label="Preparing" className="flex min-h-0 flex-col rounded-3xl bg-white/5 p-6">
          <h2 className="mb-4 text-2xl font-bold uppercase tracking-widest text-amber-300">Preparing</h2>
          <div className="grid content-start gap-3 overflow-hidden sm:grid-cols-2 xl:grid-cols-3">{board.preparing.map((o) => <Num key={o.orderId} o={o} />)}</div>
          {!board.preparing.length && <p className="text-lg text-white/40">Nothing in the queue.</p>}
        </section>
        <section aria-label="Ready" className="flex min-h-0 flex-col rounded-3xl bg-emerald-500/10 p-6 ring-2 ring-emerald-400/40">
          <h2 className="mb-4 text-2xl font-bold uppercase tracking-widest text-emerald-300">Ready to collect</h2>
          <div className="grid content-start gap-4 overflow-hidden sm:grid-cols-2 xl:grid-cols-3">{board.ready.map((o) => <Num key={o.orderId} o={o} big />)}</div>
          {!board.ready.length && <p className="text-lg text-white/40">Your number shows here when your order is ready.</p>}
        </section>
      </div>
    </div>
  );
}

function StaffCard({ o, onCollect, busy }) {
  return (
    <article className={`rounded-xl border p-3 ${o.stage === 'ready' ? 'border-emerald-400 bg-emerald-50 dark:border-emerald-500/50 dark:bg-emerald-500/10' : 'border-slate-200 bg-white dark:border-slate-700 dark:bg-slate-800'}`} aria-label={`Call ${o.callNumber}`}>
      <header className="flex items-baseline justify-between gap-2">
        <h3 className="text-2xl font-black tabular-nums">#{o.callNumber}<span className="ml-2 text-base font-semibold">{o.name || ''}</span></h3>
        <span className="text-xs text-slate-500 dark:text-slate-400">{o.orderNumber} · {minutesSince(o.sentAt)} min</span>
      </header>
      <ul className="mt-1 text-sm">{o.items.map((i, k) => <li key={k}><b className="text-amber-600 dark:text-amber-300">{i.quantity}×</b> {i.name}{i.modifiers.length ? <span className="text-xs text-slate-500 dark:text-slate-400"> + {i.modifiers.join(', ')}</span> : null}</li>)}</ul>
      <div className="mt-2 flex items-center gap-2">
        {o.status !== 'PAID' && <span className="rounded bg-amber-500/20 px-1.5 py-0.5 text-[11px] font-semibold text-amber-800 dark:text-amber-200">Not paid</span>}
        {onCollect && <button type="button" disabled={busy} className="ml-auto rounded-lg bg-slate-900 px-3 py-1.5 text-sm font-semibold text-white hover:bg-slate-700 disabled:opacity-50 dark:bg-white dark:text-slate-900" onClick={() => onCollect(o)}>Collected</button>}
      </div>
    </article>
  );
}

/**
 * Pickup board (counter service). Default: the customer TV (Preparing / Ready to collect, with a chime when a number
 * turns ready). ?view=staff: the hand-off screen with items and a "Collected" button, which marks the order served.
 */
export function PickupBoardPage() {
  const { ent, can } = useAuth();
  const [params] = useSearchParams();
  const staff = params.get('view') === 'staff';
  const q = usePickupBoard();
  const collect = useCollected();
  const board = q.data || { preparing: [], ready: [], collected: [] };
  useReadyChime(q.data?.ready);
  if (!staff) {
    if (q.isLoading) return <div className="grid h-screen place-items-center bg-[#1c1410]"><Spinner /></div>;
    return <CustomerDisplay board={board} businessName={ent.businessName} />;
  }
  const canCollect = can('orders.order.create') || can('food.kds.update');
  const col = (title, rows, tone, withButton) => (
    <section className="min-h-[60vh] rounded-xl bg-slate-200/70 p-2 dark:bg-slate-950/40" aria-label={title}>
      <h2 className="mb-2 flex items-center gap-2 px-1 text-sm font-semibold"><span className={`h-2 w-2 rounded-full ${tone}`} />{title}<span className="rounded-full bg-white px-2 py-0.5 text-xs font-medium text-slate-600 dark:bg-slate-800 dark:text-slate-300">{rows.length}</span></h2>
      <div className="grid gap-2">{rows.map((o) => <StaffCard key={o.orderId} o={o} busy={collect.isPending} onCollect={withButton && canCollect ? (x) => collect.mutate(x.orderId) : null} />)}{!rows.length && <p className="px-1 py-6 text-center text-sm text-slate-500">None</p>}</div>
    </section>
  );
  return (
    <KDSLayout title="Pickup" actions={<>
      <Link className="inline-flex items-center gap-1 rounded-lg bg-slate-200 px-3 py-1.5 text-sm font-medium hover:bg-slate-300 dark:bg-slate-800 dark:hover:bg-slate-700" to="/pickup"><Icon name="eye" className="h-4 w-4" />Customer display</Link>
      <Link className="rounded-lg bg-slate-200 px-3 py-1.5 text-sm font-medium hover:bg-slate-300 dark:bg-slate-800 dark:hover:bg-slate-700" to="/kitchen">Barista screen</Link>
      <Link className="rounded-lg bg-slate-200 px-3 py-1.5 text-sm font-medium hover:bg-slate-300 dark:bg-slate-800 dark:hover:bg-slate-700" to="/pos">POS</Link>
    </>}>
      <ErrorText error={q.error || collect.error} />
      {q.isLoading ? <Spinner /> : (
        <div className="grid gap-3 md:grid-cols-3">
          {col('Preparing', board.preparing, 'bg-amber-400', false)}
          {col('Ready to collect', board.ready, 'bg-emerald-400', true)}
          {col('Collected', board.collected, 'bg-slate-400', false)}
        </div>
      )}
    </KDSLayout>
  );
}
