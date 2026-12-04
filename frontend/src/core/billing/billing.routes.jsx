import { lazy } from 'react';

const PromotionsPage = lazy(() => import('./pages/PromotionsPage.jsx').then((m) => ({ default: m.PromotionsPage })));

/** Core billing-rule screens inside the back-office shell. */
export const billingRoutes = [
  { path: '/promotions', layout: 'shell', element: <PromotionsPage /> },
];
