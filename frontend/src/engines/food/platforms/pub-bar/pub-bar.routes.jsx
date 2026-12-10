import { PubPos } from './PubPos.jsx';
import { barRoutes } from '../../modules/bar/index.js';

/**
 * Pub & bar platform (food engine): the bar till on /pos, plus the bar-service screens (happy hours, bar stock).
 * Tables, the bar / kitchen KDS, billing, recipes and waste are the shared food-engine modules.
 */
export const pubBarRoutes = [
  { path: '/pos', layout: 'full', element: <PubPos /> },
  ...barRoutes,
];
