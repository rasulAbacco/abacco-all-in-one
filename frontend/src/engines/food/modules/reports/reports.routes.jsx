import { lazy } from 'react';

const page = (load, name) => lazy(() => load().then((m) => ({ default: m[name] })));
const RestaurantReportsPage = page(() => import('./pages/RestaurantReportsPage.jsx'), 'RestaurantReportsPage');

/** Screens of this module. layout: 'shell' = back office (sidebar), 'full' = full-screen till / kitchen. */
export const restaurantReportsRoutes = [
  { path: '/food/reports', layout: 'shell', element: <RestaurantReportsPage /> },
];
