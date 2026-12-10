import { lazy } from 'react';

const page = (load, name) => lazy(() => load().then((m) => ({ default: m[name] })));
const HappyHoursPage = page(() => import('./pages/HappyHoursPage.jsx'), 'HappyHoursPage');
const BarStockPage = page(() => import('./pages/BarStockPage.jsx'), 'BarStockPage');

/** Bar service screens (Pub & bar). Navigation shows them only for platforms whose config has barService. */
export const barRoutes = [
  { path: '/food/happy-hours', layout: 'shell', element: <HappyHoursPage /> },
  { path: '/food/bar-stock', layout: 'shell', element: <BarStockPage /> },
];
