import { lazy } from 'react';

const page = (load, name) => lazy(() => load().then((m) => ({ default: m[name] })));
const CafeReportsPage = page(() => import('./pages/CafeReportsPage.jsx'), 'CafeReportsPage');

/**
 * Counter service screens (Coffee shop, Juice center, Fast food). Navigation shows them only for platforms whose config
 * has counterService. The pickup screens (/pickup, /pickup/counter) are the shared pickup module.
 */
export const counterRoutes = [
  { path: '/food/cafe-reports', layout: 'shell', element: <CafeReportsPage /> },
];
