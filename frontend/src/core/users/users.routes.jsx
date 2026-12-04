import { lazy } from 'react';

const UsersPage = lazy(() => import('./pages/UsersPage.jsx').then((m) => ({ default: m.UsersPage })));

/** Core Users & roles screen inside the back-office shell. */
export const usersRoutes = [{ path: '/users', layout: 'shell', element: <UsersPage /> }];
