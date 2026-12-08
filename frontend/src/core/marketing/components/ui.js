/**
 * Public-site design system: royal navy + white + silver, soft-blue accent.
 * Light: white / soft grey surfaces, navy type, silver borders. Dark: deep navy / charcoal, white and grey type.
 * `dark:` follows the shared theme (.pos-dark on the layout root).
 */
export const mk = {
  container: 'mx-auto w-full max-w-[1200px] px-5 sm:px-8',
  section: 'relative py-20 sm:py-28',
  sectionAlt: 'relative bg-[#F6F7FA] py-20 sm:py-28 dark:bg-[#0A101E]',
  eyebrow: 'inline-flex items-center gap-2 text-[12px] font-semibold tracking-[0.16em] text-[#1E3A8A] uppercase dark:text-[#8EA8FF]',
  h1: 'text-[2.6rem] leading-[1.05] font-semibold tracking-[-0.04em] text-[#0A1A3F] sm:text-6xl lg:text-[4.2rem] dark:text-white',
  h2: 'text-3xl leading-[1.1] font-semibold tracking-[-0.035em] text-[#0A1A3F] sm:text-[2.6rem] dark:text-white',
  h3: 'text-lg font-semibold tracking-[-0.01em] text-[#0A1A3F] dark:text-white',
  accent: 'mk-accent',
  lead: 'text-lg leading-relaxed text-slate-600 dark:text-[#A3ADC2]',
  body: 'text-[15px] leading-relaxed text-slate-600 dark:text-[#98A2B6]',
  muted: 'text-sm text-slate-500 dark:text-[#8B95A9]',
  card: 'mk-card rounded-2xl border border-[#DDE2EA] bg-white p-7 dark:border-white/[.08] dark:bg-[#0E1628]',
  panel: 'rounded-2xl border border-[#DDE2EA] bg-white dark:border-white/[.08] dark:bg-[#0E1628]',
  iconTile: 'grid h-10 w-10 shrink-0 place-items-center rounded-xl border border-[#13307A]/10 bg-gradient-to-b from-[#F3F6FD] to-[#E4EAF6] text-[#13307A] shadow-[inset_0_1px_0_#fff] dark:border-white/10 dark:from-white/[.08] dark:to-white/[.02] dark:text-[#AFC2FF] dark:shadow-none',
  check: 'mt-0.5 h-4 w-4 shrink-0 text-[#2F5BEA] dark:text-[#8EA8FF]',
  btnPrimary: 'mk-btn inline-flex items-center justify-center gap-2 rounded-lg bg-[#13307A] px-5 py-3 text-sm font-semibold text-white shadow-[0_1px_0_rgba(255,255,255,.18)_inset,0_10px_24px_-12px_rgba(19,48,122,.9)] transition hover:bg-[#0E2560] dark:bg-white dark:text-[#0A1A3F] dark:hover:bg-[#E9EDF5]',
  btnGhost: 'mk-btn inline-flex items-center justify-center gap-2 rounded-lg border border-[#C9D0DC] bg-white px-5 py-3 text-sm font-semibold text-[#0A1A3F] transition hover:border-[#9AA6BA] hover:bg-[#F6F7FA] dark:border-white/15 dark:bg-white/[.03] dark:text-white dark:hover:border-white/30 dark:hover:bg-white/[.07]',
  link: 'inline-flex items-center gap-1.5 text-sm font-semibold text-[#13307A] transition hover:gap-2.5 dark:text-[#AFC2FF]',
  chip: 'inline-flex items-center rounded-md border border-[#DDE2EA] bg-[#F6F7FA] px-2.5 py-1 text-xs font-medium text-slate-600 dark:border-white/10 dark:bg-white/[.04] dark:text-[#A3ADC2]',
};

/** Industry colours from the Abacco logo tiles (hotel blue, food orange, retail green, health pink). */
export const ENGINE_TINT = {
  special: { from: '#1EA0F0', to: '#1572D6', soft: 'bg-[#1EA0F0]/10 text-[#1572D6] dark:text-[#6CC4FF]' },
  food: { from: '#FF9F1A', to: '#F26A0A', soft: 'bg-[#FF8A00]/10 text-[#D95F00] dark:text-[#FFB25C]' },
  retail: { from: '#6BCB1F', to: '#3E9B0E', soft: 'bg-[#4FAE14]/10 text-[#3E8E10] dark:text-[#9BE15D]' },
  health: { from: '#FF3D7F', to: '#E0115F', soft: 'bg-[#F0246A]/10 text-[#D0105A] dark:text-[#FF7FA8]' },
};
