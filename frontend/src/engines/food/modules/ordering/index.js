/** Public surface of the ordering module: its routes and API client (other modules import from here). */
export { orderingRoutes } from './ordering.routes.jsx';
export { orderingApi } from './api/ordering.api.js';
// POS building blocks reused by other food platforms' tills (e.g. the Coffee shop counter POS).
export { MenuGrid } from './components/MenuGrid.jsx';
export { ModifierModal } from './components/ModifierModal.jsx';
export { CustomerPicker } from './components/CustomerPicker.jsx';
export { useMenuAvailability } from './hooks/useRestaurantOrder.js';
export { useIdCheck } from './hooks/useIdCheck.jsx';
