import { tablesRoutes } from '../../modules/tables/index.js';
import { orderingRoutes } from '../../modules/ordering/index.js';
import { billingRoutes } from '../../modules/billing/index.js';
import { kitchenRoutes } from '../../modules/kitchen/index.js';
import { reservationsRoutes } from '../../modules/reservations/index.js';
import { menuRoutes } from '../../modules/menu/index.js';
import { recipesRoutes } from '../../modules/recipes/index.js';
import { wasteRoutes } from '../../modules/waste/index.js';
import { deliveryRoutes } from '../../modules/delivery/index.js';
import { foodSafetyRoutes } from '../../modules/food-safety/index.js';
import { tipsRoutes } from '../../modules/tips/index.js';
import { restaurantReportsRoutes } from '../../modules/reports/index.js';
import { settingsRoutes } from '../../modules/settings/index.js';
import { kioskRoutes } from '../../modules/kiosk/index.js';

/**
 * Every Restaurant screen. Pub & bar, Coffee shop and Juice center use the same food-engine modules; which
 * screens a business sees comes from its enabled modules and the user's permissions (navigation config), and the
 * API enforces both on every call. Pages are lazy chunks, so importing this list does not load them.
 */
export const restaurantRoutes = [
  ...orderingRoutes, ...tablesRoutes, ...billingRoutes, ...kitchenRoutes, ...reservationsRoutes, ...menuRoutes,
  ...recipesRoutes, ...wasteRoutes, ...deliveryRoutes, ...foodSafetyRoutes, ...tipsRoutes, ...restaurantReportsRoutes, ...settingsRoutes, ...kioskRoutes,
];
