import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { foodSettingsApi } from '../api/settings.api.js';

export const FOOD_SETTINGS_KEY = ['food', 'settings'];
export const useFoodSettings = () => useQuery({ queryKey: FOOD_SETTINGS_KEY, queryFn: foodSettingsApi.get, staleTime: 5 * 60_000 });
export function useUpdateFoodSettings() {
  const qc = useQueryClient();
  return useMutation({ mutationFn: foodSettingsApi.update, onSuccess: (data) => qc.setQueryData(FOOD_SETTINGS_KEY, data) });
}
