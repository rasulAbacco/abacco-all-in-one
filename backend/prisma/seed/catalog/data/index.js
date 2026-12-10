/** Catalog starter data, one file per platform (clinics and hospital are not included: no catalogue sales, and their data is health data). */
import restaurant from './restaurant.seed.js';
import pubBar from './pub-bar.seed.js';
import coffeeShop from './coffee-shop.seed.js';
import juiceCenter from './juice-center.seed.js';
import fastFood from './fast-food.seed.js';
import supermarket from './supermarket.seed.js';
import hardwareStore from './hardware-store.seed.js';
import sportsStore from './sports-store.seed.js';
import fruitsVeggies from './fruits-veggies.seed.js';
import hotel from './hotel.seed.js';
import liquorWholesaler from './liquor-wholesaler.seed.js';

export const PLATFORM_SEEDS = Object.fromEntries([
  restaurant, pubBar, coffeeShop, juiceCenter, fastFood, supermarket, hardwareStore, sportsStore, fruitsVeggies, hotel, liquorWholesaler,
].map((d) => [d.slug, d]));
