import { useMemo, useState } from 'react';
import { useAuth } from '../../../../../shared/auth/AuthContext.jsx';
import { Badge, Button, Card, ErrorText, Input, PageHeader, Select, Spinner, Table } from '../../../../../shared/ui/index.jsx';
import { Tabs } from '../../../../../shared/components/Tabs.jsx';
import { useProductsQuery } from '../../../../../shared/hooks/useProductsQuery.js';
import { money, pct } from '../../../../../shared/utils/format.js';
import { useRecipes } from '../hooks/useRecipes.js';
import { costTone } from '../utils/cost.js';
import { RecipeEditor } from '../components/RecipeEditor.jsx';
import { PrepList } from '../components/PrepList.jsx';

/** Recipes & costing: every recipe with portion cost and food-cost %, the editor, and the prep list. */
export function RecipesPage() {
  const { ent } = useAuth();
  const [tab, setTab] = useState('recipes');
  const [editing, setEditing] = useState(null);
  const [newId, setNewId] = useState('');
  const [q, setQ] = useState('');
  const recipes = useRecipes();
  const products = useProductsQuery();
  const withRecipe = useMemo(() => new Set((recipes.data || []).map((r) => r.productId)), [recipes.data]);
  const all = products.data || [];
  const candidates = all.filter((p) => ['MENU_ITEM', 'INGREDIENT', 'GOODS'].includes(p.kind) && !withRecipe.has(p.id));
  const rows = (recipes.data || []).filter((r) => !r.variantId && (!q || (r.productName || '').toLowerCase().includes(q.toLowerCase())));
  if (recipes.isLoading || products.isLoading) return <Spinner />;
  const avg = rows.filter((r) => r.foodCostPercent !== null);
  const avgPct = avg.length ? avg.reduce((s, r) => s + r.foodCostPercent, 0) / avg.length : null;
  return (
    <div>
      <PageHeader title="Recipes & costing" subtitle="Ingredients per dish, sub-recipes, portion cost and food-cost %. Stock is deducted from recipes when dishes sell." />
      <Tabs value={tab} onChange={setTab} tabs={[{ key: 'recipes', label: 'Recipes', badge: rows.length }, { key: 'prep', label: 'Prep list' }]} />
      <ErrorText error={recipes.error || products.error} />
      {tab === 'recipes' && (
        <Card>
          <div className="mb-3 flex flex-wrap items-end gap-2">
            <Input className="max-w-xs" placeholder="Search…" value={q} onChange={(e) => setQ(e.target.value)} />
            <span className="text-sm text-slate-600 dark:text-slate-300">Average food cost: {avgPct === null ? '—' : <Badge tone={costTone(avgPct)}>{pct(avgPct)}</Badge>}</span>
            <div className="ml-auto flex items-end gap-2">
              <Select label="New recipe for" value={newId} onChange={(e) => setNewId(e.target.value)} options={[{ value: '', label: 'Pick an item…' }, ...candidates.map((p) => ({ value: p.id, label: p.name }))]} />
              <Button disabled={!newId} onClick={() => { setEditing(all.find((p) => p.id === newId)); setNewId(''); }}>Create</Button>
            </div>
          </div>
          <Table rows={rows} onRowClick={(r) => setEditing(all.find((p) => p.id === r.productId) || { id: r.productId, name: r.productName, priceCents: r.priceCents })} columns={[
            { key: 'productName', label: 'Item', render: (r) => <span className="font-medium">{r.productName}</span> },
            { key: 'ingredients', label: 'Ingredients', align: 'right' },
            { key: 'yieldQty', label: 'Yield', align: 'right' },
            { key: 'portionCostCents', label: 'Portion cost', align: 'right', render: (r) => money(r.portionCostCents, ent.currency) },
            { key: 'priceCents', label: 'Price', align: 'right', render: (r) => (r.priceCents ? money(r.priceCents, ent.currency) : '—') },
            { key: 'foodCostPercent', label: 'Food cost', align: 'right', render: (r) => (r.foodCostPercent === null ? '—' : <Badge tone={costTone(r.foodCostPercent)}>{pct(r.foodCostPercent)}</Badge>) },
            { key: 'marginCents', label: 'Margin', align: 'right', render: (r) => (r.priceCents ? money(r.marginCents, ent.currency) : '—') },
          ]} empty="No recipes yet. Pick an item above to create one." />
        </Card>
      )}
      {tab === 'prep' && (rows.length ? <PrepList items={rows} /> : <Card><p className="text-sm text-slate-600 dark:text-slate-300">Create recipes first; the prep list is built from them.</p></Card>)}
      {editing && <RecipeEditor product={editing} products={all} currency={ent.currency} onClose={() => setEditing(null)} />}
    </div>
  );
}
