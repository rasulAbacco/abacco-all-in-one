import { useNavigate } from 'react-router-dom';
import { StatusPill } from '../offline/StatusPill.jsx';
import { Icon } from '../shared/ui/icons.jsx';

/**
 * Full-screen till layout. Top bar: back to back office, business badge + name, primary actions,
 * search slots (bill and KOT lookup), tools on the right, theme toggle and connection status.
 * theme="dark" adds .pos-dark so `dark:` classes apply to everything inside the till.
 */
export function POSLayout({ title, businessName, actions, search, search2, tools, brand, theme = 'light', onToggleTheme, children }) {
  const nav = useNavigate();
  const name = businessName || title;
  return (
    <div className={`flex h-screen flex-col bg-slate-100 text-slate-900 dark:bg-[#0e1110] dark:text-slate-100 ${theme === 'dark' ? 'pos-dark' : ''}`} style={brand ? { '--brand': brand } : undefined}>
      <header className="flex h-14 shrink-0 items-center gap-2 border-b border-slate-200 bg-white px-3 dark:border-white/10 dark:bg-[#151918]">
        <button type="button" className="grid h-9 w-9 place-items-center rounded-lg border border-slate-200 text-slate-600 hover:bg-slate-50 dark:border-white/10 dark:text-slate-300 dark:hover:bg-white/5" onClick={() => nav('/dashboard')} aria-label="Back to menu"><Icon name="menu" /></button>
        <div className="flex min-w-0 items-center gap-2 pr-1">
          <span className="grid h-8 w-8 shrink-0 place-items-center rounded-full bg-[var(--brand)]/15 text-sm font-bold text-[var(--brand)]">{(name || 'A').trim().charAt(0).toUpperCase()}</span>
          <span className="max-w-48 truncate text-sm font-semibold" title={title}>{name}</span>
        </div>
        {actions && <div className="flex shrink-0 items-center gap-2">{actions}</div>}
        <div className="flex min-w-0 flex-1 items-center gap-2">{search}{search2}</div>
        {tools && <div className="flex shrink-0 items-center gap-2">{tools}</div>}
        {onToggleTheme && (
          <button type="button" className="grid h-9 w-9 place-items-center rounded-lg border border-slate-200 text-amber-500 hover:bg-slate-50 dark:border-white/10 dark:hover:bg-white/5" onClick={onToggleTheme} aria-label={theme === 'dark' ? 'Light theme' : 'Dark theme'} title={theme === 'dark' ? 'Light theme' : 'Dark theme'}>
            <Icon name={theme === 'dark' ? 'sun' : 'moon'} />
          </button>
        )}
        <StatusPill />
      </header>
      <div className="flex min-h-0 flex-1">{children}</div>
    </div>
  );
}
