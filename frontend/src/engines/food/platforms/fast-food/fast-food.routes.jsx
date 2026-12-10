import { pickupRoutes } from '../../modules/pickup/index.js';

/**
 * Fast food platform (food engine). Nothing of its own: config (businessTypes FAST_FOOD) puts together the shared
 * screens. Its till is the counter-service POS shared with the Coffee shop (pay first, daily order number, optional
 * name, repeat order), which App mounts on /pos for every platform whose config has counterService; meal deals are
 * the combo builder (Juice center); the kitchen display, the self-order kiosk, recipes, waste and food safety are
 * the shared food modules; the customer pickup screen and the staff pickup counter are the shared pickup module.
 */
export const fastFoodRoutes = [...pickupRoutes];
