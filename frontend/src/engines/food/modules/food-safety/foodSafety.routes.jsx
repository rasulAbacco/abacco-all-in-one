import { lazy } from 'react';

const page = (load, name) => lazy(() => load().then((m) => ({ default: m[name] })));
const FoodSafetyPage = page(() => import('./pages/FoodSafetyPage.jsx'), 'FoodSafetyPage');

/** Screens of this module. layout: 'shell' = back office (sidebar), 'full' = full-screen till / kitchen. */
export const foodSafetyRoutes = [
  { path: '/food/safety', layout: 'shell', element: <FoodSafetyPage /> },
];
