import { mount } from '../../api/v1/mount.js';
import { registerProvisioningHook } from '../../core/businesses/provisioning.service.js';
import { registerJob } from '../../jobs/registry.js';
import { tablesRoutes } from './tables/tables.routes.js';
import { kitchenRoutes } from './kitchen/kitchen.routes.js';
import { reservationsRoutes } from './reservations/reservations.routes.js';
import { waitlistRoutes } from './waitlist/waitlist.routes.js';
import { recipesRoutes } from './recipes/recipes.routes.js';
import { menuRoutes } from './menu/menu.routes.js';
import { orderingRoutes } from './ordering/ordering.routes.js';
import { tipsRoutes } from './tips/tips.routes.js';
import { foodSettingsRoutes } from './settings/settings.routes.js';
import { restaurantReportsRoutes } from './restaurant-reports/restaurantReports.routes.js';
import { wasteRoutes, deliveryRoutes, idCheckRoutes, safetyRoutes, productionRoutes } from './food.routes.js';
import { tabsRoutes, happyHoursRoutes, barStockRoutes } from './bar/bar.routes.js';
import { kioskAdminRoutes, selfOrderRoutes } from './kiosk/kiosk.routes.js';
import { counterRoutes } from './counter/counter.routes.js';
import { pickupRoutes } from './pickup/pickup.routes.js';
import { produceRoutes, combosRoutes } from './juice/juice.routes.js';
import { registerFoodHooks } from './food.hooks.js';
import { provisionFood } from './food.provisioning.js';
import { resetDailyLimits } from './menu/menu.service.js';
import { FOOD_DEMO } from './food.demo.js';

/** Food engine: Restaurant, Pub & Bar, Coffee Shop, Juice Center, Fast food. */
export const foodEngine = {
  key: 'food',
  mount(v1) {
    mount(v1, '/food/settings', foodSettingsRoutes, { modules: ['orders'] });
    mount(v1, '/food/tables', tablesRoutes, { modules: ['tables'], sell: true });
    mount(v1, '/food/kitchen', kitchenRoutes, { modules: ['kds'], sell: true });
    mount(v1, '/food/orders', orderingRoutes, { modules: ['orders'], sell: true });
    mount(v1, '/food/menu', menuRoutes, { modules: ['catalog'], sell: true });
    mount(v1, '/food/reservations', reservationsRoutes, { modules: ['reservations'], sell: true });
    mount(v1, '/food/waitlist', waitlistRoutes, { modules: ['reservations'], sell: true });
    mount(v1, '/food/recipes', recipesRoutes, { modules: ['recipes'] });
    mount(v1, '/food/tips', tipsRoutes, { modules: ['staff'] });
    mount(v1, '/food/reports', restaurantReportsRoutes, { modules: ['reports'] });
    mount(v1, '/food/waste', wasteRoutes, { modules: ['waste'] });
    mount(v1, '/food/delivery', deliveryRoutes, { modules: ['delivery'] });
    mount(v1, '/food/tabs', tabsRoutes, { modules: ['tabs'], sell: true });
    // Pub & bar: happy-hour prices and bar stock by measure (bottles / kegs in ml); platforms with barService config.
    mount(v1, '/food/happy-hours', happyHoursRoutes, { modules: ['orders'], sell: true });
    mount(v1, '/food/bar-stock', barStockRoutes, { modules: ['inventory'] });
    mount(v1, '/food/id-checks', idCheckRoutes, { modules: ['ageCheck'], sell: true });
    mount(v1, '/food/safety', safetyRoutes, { modules: ['foodSafety'] });
    mount(v1, '/food/production', productionRoutes, { modules: ['production'] });
    mount(v1, '/food/kiosk', kioskAdminRoutes, { modules: ['kiosk'] });
    // Counter service (Coffee shop): call numbers, pickup board, the usual, stamp card, café report.
    mount(v1, '/food/counter', counterRoutes, { modules: ['orders'], sell: true });
    // Pickup screen (Fast food, Coffee shop, Juice center, Restaurant and Pub & bar takeaway): daily order numbers,
    // customer order-status display (preparing → ready, chime + spoken number) and the staff pickup counter.
    mount(v1, '/food/pickup', pickupRoutes, { modules: ['orders'], sell: true });
    // Juice center: fresh produce by weight with use-by batches and waste, and combo deals (config juiceService).
    mount(v1, '/food/produce', produceRoutes, { modules: ['inventory'] });
    mount(v1, '/food/combos', combosRoutes, { modules: ['catalog'] });
  },
  /** Public routes (before staff authentication): self-order kiosk and table QR, with their own credentials. */
  mountPublic(v1) {
    v1.use('/self-order', selfOrderRoutes);
  },
  register() {
    registerFoodHooks();
    registerProvisioningHook('food', provisionFood);
    registerJob({ name: 'food-daily-item-limits', everyMinutes: 30, run: resetDailyLimits });
  },
  demo: FOOD_DEMO,
};
