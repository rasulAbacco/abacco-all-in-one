import { useMutation, useQuery } from '@tanstack/react-query';
import { businessesApi } from '../api/businesses.api.js';

export const useBusinessCatalog = () => useQuery({ queryKey: ['businesses', 'catalog'], queryFn: businessesApi.catalog, staleTime: 60_000 });
export const useCreateBusiness = () => useMutation({ mutationFn: businessesApi.create });
