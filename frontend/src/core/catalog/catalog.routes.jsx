import { lazy } from 'react';

const CategoriesPage = lazy(() => import('./pages/CategoriesPage.jsx').then((m) => ({ default: m.CategoriesPage })));

/** Core catalog screens inside the back-office shell. */
export const catalogRoutes = [{ path: '/categories', layout: 'shell', element: <CategoriesPage /> }];
