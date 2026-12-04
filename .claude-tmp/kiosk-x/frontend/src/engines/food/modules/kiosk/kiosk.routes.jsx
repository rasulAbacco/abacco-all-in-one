import { lazy } from 'react';

const page = (load, name) => lazy(() => load().then((m) => ({ default: m[name] })));
const KioskSetupPage = page(() => import('./pages/KioskSetupPage.jsx'), 'KioskSetupPage');

/** Back-office screen of the kiosk module. The guest screens (/kiosk, /order/:code) are served by SelfOrderApp. */
export const kioskRoutes = [
  { path: '/food/kiosk', layout: 'shell', element: <KioskSetupPage /> },
];
