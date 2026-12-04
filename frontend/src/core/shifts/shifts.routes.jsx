import { lazy } from 'react';

const ShiftsPage = lazy(() => import('./pages/ShiftsPage.jsx').then((m) => ({ default: m.ShiftsPage })));

/** Shifts & leave inside the back-office shell. */
export const shiftsRoutes = [
  { path: '/staff/shifts', layout: 'shell', element: <ShiftsPage /> },
];
