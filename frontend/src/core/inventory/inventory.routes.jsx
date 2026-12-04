import { lazy } from 'react';

const InventoryPage = lazy(() => import('./pages/InventoryPage.jsx').then((m) => ({ default: m.InventoryPage })));

/** Core inventory screens inside the back-office shell. */
export const inventoryRoutes = [{ path: '/inventory', layout: 'shell', element: <InventoryPage /> }];
