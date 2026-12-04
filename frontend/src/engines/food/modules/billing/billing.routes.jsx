import { lazy } from 'react';

const page = (load, name) => lazy(() => load().then((m) => ({ default: m[name] })));
const BillingPage = page(() => import('./pages/BillingPage.jsx'), 'BillingPage');

/** Screens of this module. layout: 'shell' = back office (sidebar), 'full' = full-screen till / kitchen. */
export const billingRoutes = [
  { path: '/billing', layout: 'shell', element: <BillingPage /> },
];
