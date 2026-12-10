import { lazy } from 'react';

const page = (load, name) => lazy(() => load().then((m) => ({ default: m[name] })));
const FruitStockPage = page(() => import('./pages/FruitStockPage.jsx'), 'FruitStockPage');
const CombosPage = page(() => import('./pages/CombosPage.jsx'), 'CombosPage');
const JuiceReportsPage = page(() => import('./pages/JuiceReportsPage.jsx'), 'JuiceReportsPage');

/** Juice service screens (Juice center). Navigation shows them only for platforms whose config has juiceService. */
export const juiceRoutes = [
  { path: '/food/produce', layout: 'shell', element: <FruitStockPage /> },
  { path: '/food/combos', layout: 'shell', element: <CombosPage /> },
  { path: '/food/juice-reports', layout: 'shell', element: <JuiceReportsPage /> },
];
