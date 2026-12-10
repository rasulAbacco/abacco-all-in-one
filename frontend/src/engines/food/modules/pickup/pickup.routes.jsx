import { lazy } from 'react';

const page = (load, name) => lazy(() => load().then((m) => ({ default: m[name] })));
const OrderStatusPage = page(() => import('./pages/OrderStatusPage.jsx'), 'OrderStatusPage');
const PickupCounterPage = page(() => import('./pages/PickupCounterPage.jsx'), 'PickupCounterPage');

/**
 * Pickup screen (food engine), for platforms whose config has pickupScreen: /pickup is the customer TV (Preparing /
 * Ready, chime and spoken number), /pickup/counter the staff hand-off screen. Both full screen.
 */
export const pickupRoutes = [
  { path: '/pickup', layout: 'full', element: <OrderStatusPage /> },
  { path: '/pickup/counter', layout: 'full', element: <PickupCounterPage /> },
];
