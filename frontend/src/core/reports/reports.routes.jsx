import { lazy } from 'react';

const AnalyticsPage = lazy(() => import('./pages/AnalyticsPage.jsx').then((m) => ({ default: m.AnalyticsPage })));

/** Report screens inside the back-office shell (the standard reports page lives in pages/back-office). */
export const reportsRoutes = [
  { path: '/analytics', layout: 'shell', element: <AnalyticsPage /> },
];
