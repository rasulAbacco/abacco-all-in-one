import { Badge } from '../../../shared/ui/index.jsx';

const ENGINE_ORDER = ['food', 'retail', 'health', 'special'];

/** The 14 platforms grouped by engine (from the server catalogue, which mirrors config/businessTypes.js). */
export function PlatformPicker({ platforms, value, onChange }) {
  return (
    <div className="space-y-4">
      {ENGINE_ORDER.map((engine) => {
        const list = platforms.filter((p) => p.engine === engine);
        if (!list.length) return null;
        return (
          <section key={engine} aria-label={list[0].engineName}>
            <h3 className="mb-2 text-xs font-semibold uppercase tracking-wide text-slate-500 dark:text-slate-400">{list[0].engineName}</h3>
            <div role="radiogroup" aria-label={list[0].engineName} className="grid gap-2 sm:grid-cols-2 lg:grid-cols-4">
              {list.map((p) => {
                const selected = value === p.key;
                return (
                  <button key={p.key} type="button" role="radio" aria-checked={selected} disabled={!p.available} onClick={() => onChange(p.key)}
                    className={`flex items-center gap-3 rounded-xl border p-3 text-left transition disabled:cursor-not-allowed disabled:opacity-50 ${selected ? 'border-[var(--brand)] ring-2 ring-[var(--brand)]' : 'border-slate-200 dark:border-white/10 hover:border-slate-400'}`}>
                    <span aria-hidden className="h-8 w-8 shrink-0 rounded-lg" style={{ background: p.theme?.primary || '#334155' }} />
                    <span className="min-w-0">
                      <span className="block truncate font-medium">{p.name}</span>
                      <span className="flex gap-1">{p.available ? <Badge tone={p.launch === 'full' ? 'green' : 'slate'}>{p.launch === 'full' ? 'Full' : 'Core'}</Badge> : <Badge tone="amber">Not available</Badge>}</span>
                    </span>
                  </button>
                );
              })}
            </div>
          </section>
        );
      })}
    </div>
  );
}
