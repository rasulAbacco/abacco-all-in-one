import { lazy } from 'react';

const page = (load, name) => lazy(() => load().then((m) => ({ default: m[name] })));
const TablesPage = page(() => import('./pages/TablesPage.jsx'), 'TablesPage');
const FloorPlanEditorPage = page(() => import('./pages/FloorPlanEditorPage.jsx'), 'FloorPlanEditorPage');

/** Screens of this module. layout: 'shell' = back office (sidebar), 'full' = full-screen till / kitchen. */
export const tablesRoutes = [
  { path: '/tables', layout: 'shell', element: <TablesPage /> },
  { path: '/floor-plan', layout: 'shell', element: <FloorPlanEditorPage /> },
];
