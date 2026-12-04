import { lazy } from 'react';

const page = (load, name) => lazy(() => load().then((m) => ({ default: m[name] })));
const DeliveryPage = page(() => import('./pages/DeliveryPage.jsx'), 'DeliveryPage');

/** Screens of this module. layout: 'shell' = back office (sidebar), 'full' = full-screen till / kitchen. */
export const deliveryRoutes = [
  { path: '/food/delivery', layout: 'shell', element: <DeliveryPage /> },
];
