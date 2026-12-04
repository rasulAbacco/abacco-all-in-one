import { lazy } from 'react';

const page = (load, name) => lazy(() => load().then((m) => ({ default: m[name] })));
const TipsPage = page(() => import('./pages/TipsPage.jsx'), 'TipsPage');

/** Screens of this module. layout: 'shell' = back office (sidebar), 'full' = full-screen till / kitchen. */
export const tipsRoutes = [
  { path: '/food/tips', layout: 'shell', element: <TipsPage /> },
];
