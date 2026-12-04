import { lazy } from 'react';

const page = (load, name) => lazy(() => load().then((m) => ({ default: m[name] })));
const RecipesPage = page(() => import('./pages/RecipesPage.jsx'), 'RecipesPage');

/** Screens of this module. layout: 'shell' = back office (sidebar), 'full' = full-screen till / kitchen. */
export const recipesRoutes = [
  { path: '/food/recipes', layout: 'shell', element: <RecipesPage /> },
];
