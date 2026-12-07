import { useCallback, useEffect, useRef, useState } from 'react';
import { LuCheck, LuCreditCard, LuRotateCcw, LuSmartphone, LuStore, LuTriangleAlert, LuWifi } from 'react-icons/lu';
import { money } from '../../../../../shared/utils/format.js';
import { selfOrderApi } from '../api/selfOrder.api.js';

const POLL_MS = 2000;
const GIVE_UP_SECONDS = { card: 120, phone: 300 };

/**
 * "Tap, insert or swipe your card": the reader next to the kiosk shows the amount (Stripe Terminal). The kiosk never
 * touches card data; it asks the server, which asks Stripe, whether the payment went through.
 * Declined → try again or pay at the counter. Left alone for two minutes → counter (or start over if the counter
 * option is off), so the kiosk never stays stuck on this screen.
 */
export function KioskPayment({ credential, placed, currency, canCounter, method = 'card', onPaid, onCounter, onAbandon }) {
  const [state, setState] = useState({ phase: 'starting' });
  const [busy, setBusy] = useState(false);
  const started = useRef(false);
  const startedAt = useRef(Date.now());

  const start = useCallback(async () => {
    setState({ phase: 'starting' });
    startedAt.current = Date.now();
    try {
      const r = await selfOrderApi.startPayment(credential, placed.id, placed.statusToken, method);
      setState({ phase: 'waiting', testMode: r.testMode, amountCents: r.amountCents, provider: r.provider, qrSvg: r.qrSvg, upiId: r.upiId, payee: r.payee });
    } catch (err) {
      setState({ phase: 'error', message: err.message });
    }
  }, [credential, placed, method]);

  useEffect(() => {
    if (started.current) return;
    started.current = true;
    start();
  }, [start]);

  const toCounter = useCallback(async () => {
    setBusy(true);
    try {
      const r = await selfOrderApi.cancelPayment(credential, placed.id, placed.statusToken, true);
      if (r.status === 'paid') onPaid(r.order); else onCounter(r);
    } catch (err) { setState({ phase: 'error', message: err.message }); } finally { setBusy(false); }
  }, [credential, placed, onPaid, onCounter]);

  // Poll while the reader / phone payment is pending (UPI has no gateway: the guest taps "I've paid").
  const upi = state.provider === 'upi';
  useEffect(() => {
    if (state.phase !== 'waiting') return undefined;
    let stop = false;
    const id = setInterval(async () => {
      if ((Date.now() - startedAt.current) / 1000 > GIVE_UP_SECONDS[method]) {
        clearInterval(id);
        if (canCounter) toCounter();
        else { await selfOrderApi.cancelPayment(credential, placed.id, placed.statusToken, false).catch(() => {}); onAbandon(); }
        return;
      }
      if (upi) return;
      try {
        const r = await selfOrderApi.paymentStatus(credential, placed.id, placed.statusToken);
        if (stop) return;
        if (r.status === 'paid') { clearInterval(id); onPaid(r.order); } else if (r.status === 'declined' || r.status === 'cancelled') { clearInterval(id); setState({ phase: 'declined', message: r.message }); }
      } catch { /* network blip: keep polling */ }
    }, POLL_MS);
    return () => { stop = true; clearInterval(id); };
  }, [state.phase, upi, method, credential, placed, canCounter, toCounter, onPaid, onAbandon]);

  const simulate = async () => {
    setBusy(true);
    try {
      const r = await selfOrderApi.simulateTap(credential, placed.id, placed.statusToken);
      if (r.status === 'paid') onPaid(r.order);
    } catch (err) { setState({ phase: 'error', message: err.message }); } finally { setBusy(false); }
  };

  const claim = async () => {
    setBusy(true);
    try { onCounter(await selfOrderApi.claimUpi(credential, placed.id, placed.statusToken)); } catch (err) { setState({ phase: 'error', message: err.message }); } finally { setBusy(false); }
  };

  const amount = money(state.amountCents ?? placed.totalCents, currency);
  const failed = state.phase === 'declined' || state.phase === 'error';

  return (
    <div className="relative flex flex-1 flex-col items-center justify-center overflow-hidden bg-[#0d0b0a] p-10 text-center text-white">
      <span className="ko-blob left-[-10%] top-[-20%] h-[55vh] w-[55vh]" style={{ background: 'var(--accent)' }} />
      <span className="ko-blob bottom-[-25%] right-[-5%] h-[50vh] w-[50vh] bg-indigo-600" style={{ animationDelay: '-8s' }} />

      <div className="relative z-10 flex flex-col items-center">
        <p className="ko-fade-up text-xl font-semibold uppercase tracking-[0.3em] text-white/60">Order {placed.displayNumber}</p>
        <p className="ko-fade-up mt-2 text-8xl font-black tabular-nums" style={{ animationDelay: '60ms' }}>{amount}</p>

        {!failed && method === 'phone' && (
          <>
            <div className="relative my-10 flex items-center gap-12">
              <div className="ko-pop relative rounded-[2rem] bg-white p-5 shadow-[0_30px_80px_-20px_rgba(0,0,0,0.9)]">
                {state.qrSvg
                  // SVG made by the server's QR encoder from a payment URL (no user markup).
                  ? <div className="h-72 w-72 [&>svg]:h-full [&>svg]:w-full" role="img" aria-label="Payment QR code" dangerouslySetInnerHTML={{ __html: state.qrSvg }} />
                  : <div className="grid h-72 w-72 place-items-center"><span className="h-12 w-12 animate-spin rounded-full border-4 border-slate-200 border-t-[var(--accent)]" /></div>}
                <span aria-hidden className="ko-scanline pointer-events-none absolute inset-x-5 top-5 h-1 rounded-full bg-[var(--accent)]/70 shadow-[0_0_18px_var(--accent)]" />
              </div>
              <div className="max-w-sm text-left">
                <span className="ko-float grid h-20 w-20 place-items-center rounded-3xl bg-gradient-to-br from-indigo-500 to-sky-500 shadow-2xl"><LuSmartphone className="h-10 w-10" /></span>
                <ol className="mt-6 space-y-3 text-xl text-white/80">
                  <li><b className="text-white">1.</b> Open {upi ? 'GPay, PhonePe, Paytm or any UPI app' : 'your phone camera'}</li>
                  <li><b className="text-white">2.</b> Scan the code</li>
                  <li><b className="text-white">3.</b> {upi ? `Pay ${amount} to ${state.payee || state.upiId}` : 'Pay with Apple Pay, Google Pay or a card'}</li>
                </ol>
                {upi && state.upiId && <p className="mt-4 font-mono text-base text-white/50">{state.upiId}</p>}
              </div>
            </div>
            <h1 className="text-5xl font-black" aria-live="polite">{state.phase === 'starting' ? 'Making your payment code…' : 'Scan to pay with your phone'}</h1>
            <p className="mt-3 text-2xl text-white/70">{upi ? 'When your app says “paid”, tap the button below.' : 'This screen updates by itself once you have paid.'}</p>
          </>
        )}

        {!failed && method !== 'phone' && (
          <>
            <div className="relative my-14 grid h-64 w-64 place-items-center" aria-hidden>
              <span className="ko-ring" /><span className="ko-ring" /><span className="ko-ring" />
              <div className="ko-glass grid h-44 w-44 place-items-center rounded-full"><LuWifi className="h-20 w-20 rotate-90 text-white" /></div>
              <div className="ko-card-tap absolute right-[-30px] top-[30px] flex h-24 w-36 flex-col justify-between rounded-2xl bg-gradient-to-br from-white to-slate-300 p-3 shadow-2xl">
                <span className="h-5 w-7 rounded bg-amber-400/90" />
                <span className="self-end text-xs font-black tracking-widest text-slate-700">•••• 4242</span>
              </div>
            </div>
            <h1 className="text-5xl font-black" aria-live="polite">{state.phase === 'starting' ? 'Getting the card reader ready…' : 'Tap, insert or swipe your card'}</h1>
            <p className="mt-3 text-2xl text-white/70">Use the card reader next to this screen.</p>
          </>
        )}

        {failed && (
          <div className="ko-shake my-12 flex flex-col items-center">
            <div className="grid h-36 w-36 place-items-center rounded-full bg-rose-500/20 ring-4 ring-rose-500/40"><LuTriangleAlert className="h-16 w-16 text-rose-400" /></div>
            <h1 className="mt-8 text-5xl font-black" role="alert">{state.phase === 'declined' ? 'Payment didn’t go through' : method === 'phone' ? 'We couldn’t make the payment code' : 'We couldn’t reach the card reader'}</h1>
            <p className="mt-3 max-w-2xl text-2xl text-white/70">{state.message || 'Please try again.'}</p>
          </div>
        )}

        <div className="mt-10 flex flex-wrap justify-center gap-4">
          {failed && (
            <button type="button" onClick={start} className="inline-flex items-center gap-3 rounded-full bg-[var(--accent)] px-10 py-5 text-2xl font-black text-white shadow-xl active:scale-95">
              <LuRotateCcw className="h-7 w-7" />Try again
            </button>
          )}
          {state.phase === 'waiting' && upi && (
            <button type="button" disabled={busy} onClick={claim} className="inline-flex items-center gap-3 rounded-full bg-[var(--accent)] px-10 py-5 text-2xl font-black text-white shadow-xl active:scale-95 disabled:opacity-50">
              <LuCheck className="h-7 w-7" />I&apos;ve paid
            </button>
          )}
          {state.phase === 'waiting' && state.testMode && (
            <button type="button" disabled={busy} onClick={simulate} className="inline-flex items-center gap-3 rounded-full border-2 border-dashed border-amber-300/70 px-8 py-4 text-xl font-bold text-amber-200 active:scale-95 disabled:opacity-50">
              <LuCreditCard className="h-6 w-6" />{method === 'phone' ? 'Test mode: simulate the phone payment' : 'Test mode: simulate a card tap'}
            </button>
          )}
          {canCounter && (
            <button type="button" disabled={busy} onClick={toCounter} className="ko-glass inline-flex items-center gap-3 rounded-full px-10 py-5 text-2xl font-bold text-white active:scale-95 disabled:opacity-50">
              <LuStore className="h-7 w-7" />Pay at the counter instead
            </button>
          )}
        </div>
        {!canCounter && failed && <p className="mt-6 text-lg text-white/60">Need help? Please ask a member of staff.</p>}
      </div>
    </div>
  );
}
