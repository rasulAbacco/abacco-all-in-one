import { Link } from 'react-router-dom';
import { ErrorText, Spinner } from '../../../../../shared/ui/index.jsx';
import { KDSLayout } from '../../../../../layouts/KDSLayout.jsx';
import { useFoodSettings } from '../../settings/hooks/useFoodSettings.js';
import { kitchenApi } from '../api/kitchen.api.js';
import { useExpo, useKitchenMutation, useTick } from '../hooks/useKitchen.js';
import { formatElapsed, timerTone, TONE_CLASSES } from '../utils/ticketTimer.js';

const DOT = { NEW: 'bg-slate-400', ACCEPTED: 'bg-blue-400', IN_PROGRESS: 'bg-amber-400', READY: 'bg-green-500' };

/** Expo (pass) screen: every open order with each station's state; serve the whole order when all is ready. */
export function ExpoPage() {
  const expo = useExpo();
  const drift = useTick(expo.dataUpdatedAt);
  const warn = useFoodSettings().data?.kds?.warnPercent ?? 75;
  const serve = useKitchenMutation(kitchenApi.serveOrder);
  const orders = [...(expo.data || [])].sort((a, b) => Number(b.allReady) - Number(a.allReady) || (b.priority === 'RUSH') - (a.priority === 'RUSH'));
  return (
    <KDSLayout title="Expo" actions={<Link className="rounded-lg bg-slate-200 px-3 py-1 text-sm hover:bg-slate-300 dark:bg-slate-800 dark:hover:bg-slate-700" to="/kitchen">Stations</Link>}>
      <ErrorText error={expo.error || serve.error} />
      {expo.isLoading ? <Spinner /> : (
        <div className="grid grid-cols-1 gap-3 md:grid-cols-2 xl:grid-cols-4">
          {orders.map((o) => {
            const target = Math.max(...o.tickets.map((t) => t.targetSeconds));
            const tone = timerTone(o.elapsedSeconds + drift, target, warn);
            return (
              <article key={o.orderId} className={`rounded-xl border-l-8 p-3 ${o.allReady ? 'border-green-500 bg-green-50 dark:bg-green-950/40' : TONE_CLASSES[tone]}`}>
                <header className="mb-2 flex justify-between">
                  <div><div className="text-lg font-bold">{o.tableName ? `Table ${o.tableName}` : o.orderType.replace('_', ' ')}</div><div className="text-xs text-slate-500 dark:text-slate-300">{o.orderNumber}{o.priority === 'RUSH' ? ' · RUSH' : ''}</div></div>
                  <div className="font-mono text-xl">{formatElapsed(o.elapsedSeconds + drift)}</div>
                </header>
                <ul className="space-y-2">
                  {o.tickets.map((t) => (
                    <li key={t.id} className="rounded-lg bg-slate-100 p-2 dark:bg-slate-800">
                      <div className="flex items-center justify-between text-sm"><span className="font-semibold">{t.stationName || 'Kitchen'}{t.course ? ` · C${t.course}` : ''}</span><span className="flex items-center gap-1 text-xs"><span className={`h-2.5 w-2.5 rounded-full ${DOT[t.status]}`} />{t.status.replace('_', ' ').toLowerCase()}</span></div>
                      <div className="text-sm text-slate-600 dark:text-slate-300">{t.items.filter((i) => i.status !== 'CANCELLED').map((i) => `${Number(i.quantity)}× ${i.name}${i.seat ? ` (S${i.seat})` : ''}`).join(', ')}</div>
                    </li>
                  ))}
                </ul>
                <button type="button" disabled={!o.tickets.some((t) => t.status === 'READY')} onClick={() => serve.mutate(o.orderId)}
                  className="mt-3 w-full rounded-lg bg-slate-900 px-3 py-2 font-semibold text-white disabled:opacity-40 dark:bg-white dark:text-slate-900">{o.allReady ? 'Serve order' : 'Serve ready items'}</button>
              </article>
            );
          })}
          {!orders.length && <p className="text-slate-500 dark:text-slate-400">No open kitchen orders.</p>}
        </div>
      )}
    </KDSLayout>
  );
}
