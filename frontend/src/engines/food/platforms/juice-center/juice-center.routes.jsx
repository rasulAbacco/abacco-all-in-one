import { juiceRoutes } from '../../modules/juice/index.js';

/**
 * Juice center platform (food engine). Its till is the counter-service POS shared with the Coffee shop (pay first,
 * call numbers, sizes and boosters, combos open like any item with options, tip prompt, stamp card, pickup board),
 * which App mounts on /pos for every platform whose config has counterService. This adds the juice-service screens:
 * fruit stock with use-by dates, combo deals and juice reports. KDS, recipes, waste, production and settings are
 * the shared food-engine modules.
 */
export const juiceCenterRoutes = [...juiceRoutes];
