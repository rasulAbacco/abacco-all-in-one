import { lazy } from 'react';

const page = (load, name) => lazy(() => load().then((m) => ({ default: m[name] })));
const AddBusinessPage = page(() => import('./pages/AddBusinessPage.jsx'), 'AddBusinessPage');
const BranchesPage = page(() => import('./pages/BranchesPage.jsx'), 'BranchesPage');

/** Back-office screens of the businesses feature (inside the shell). */
export const businessesRoutes = [
  { path: '/businesses/new', layout: 'shell', element: <AddBusinessPage /> },
  { path: '/branches', layout: 'shell', element: <BranchesPage /> },
];
