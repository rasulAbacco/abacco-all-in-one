import { lazy } from 'react';

const IntegrationsPage = lazy(() => import('./pages/IntegrationsPage.jsx').then((m) => ({ default: m.IntegrationsPage })));

export const integrationsRoutes = [
  { path: '/integrations', layout: 'shell', element: <IntegrationsPage /> },
];
