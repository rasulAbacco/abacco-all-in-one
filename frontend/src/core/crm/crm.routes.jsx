import { lazy } from 'react';

const CustomerProfilePage = lazy(() => import('./pages/CustomerProfilePage.jsx').then((m) => ({ default: m.CustomerProfilePage })));
const LoyaltyPage = lazy(() => import('./pages/LoyaltyPage.jsx').then((m) => ({ default: m.LoyaltyPage })));
const HouseAccountsPage = lazy(() => import('./pages/HouseAccountsPage.jsx').then((m) => ({ default: m.HouseAccountsPage })));

/** CRM screens inside the back-office shell. */
export const crmRoutes = [
  { path: '/customers/:id', layout: 'shell', element: <CustomerProfilePage /> },
  { path: '/loyalty', layout: 'shell', element: <LoyaltyPage /> },
  { path: '/house-accounts', layout: 'shell', element: <HouseAccountsPage /> },
];
