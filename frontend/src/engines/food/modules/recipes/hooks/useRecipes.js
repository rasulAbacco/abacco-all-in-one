import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { recipesApi } from '../api/recipes.api.js';

export const useRecipes = () => useQuery({ queryKey: ['food', 'recipes'], queryFn: recipesApi.list });
export const useRecipe = (productId) => useQuery({ queryKey: ['food', 'recipes', productId], queryFn: () => recipesApi.get(productId), enabled: !!productId });
export function useSaveRecipe(opts = {}) {
  const qc = useQueryClient();
  return useMutation({ mutationFn: recipesApi.save, ...opts, onSuccess: (...a) => { qc.invalidateQueries({ queryKey: ['food', 'recipes'] }); qc.invalidateQueries({ queryKey: ['catalog', 'products'] }); opts.onSuccess?.(...a); } });
}
export const usePrepList = () => useMutation({ mutationFn: recipesApi.prepList });
