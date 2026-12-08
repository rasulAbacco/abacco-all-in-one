import { lazy } from 'react';
import { counterRoutes } from '../../modules/counter/index.js';

const page = (load, name) => lazy(() => load().then((m) => ({ default: m[name] })));
const CoffeePosPage = page(() => import('./pages/CoffeePosPage.jsx'), 'CoffeePosPage');

/**
 * Coffee shop platform (food engine): the counter POS on /pos, plus the counter-service screens (pickup board,
 * café reports). Every other screen (barista KDS, menu, recipes, waste, settings) is the shared food-engine module.
 */
export const coffeeShopRoutes = [
  { path: '/pos', layout: 'full', element: <CoffeePosPage /> },
  ...counterRoutes,
];
