import { lazy } from 'react';

const page = (load, name) => lazy(() => load().then((m) => ({ default: m[name] })));
const PickupBoardPage = page(() => import('./pages/PickupBoardPage.jsx'), 'PickupBoardPage');
const CafeReportsPage = page(() => import('./pages/CafeReportsPage.jsx'), 'CafeReportsPage');

/** Counter service screens (Coffee shop). Navigation shows them only for platforms whose config has counterService. */
export const counterRoutes = [
  { path: '/pickup', layout: 'full', element: <PickupBoardPage /> },
  { path: '/food/cafe-reports', layout: 'shell', element: <CafeReportsPage /> },
];
