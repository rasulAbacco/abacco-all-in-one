import { useState } from 'react';
import { useAuth } from '../../../../../shared/auth/AuthContext.jsx';
import { ErrorText, PageHeader, Spinner } from '../../../../../shared/ui/index.jsx';
import { Tabs } from '../../../../../shared/components/Tabs.jsx';
import { DateRangeBar, daysAgoIso, todayIso } from '../../../../../shared/components/DateRangeBar.jsx';
import { useFoodCost, useMenuEngineering, useRestaurantSummary } from '../hooks/useRestaurantReports.js';
import { SummaryReport } from '../components/SummaryReport.jsx';
import { MenuEngineeringReport } from '../components/MenuEngineeringReport.jsx';
import { FoodCostReport } from '../components/FoodCostReport.jsx';

/** Restaurant reports: service summary, menu engineering and food cost (theoretical vs actual). */
export function RestaurantReportsPage() {
  const { ent } = useAuth();
  const [tab, setTab] = useState('summary');
  const [range, setRange] = useState({ from: daysAgoIso(6), to: todayIso() });
  const summary = useRestaurantSummary(range, tab === 'summary');
  const menu = useMenuEngineering(range, tab === 'menu');
  const cost = useFoodCost(range, tab === 'cost');
  const q = { summary, menu, cost }[tab];
  return (
    <div>
      <PageHeader title="Restaurant reports" subtitle="Covers, dayparts, table turns, kitchen times, voids & comps, labour, menu engineering and food cost." />
      <div className="mb-3"><DateRangeBar value={range} onChange={setRange} /></div>
      <Tabs value={tab} onChange={setTab} tabs={[{ key: 'summary', label: 'Service summary' }, { key: 'menu', label: 'Menu engineering' }, { key: 'cost', label: 'Food cost' }]} />
      {q.isLoading && <Spinner />}
      <ErrorText error={q.error} />
      {tab === 'summary' && summary.data && <SummaryReport data={summary.data} currency={ent.currency} />}
      {tab === 'menu' && menu.data && <MenuEngineeringReport data={menu.data} currency={ent.currency} range={range} />}
      {tab === 'cost' && cost.data && <FoodCostReport data={cost.data} currency={ent.currency} range={range} />}
    </div>
  );
}
