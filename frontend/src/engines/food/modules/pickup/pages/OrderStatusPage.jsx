import { useEffect, useMemo, useState } from 'react';
import { Navigate, useSearchParams } from 'react-router-dom';
import { useAuth } from '../../../../../shared/auth/AuthContext.jsx';
import { Spinner } from '../../../../../shared/ui/index.jsx';
import { Icon } from '../../../../../shared/ui/icons.jsx';
import { PickupLayout } from '../../../../../layouts/PickupLayout.jsx';
import { useCallouts, usePickupBoard, useSound } from '../hooks/usePickup.js';
import { customerColumns } from '../utils/pickup.rules.js';
import { NumberTile } from '../components/NumberTile.jsx';
import { CallBanner } from '../components/CallBanner.jsx';

/** Re-renders every 30 s so ready numbers past the time-out drop off without a refetch. */
function useNow(ms = 30_000) {
  const [now, setNow] = useState(Date.now());
  useEffect(() => { const t = setInterval(() => setNow(Date.now()), ms); return () => clearInterval(t); }, [ms]);
  return now;
}

/**
 * Customer order-status screen (TV at the pickup counter), like the screens in fast-food chains: order numbers
 * under "Preparing" move to "Ready — please collect" when the kitchen bumps them (KDS over Socket.IO, polled as a
 * fallback). Each new ready number is called out: a big banner, a chime and the number spoken. First names only.
 */
export function OrderStatusPage() {
  const [params] = useSearchParams();
  if (params.get('view') === 'staff') return <Navigate to="/pickup/counter" replace />; // old Coffee shop link
  return <CustomerScreen />;
}

function CustomerScreen() {
  const { ent } = useAuth();
  const q = usePickupBoard();
  const sound = useSound();
  const now = useNow();
  const settings = q.data?.settings;
  const cols = useMemo(() => customerColumns(q.data, { clearReadyAfterMinutes: settings?.clearReadyAfterMinutes, now }), [q.data, settings, now]);
  const call = useCallouts(q.data ? cols.ready : null, settings, sound);
  const brand = ent?.typeConfig?.theme?.primary || '#16a34a';
  return (
    <PickupLayout businessName={ent?.businessName} headline={settings?.headline} brand={brand} sound={sound} overlay={<>
      {sound.on && !sound.unlocked && (
        <button type="button" onClick={sound.unlock} className="absolute bottom-20 left-1/2 z-20 -translate-x-1/2 rounded-full bg-white/10 px-5 py-2 text-sm font-medium text-white/70 ring-1 ring-white/20 hover:bg-white/20">
          <Icon name="volume" className="mr-2 inline h-4 w-4" />Tap anywhere to turn on the chime and voice
        </button>
      )}
      <CallBanner call={call} />
    </>}>
      {q.isLoading ? <div className="grid h-full place-items-center"><Spinner /></div> : (
        <div className="grid h-full min-h-0 grid-cols-1 gap-6 md:grid-cols-[2fr_3fr]">
          <section aria-label="Preparing" className="flex min-h-0 flex-col rounded-[2rem] bg-white/[0.04] p-6 ring-1 ring-white/10">
            <h2 className="mb-5 flex items-center gap-3 text-3xl font-extrabold uppercase tracking-widest text-amber-300">
              <span className="h-4 w-4 animate-pulse rounded-full bg-amber-400" />Preparing
              <span className="ml-auto rounded-full bg-white/10 px-3 py-0.5 text-xl text-white/70">{cols.preparing.length}</span>
            </h2>
            <div className="grid content-start gap-3 overflow-hidden" style={{ gridTemplateColumns: 'repeat(auto-fill, minmax(8.5rem, 1fr))' }}>
              {cols.preparing.map((o) => <NumberTile key={o.orderId} o={o} />)}
            </div>
            {!cols.preparing.length && <p className="m-auto text-center text-2xl text-white/40">Nothing in the kitchen right now.</p>}
          </section>
          <section aria-label="Ready to collect" className="flex min-h-0 flex-col rounded-[2rem] p-6 ring-2" style={{ background: 'color-mix(in srgb, var(--pickup-brand) 14%, transparent)', '--tw-ring-color': 'color-mix(in srgb, var(--pickup-brand) 55%, transparent)' }}>
            <h2 className="mb-5 flex items-center gap-3 text-3xl font-extrabold uppercase tracking-widest text-white">
              <Icon name="packageCheck" className="h-9 w-9" />Ready · please collect
              <span className="ml-auto rounded-full bg-white/15 px-3 py-0.5 text-xl">{cols.ready.length}</span>
            </h2>
            <div className="-m-3 grid content-start gap-4 overflow-hidden p-3" style={{ gridTemplateColumns: 'repeat(auto-fill, minmax(12rem, 1fr))' }}>
              {cols.ready.map((o, i) => <NumberTile key={o.orderId} o={o} ready lead={i === 0} />)}
            </div>
            {!cols.ready.length && <p className="m-auto max-w-md text-center text-2xl text-white/50">Your number shows here when your order is ready.</p>}
          </section>
        </div>
      )}
    </PickupLayout>
  );
}
