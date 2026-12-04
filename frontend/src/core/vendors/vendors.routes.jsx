import { lazy } from 'react';

const SuppliersPage = lazy(() => import('./pages/SuppliersPage.jsx').then((m) => ({ default: m.SuppliersPage })));

/** Core supplier (vendor) screens inside the back-office shell. */
export const vendorsRoutes = [{ path: '/suppliers', layout: 'shell', element: <SuppliersPage /> }];
