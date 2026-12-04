import { lazy } from 'react';

const page = (load, name) => lazy(() => load().then((m) => ({ default: m[name] })));
const WastePage = page(() => import('./pages/WastePage.jsx'), 'WastePage');

/** Screens of this module. layout: 'shell' = back office (sidebar), 'full' = full-screen till / kitchen. */
export const wasteRoutes = [
  { path: '/food/waste', layout: 'shell', element: <WastePage /> },
];
