import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { Icon } from '../shared/ui/icons.jsx';
import './pickup.css';

function Clock() {
  const [now, setNow] = useState(() => new Date());
  useEffect(() => { const t = setInterval(() => setNow(new Date()), 15_000); return () => clearInterval(t); }, []);
  return <time className="tabular-nums" dateTime={now.toISOString()}>{now.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}</time>;
}

function useOnline() {
  const [online, setOnline] = useState(typeof navigator === 'undefined' ? true : navigator.onLine);
  useEffect(() => {
    const up = () => setOnline(true); const down = () => setOnline(false);
    window.addEventListener('online', up); window.addEventListener('offline', down);
    return () => { window.removeEventListener('online', up); window.removeEventListener('offline', down); };
  }, []);
  return online;
}

const ctl = 'grid h-11 w-11 place-items-center rounded-xl text-white/60 transition hover:bg-white/10 hover:text-white focus:outline-none focus-visible:ring-2 focus-visible:ring-white/60';

/**
 * Customer order-status display (pickup screen): a full-screen TV layout, dark and readable from across the room.
 * Header: the business, an optional headline, the time, connection, sound and full-screen controls, and a faint link
 * to the staff pickup counter. Footer: a short instruction line. `overlay` (the call-out banner) covers everything.
 * Brand colour from the platform theme.
 */
export function PickupLayout({ businessName, headline, brand = '#16a34a', sound, footer = 'Please have your receipt ready when you collect your order', staffTo = '/pickup/counter', overlay, children }) {
  const online = useOnline();
  const [full, setFull] = useState(false);
  useEffect(() => { const f = () => setFull(!!document.fullscreenElement); document.addEventListener('fullscreenchange', f); return () => document.removeEventListener('fullscreenchange', f); }, []);
  const toggleFull = () => (document.fullscreenElement ? document.exitFullscreen?.() : document.documentElement.requestFullscreen?.())?.catch?.(() => {});
  return (
    <div className="pickup-screen relative flex h-screen flex-col overflow-hidden bg-[#0a0d12] text-white" style={{ '--pickup-brand': brand }} data-testid="pickup-layout">
      <div aria-hidden className="pointer-events-none absolute inset-0 opacity-60" style={{ background: `radial-gradient(1200px 500px at 85% -10%, ${brand}33, transparent 60%), radial-gradient(900px 400px at 0% 110%, #f59e0b22, transparent 60%)` }} />
      <header className="relative z-10 flex items-center gap-4 px-8 pb-3 pt-6">
        <div className="grid h-14 w-14 shrink-0 place-items-center rounded-2xl text-2xl font-black shadow-lg" style={{ background: brand }} aria-hidden>{(businessName || '?').trim()[0]?.toUpperCase()}</div>
        <div className="min-w-0 flex-1">
          <h1 className="truncate text-3xl font-extrabold tracking-tight">{businessName}</h1>
          <p className="truncate text-lg text-white/60">{headline || 'Order status'}</p>
        </div>
        <div className="flex items-center gap-1">
          <span className="mr-3 text-3xl font-bold text-white/80"><Clock /></span>
          <span className={`mr-2 inline-flex items-center gap-1.5 rounded-full px-3 py-1 text-xs font-semibold ${online ? 'bg-emerald-500/15 text-emerald-300' : 'bg-red-500/20 text-red-300'}`} role="status">
            <span className={`h-2 w-2 rounded-full ${online ? 'bg-emerald-400' : 'bg-red-400'}`} />{online ? 'Live' : 'Offline'}
          </span>
          {sound && (
            <button type="button" className={ctl} onClick={sound.toggle} aria-label={sound.on ? 'Turn sound off' : 'Turn sound on'} aria-pressed={sound.on} title={sound.on ? 'Sound on' : 'Sound off'}>
              <Icon name={sound.on ? 'volume' : 'volumeOff'} className="h-6 w-6" />
            </button>
          )}
          <button type="button" className={ctl} onClick={toggleFull} aria-label={full ? 'Exit full screen' : 'Full screen'} title="Full screen"><Icon name={full ? 'minimize' : 'maximize'} className="h-6 w-6" /></button>
          <Link to={staffTo} className={`${ctl} text-white/30`} aria-label="Staff pickup counter" title="Staff pickup counter"><Icon name="handover" className="h-6 w-6" /></Link>
        </div>
      </header>
      <main className="relative z-10 min-h-0 flex-1 px-8 pb-4">{children}</main>
      {footer && <footer className="relative z-10 border-t border-white/10 bg-black/30 px-8 py-3 text-center text-lg font-medium text-white/70">{footer}</footer>}
      {overlay}
    </div>
  );
}
