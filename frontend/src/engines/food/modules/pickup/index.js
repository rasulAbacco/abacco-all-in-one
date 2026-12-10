/** Public surface of the pickup screen module (food engine): routes, API client, hooks and rules. */
export { pickupRoutes } from './pickup.routes.jsx';
export { pickupApi } from './api/pickup.api.js';
export { usePickupBoard, useMarkReady, useCallAgain, useCollected, useRecall } from './hooks/usePickup.js';
export { PickupStrip } from './components/PickupStrip.jsx';
export { hasPickupScreen, showsOnPickup, calloutText, customerColumns } from './utils/pickup.rules.js';
