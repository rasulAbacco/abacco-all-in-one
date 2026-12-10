/** Public surface of the juice-service module (Juice center): routes, API client, hooks and shared rules. */
export { juiceRoutes } from './juice.routes.jsx';
export { juiceApi } from './api/juice.api.js';
export { useProduce, useCombos, useJuiceReport, useJuiceMutation } from './hooks/useJuice.js';
export { WASTE_KINDS, formatQty, freshness } from './utils/juice.rules.js';
