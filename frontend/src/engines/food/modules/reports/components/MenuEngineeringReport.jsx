import { Badge, Button, Card, Stat, Table } from '../../../../../shared/ui/index.jsx';
import { money, pct } from '../../../../../shared/utils/format.js';
import { downloadCsv } from '../utils/csv.js';

export const CLASS_INFO = {
  STAR: { tone: 'green', label: 'Star', tip: 'Popular and profitable: keep, feature.' },
  PLOWHORSE: { tone: 'blue', label: 'Plowhorse', tip: 'Popular, low margin: re-cost or nudge the price.' },
  PUZZLE: { tone: 'violet', label: 'Puzzle', tip: 'Profitable, not popular: reposition or promote.' },
  DOG: { tone: 'red', label: 'Dog', tip: 'Neither: rework or remove.' },
};

/** Menu engineering (popularity vs contribution margin) with the four classes. */
export function MenuEngineeringReport({ data: d, currency: cur, range }) {
  const count = (k) => d.items.filter((i) => i.class === k).length;
  return (
    <div className="grid gap-4">
      <div className="grid gap-3 sm:grid-cols-4">{Object.entries(CLASS_INFO).map(([k, c]) => <Stat key={k} label={c.label} value={count(k)} sub={c.tip} />)}</div>
      <Card title="Items" actions={<Button size="sm" variant="secondary" onClick={() => downloadCsv(`menu-engineering-${range.from}-${range.to}.csv`, d.items, [{ key: 'name', label: 'Item' }, { key: 'category', label: 'Category' }, { key: 'quantity', label: 'Sold' }, { key: 'menuMixPercent', label: 'Mix %' }, { label: 'Revenue', value: (i) => (i.revenueCents / 100).toFixed(2) }, { label: 'Cost', value: (i) => (i.costCents / 100).toFixed(2) }, { label: 'Contribution / item', value: (i) => (i.contributionCents / 100).toFixed(2) }, { key: 'foodCostPercent', label: 'Food cost %' }, { key: 'class', label: 'Class' }])}>Download CSV</Button>}>
        <p className="mb-2 text-xs text-slate-500 dark:text-slate-400">Popular = sold at least {d.popularityThreshold} (70% of an equal share). Profitable = contribution at least {money(d.avgContributionCents, cur)} per item.</p>
        <Table rows={d.items} columns={[
          { key: 'name', label: 'Item', render: (i) => <><div className="font-medium">{i.name}</div><div className="text-xs text-slate-500 dark:text-slate-400">{i.category || ''}</div></> },
          { key: 'quantity', label: 'Sold', align: 'right' }, { key: 'menuMixPercent', label: 'Mix', align: 'right', render: (i) => pct(i.menuMixPercent) },
          { key: 'revenueCents', label: 'Revenue', align: 'right', render: (i) => money(i.revenueCents, cur) },
          { key: 'contributionCents', label: 'Margin / item', align: 'right', render: (i) => money(i.contributionCents, cur) },
          { key: 'foodCostPercent', label: 'Food cost', align: 'right', render: (i) => (i.foodCostPercent === null ? '—' : pct(i.foodCostPercent)) },
          { key: 'class', label: 'Class', render: (i) => <Badge tone={CLASS_INFO[i.class].tone}>{CLASS_INFO[i.class].label}</Badge> },
        ]} empty="No menu items sold in this period." />
      </Card>
    </div>
  );
}
