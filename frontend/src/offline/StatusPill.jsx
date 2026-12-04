import { useEffect, useState } from 'react';
import { flushOutbox, onOutboxChange, pendingCount } from './outbox.js';
import { session } from '../shared/api/client.js';

/** Online/offline indicator with pending offline sales; flushes automatically when the connection returns. */
export function StatusPill() {
  const [online, setOnline] = useState(navigator.onLine);
  const [pending, setPending] = useState(0);
  const bid = session.getBusiness();
  useEffect(() => {
    if (!bid) return undefined;
    // Opening the app online with sales still queued: send them now rather than at the next 30 s tick.
    pendingCount(bid).then((n) => { setPending(n); if (n && navigator.onLine) flushOutbox(bid).catch(() => {}); });
    const off = onOutboxChange(setPending);
    const up = () => { setOnline(true); flushOutbox(bid).catch(() => {}); };
    const down = () => setOnline(false);
    window.addEventListener('online', up); window.addEventListener('offline', down);
    const timer = setInterval(() => { if (navigator.onLine) flushOutbox(bid).catch(() => {}); }, 30000);
    return () => { off(); window.removeEventListener('online', up); window.removeEventListener('offline', down); clearInterval(timer); };
  }, [bid]);
  const tone = !online ? 'bg-red-100 dark:bg-red-500/15 text-red-800 dark:text-red-300' : pending ? 'bg-amber-100 dark:bg-amber-500/15 text-amber-800 dark:text-amber-300' : 'bg-green-100 dark:bg-green-500/15 text-green-800 dark:text-green-300';
  return (
    <span className={`inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 text-xs font-medium ${tone}`} title="Connection and offline queue">
      <span className={`h-2 w-2 rounded-full ${online ? (pending ? 'bg-amber-500' : 'bg-green-500') : 'bg-red-500'}`} />
      {online ? (pending ? `Syncing ${pending}` : 'Online') : `Offline${pending ? ` · ${pending} queued` : ''}`}
    </span>
  );
}
