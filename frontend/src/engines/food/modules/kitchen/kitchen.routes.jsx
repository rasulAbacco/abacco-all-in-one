import { lazy } from 'react';

const page = (load, name) => lazy(() => load().then((m) => ({ default: m[name] })));
const KdsPage = page(() => import('./pages/KdsPage.jsx'), 'KdsPage');
const ExpoPage = page(() => import('./pages/ExpoPage.jsx'), 'ExpoPage');
const KitchenSetupPage = page(() => import('./pages/KitchenSetupPage.jsx'), 'KitchenSetupPage');

/** Screens of this module. layout: 'shell' = back office (sidebar), 'full' = full-screen till / kitchen. */
export const kitchenRoutes = [
  { path: '/kitchen', layout: 'full', element: <KdsPage /> },
  { path: '/kitchen/expo', layout: 'full', element: <ExpoPage /> },
  { path: '/food/kitchen-setup', layout: 'shell', element: <KitchenSetupPage /> },
];
