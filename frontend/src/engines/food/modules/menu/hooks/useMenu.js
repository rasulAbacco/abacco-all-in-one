import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { menuApi } from '../api/menu.api.js';

export const useMenus = () => useQuery({ queryKey: ['food', 'menu', 'menus'], queryFn: menuApi.menus });
export const useLimits = () => useQuery({ queryKey: ['food', 'menu', 'limits'], queryFn: menuApi.limits });

/** Menu card screen: every item (incl. inactive), kitchen sections, category routes and add-on groups. */
export const useMenuItems = () => useQuery({ queryKey: ['catalog', 'products', 'menu-cards'], queryFn: menuApi.items });
export const useStations = () => useQuery({ queryKey: ['food', 'menu', 'stations'], queryFn: menuApi.stations, staleTime: 60_000 });
export const useStationRoutes = () => useQuery({ queryKey: ['food', 'menu', 'station-routes'], queryFn: menuApi.stationRoutes, staleTime: 60_000 });
export const useModifierGroups = () => useQuery({ queryKey: ['catalog', 'modifier-groups'], queryFn: menuApi.modifierGroups, staleTime: 30_000 });

/** Any menu change refreshes menus, limits, availability (POS) and the product list. */
export function useMenuMutation(fn, opts = {}) {
  const qc = useQueryClient();
  return useMutation({ mutationFn: fn, ...opts, onSuccess: (...a) => {
    qc.invalidateQueries({ queryKey: ['food', 'menu'] });
    qc.invalidateQueries({ queryKey: ['catalog', 'products'] });
    qc.invalidateQueries({ queryKey: ['catalog', 'modifier-groups'] });
    opts.onSuccess?.(...a);
  } });
}
