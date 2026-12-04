import { lazy } from 'react';

const page = (load, name) => lazy(() => load().then((m) => ({ default: m[name] })));
const RestaurantPosPage = page(() => import('./pages/RestaurantPosPage.jsx'), 'RestaurantPosPage');

/** Screens of this module. layout: 'shell' = back office (sidebar), 'full' = full-screen till / kitchen. */
export const orderingRoutes = [
  { path: '/pos', layout: 'full', element: <RestaurantPosPage /> },
];
