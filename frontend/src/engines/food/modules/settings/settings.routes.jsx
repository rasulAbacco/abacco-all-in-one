import { lazy } from 'react';

const page = (load, name) => lazy(() => load().then((m) => ({ default: m[name] })));
const RestaurantSettingsPage = page(() => import('./pages/RestaurantSettingsPage.jsx'), 'RestaurantSettingsPage');

/** Screens of this module. layout: 'shell' = back office (sidebar), 'full' = full-screen till / kitchen. */
export const settingsRoutes = [
  { path: '/food/settings', layout: 'shell', element: <RestaurantSettingsPage /> },
];
