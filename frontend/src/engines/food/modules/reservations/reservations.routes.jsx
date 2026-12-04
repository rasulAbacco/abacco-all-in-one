import { lazy } from 'react';

const page = (load, name) => lazy(() => load().then((m) => ({ default: m[name] })));
const ReservationsPage = page(() => import('./pages/ReservationsPage.jsx'), 'ReservationsPage');

/** Screens of this module. layout: 'shell' = back office (sidebar), 'full' = full-screen till / kitchen. */
export const reservationsRoutes = [
  { path: '/reservations', layout: 'shell', element: <ReservationsPage /> },
];
