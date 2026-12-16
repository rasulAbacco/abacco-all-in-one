import { ENGINE_COPY, ENGINE_ORDER, engineStatus, platformsByEngine } from '../data/platforms.js';
import { MkIcon } from './MkIcon.jsx';
import { StatusBadge } from './StatusBadge.jsx';
import { ENGINE_TINT } from './ui.js';

const POS = { food: [93, 70], retail: [507, 70], special: [93, 330], health: [507, 330] };

/** "One core, four engines": the real architecture, with animated data flowing from the shared core to each engine. */
export function CoreEnginesDiagram() {
  return (
    <div className="relative mx-auto w-full max-w-[880px]">
      <svg viewBox="0 0 600 400" className="absolute inset-0 h-full w-full" aria-hidden>
        {ENGINE_ORDER.map((e) => {
          const [x, y] = POS[e];
          const d = `M300 200 C ${300 + (x - 300) * 0.2} ${200 + (y - 200) * 0.9}, ${x + (300 - x) * 0.45} ${y}, ${x} ${y}`;
          return (
            <g key={e}>
              <path d={d} fill="none" className="stroke-[#C5CCD8] dark:stroke-white/15" strokeWidth="1.5" />
              <path d={d} fill="none" stroke={ENGINE_TINT[e].from} strokeWidth="2" className="mk-flow" strokeLinecap="round" />
            </g>
          );
        })}
      </svg>
      <div className="relative grid aspect-[3/2] grid-cols-2 grid-rows-2 gap-x-[38%] gap-y-[30%] p-[2%]">
        {ENGINE_ORDER.map((e) => (
          <div key={e} className="mk-card mk-lift relative z-10 self-center rounded-xl border border-[#DDE2EA] bg-white p-3 sm:p-4 dark:border-white/10 dark:bg-[#0E1628]">
            <div className="flex items-center gap-2.5">
              <span className="grid h-8 w-8 place-items-center rounded-lg text-white shadow-sm" style={{ background: `linear-gradient(135deg, ${ENGINE_TINT[e].from}, ${ENGINE_TINT[e].to})` }}><MkIcon name={ENGINE_COPY[e].icon} className="h-4 w-4" /></span>
              <div className="min-w-0"><p className="truncate text-sm font-semibold text-[#0A1A3F] dark:text-white">{ENGINE_COPY[e].title}</p><p className="text-[11px] text-slate-500 dark:text-slate-400">{platformsByEngine(e).length} platforms</p></div>
            </div>
            <StatusBadge status={engineStatus(e)} className="mt-2.5 hidden sm:inline-flex" />
          </div>
        ))}
      </div>
      <div className="absolute top-1/2 left-1/2 z-20 w-[34%] -translate-x-1/2 -translate-y-1/2 rounded-2xl border border-[#13307A]/20 bg-[#0A1A3F] p-4 text-center text-white shadow-[0_30px_60px_-30px_rgba(10,26,63,.9)] dark:border-white/15 dark:bg-gradient-to-b dark:from-[#16295E] dark:to-[#0C1530]">
        <img src="/brand/abacco-mark.webp" alt="" loading="lazy" className="mx-auto h-9 w-auto" />
        <p className="mt-2 text-sm font-semibold">Abacco Core</p>
        <p className="mt-1 hidden text-[11px] text-blue-100/70 sm:block">Billing · payments · stock · customers · staff · reports · security</p>
      </div>
    </div>
  );
}
