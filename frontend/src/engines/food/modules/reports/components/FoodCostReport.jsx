import { Button, Card, Stat, Table } from '../../../../../shared/ui/index.jsx';
import { money, pct } from '../../../../../shared/utils/format.js';
import { downloadCsv } from '../utils/csv.js';

const q = (n, unit) => `${Math.round(Number(n) * 1000) / 1000}${unit ? ` ${unit}` : ''}`;

/** Theoretical (recipe) vs actual (sales + waste + shrink) food cost, per ingredient. */
export function FoodCostReport({ data: d, currency: cur, range }) {
  const p = (v) => (v === null || v === undefined ? '—' : pct(v));
  return (
    <div className="grid gap-4">
      <div className="grid gap-3 sm:grid-cols-4">
        <Stat label="Food sales" value={money(d.salesCents, cur)} />
        <Stat label="Theoretical cost" value={p(d.theoreticalPercent)} sub={money(d.theoreticalCostCents, cur)} />
        <Stat label="Actual cost" value={p(d.actualPercent)} sub={money(d.actualCostCents, cur)} />
        <Stat label="Variance" value={money(d.varianceCents, cur)} sub="Waste + unexplained shrink" />
      </div>
      <Card title="Ingredients (largest variance first)" actions={<Button size="sm" variant="secondary" onClick={() => downloadCsv(`food-cost-${range.from}-${range.to}.csv`, d.ingredients, [{ key: 'name', label: 'Ingredient' }, { key: 'unit', label: 'Unit' }, { key: 'theoretical', label: 'Theoretical' }, { key: 'waste', label: 'Waste' }, { key: 'shrink', label: 'Shrink' }, { key: 'actual', label: 'Actual' }, { label: 'Variance cost', value: (r) => (r.varianceCents / 100).toFixed(2) }])}>Download CSV</Button>}>
        <Table rows={d.ingredients} columns={[
          { key: 'name', label: 'Ingredient' },
          { key: 'theoretical', label: 'Used by recipes', align: 'right', render: (r) => q(r.theoretical, r.unit) },
          { key: 'waste', label: 'Waste', align: 'right', render: (r) => q(r.waste, r.unit) },
          { key: 'shrink', label: 'Shrink', align: 'right', render: (r) => q(r.shrink, r.unit) },
          { key: 'actual', label: 'Actual', align: 'right', render: (r) => q(r.actual, r.unit) },
          { key: 'varianceCents', label: 'Variance', align: 'right', render: (r) => <span className={r.varianceCents > 0 ? 'text-red-600 dark:text-red-400' : ''}>{money(r.varianceCents, cur)}</span> },
        ]} empty="No recipe usage in this period. Add recipes to see theoretical cost." />
      </Card>
    </div>
  );
}
