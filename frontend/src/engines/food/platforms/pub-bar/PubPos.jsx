import { lazy } from 'react';
import { useSearchParams } from 'react-router-dom';
import { orderingRoutes } from '../../modules/ordering/index.js';

const BarTillPage = lazy(() => import('./pages/BarTillPage.jsx').then((m) => ({ default: m.BarTillPage })));
/** The shared restaurant POS (Table View, table bills), as the ordering module exposes it. */
const TABLE_POS = orderingRoutes.find((r) => r.path === '/pos').element;

/**
 * Pub & bar /pos: the bar till (tabs, happy hour) by default. Table service (?view=tables, or a deep link to a
 * table / table bill from Tables and Billing) uses the shared restaurant POS with its Table View.
 */
export function PubPos() {
  const [params] = useSearchParams();
  const tables = params.get('view') === 'tables' || params.get('table') || params.get('order');
  return tables ? TABLE_POS : <BarTillPage />;
}
