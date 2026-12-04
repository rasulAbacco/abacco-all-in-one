import { create } from 'zustand';

/**
 * Shell preferences for this device: the light/dark theme (sidebar and top bar for every business; page content,
 * the POS and the kitchen display for food and retail businesses) and the collapsed sidebar rail.
 */
const THEME_KEY = 'abacco.shell.theme';
const RAIL_KEY = 'abacco.shell.collapsed';

const read = (key, fallback) => { try { return localStorage.getItem(key) ?? fallback; } catch { return fallback; } };
const write = (key, value) => { try { localStorage.setItem(key, value); } catch { /* private mode: just not remembered */ } };

export const useShellStore = create((set) => ({
  theme: read(THEME_KEY, 'dark') === 'light' ? 'light' : 'dark',
  collapsed: read(RAIL_KEY, '0') === '1',
  toggleTheme: () => set((s) => { const theme = s.theme === 'dark' ? 'light' : 'dark'; write(THEME_KEY, theme); return { theme }; }),
  toggleCollapsed: () => set((s) => { const collapsed = !s.collapsed; write(RAIL_KEY, collapsed ? '1' : '0'); return { collapsed }; }),
}));
