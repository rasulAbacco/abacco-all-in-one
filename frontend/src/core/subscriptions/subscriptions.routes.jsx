import { lazy } from 'react';

const page = (load, name) => lazy(() => load().then((m) => ({ default: m[name] })));
const PlanBillingPage = page(() => import('./pages/PlanBillingPage.jsx'), 'PlanBillingPage');
const CheckoutReturnPage = page(() => import('./pages/CheckoutReturnPage.jsx'), 'CheckoutReturnPage');

/** Back-office screens of the subscriptions feature (inside the shell). */
export const subscriptionsRoutes = [
  { path: '/subscription', layout: 'shell', element: <PlanBillingPage /> },
  { path: '/subscription/return', layout: 'shell', element: <CheckoutReturnPage /> },
];
