import { useNavigate } from 'react-router-dom';
import { StatusPill } from '../offline/StatusPill.jsx';
import { Icon } from '../shared/ui/icons.jsx';
import { useShellStore } from '../store/session.store.js';

/**
 * Kitchen screens: full screen, large type, readable from a distance. Follows the app theme (the same toggle as the
 * back-office top bar, also in this header); dark is the default kitchen look and adds .pos-dark so `dark:` applies.
 */
export function KDSLayout({ title, actions, children }) {
  const nav = useNavigate();
  const { theme, toggleTheme } = useShellStore();
  const dark = theme === 'dark';
  return (
    <div className={`flex min-h-screen flex-col bg-slate-100 text-slate-900 dark:bg-slate-900 dark:text-white ${dark ? 'pos-dark' : ''}`}>
      <header className="flex flex-wrap items-center gap-3 border-b border-slate-200 bg-white px-4 py-2 dark:border-slate-700 dark:bg-transparent">
        <button className="grid h-9 w-9 place-items-center rounded-lg hover:bg-slate-100 dark:hover:bg-slate-800" onClick={() => nav('/dashboard')} aria-label="Back to menu"><Icon name="menu" className="h-5 w-5" /></button>
        <h1 className="text-lg font-semibold">{title}</h1>
        <div className="flex flex-1 flex-wrap items-center gap-2">{actions}</div>
        <button type="button" data-testid="kds-theme-toggle" className="grid h-9 w-9 place-items-center rounded-lg border border-slate-200 text-amber-500 hover:bg-slate-100 dark:border-slate-700 dark:text-amber-300 dark:hover:bg-slate-800"
          onClick={toggleTheme} aria-label={dark ? 'Light theme' : 'Dark theme'} title={dark ? 'Light theme' : 'Dark theme'}>
          <Icon name={dark ? 'sun' : 'moon'} />
        </button>
        <StatusPill />
      </header>
      <main className="flex-1 overflow-auto p-3">{children}</main>
    </div>
  );
}
