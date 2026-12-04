import { lazy } from 'react';

const page = (load, name) => lazy(() => load().then((m) => ({ default: m[name] })));
const MenuSetupPage = page(() => import('./pages/MenuSetupPage.jsx'), 'MenuSetupPage');
const MenuItemsPage = page(() => import('./pages/MenuItemsPage.jsx'), 'MenuItemsPage');

/**
 * Screens of this module. layout: 'shell' = back office (sidebar), 'full' = full-screen till / kitchen.
 * `replaces` = a core screen path that food businesses see as this screen instead (Products → Menu cards).
 */
export const menuRoutes = [
  { path: '/food/menus', layout: 'shell', element: <MenuSetupPage /> },
  { path: '/food/menu-items', layout: 'shell', replaces: '/products', element: <MenuItemsPage /> },
];
