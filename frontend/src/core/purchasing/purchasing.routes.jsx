import { lazy } from 'react';

const PurchaseOrdersPage = lazy(() => import('./pages/PurchaseOrdersPage.jsx').then((m) => ({ default: m.PurchaseOrdersPage })));
const PurchaseOrderDetailPage = lazy(() => import('./pages/PurchaseOrderDetailPage.jsx').then((m) => ({ default: m.PurchaseOrderDetailPage })));

/** Core purchasing screens inside the back-office shell. */
export const purchasingRoutes = [
  { path: '/purchasing', layout: 'shell', element: <PurchaseOrdersPage /> },
  { path: '/purchasing/:id', layout: 'shell', element: <PurchaseOrderDetailPage /> },
];
