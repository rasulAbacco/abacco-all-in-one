import { useQuery } from '@tanstack/react-query';
import { restaurantReportsApi as r } from '../api/restaurantReports.api.js';

export const useRestaurantSummary = (range, enabled = true) => useQuery({ queryKey: ['food', 'reports', 'summary', range], queryFn: () => r.summary(range), enabled });
export const useMenuEngineering = (range, enabled = true) => useQuery({ queryKey: ['food', 'reports', 'menu', range], queryFn: () => r.menuEngineering(range), enabled });
export const useFoodCost = (range, enabled = true) => useQuery({ queryKey: ['food', 'reports', 'food-cost', range], queryFn: () => r.foodCost(range), enabled });
