import { useMemo } from 'react';
import { useFieldArray, useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { Badge, Button, ErrorText, Modal, Spinner } from '../../../../../shared/ui/index.jsx';
import { Field } from '../../../../../shared/components/Field.jsx';
import { money, pct } from '../../../../../shared/utils/format.js';
import { recipeSchema } from '../validation/recipe.schema.js';
import { useRecipe, useSaveRecipe } from '../hooks/useRecipes.js';
import { costTone, previewCost } from '../utils/cost.js';
import { Icon } from '../../../../../shared/ui/icons.jsx';

/**
 * Recipe of one menu item (or prep item): ingredients with quantity, unit and waste %, batch yield and method.
 * An ingredient that has its own recipe is a sub-recipe (sauce, dough…). Live cost preview; saved cost comes
 * from the server and is written back to the item's cost.
 */
export function RecipeEditor({ product, products, currency, onClose }) {
  const recipe = useRecipe(product.id);
  if (recipe.isLoading) return <Modal open wide title={`Recipe · ${product.name}`} onClose={onClose}><Spinner /></Modal>;
  return <Editor product={product} recipe={recipe.data} products={products} currency={currency} onClose={onClose} />;
}

function Editor({ product, recipe, products, currency, onClose }) {
  const save = useSaveRecipe({ onSuccess: onClose });
  const byId = useMemo(() => new Map(products.map((p) => [p.id, p])), [products]);
  const options = products.filter((p) => p.id !== product.id && ['INGREDIENT', 'GOODS', 'MENU_ITEM'].includes(p.kind));
  const form = useForm({ resolver: zodResolver(recipeSchema), defaultValues: {
    yieldQty: recipe ? Number(recipe.yieldQty) : 1, instructions: recipe?.instructions || '',
    lines: recipe?.lines?.length ? recipe.lines.map((l) => ({ ingredientProductId: l.ingredientProductId, quantity: Number(l.quantity), unit: l.unit, wastePercent: Number(l.wastePercent) })) : [{ ingredientProductId: '', quantity: 1, unit: 'each', wastePercent: 0 }],
  } });
  const lines = useFieldArray({ control: form.control, name: 'lines' });
  const watched = form.watch();
  const serverCost = new Map((recipe?.lines || []).map((l) => [l.ingredientProductId, l.unitCostCents]));
  const preview = previewCost((watched.lines || []).map((l) => ({ ...l, unitCostCents: serverCost.get(l.ingredientProductId) ?? Number(byId.get(l.ingredientProductId)?.costCents || 0) })), watched.yieldQty, Number(product.priceCents));
  const linesError = form.formState.errors.lines?.root?.message || form.formState.errors.lines?.message;
  return (
    <Modal open wide title={`Recipe · ${product.name}`} onClose={onClose} footer={<Button loading={save.isPending} onClick={form.handleSubmit((v) => save.mutate({ productId: product.id, ...v, instructions: v.instructions || undefined }))}>Save recipe</Button>}>
      <div className="grid gap-3">
        <div className="grid grid-cols-3 gap-3">
          <Field form={form} name="yieldQty" label="Batch makes (portions)" type="number" step="0.001" min="0" />
          <div className="rounded-xl bg-slate-50 dark:bg-white/[0.03] p-2 text-sm"><div className="text-xs text-slate-500 dark:text-slate-400">Portion cost</div><div className="font-semibold tabular-nums">{money(preview.portionCostCents, currency)}</div></div>
          <div className="rounded-xl bg-slate-50 dark:bg-white/[0.03] p-2 text-sm"><div className="text-xs text-slate-500 dark:text-slate-400">Food cost · margin</div><div className="flex items-center gap-2"><Badge tone={costTone(preview.foodCostPercent)}>{preview.foodCostPercent === null ? 'no price' : pct(preview.foodCostPercent)}</Badge><span className="tabular-nums">{money(preview.marginCents, currency)}</span></div></div>
        </div>
        <table className="w-full text-sm">
          <thead><tr className="text-left text-xs text-slate-500 dark:text-slate-400"><th>Ingredient</th><th className="w-24">Qty</th><th className="w-20">Unit</th><th className="w-20">Waste %</th><th className="w-24 text-right">Cost</th><th className="w-8" /></tr></thead>
          <tbody>{lines.fields.map((f, i) => {
            const l = watched.lines?.[i] || {};
            const unit = serverCost.get(l.ingredientProductId) ?? Number(byId.get(l.ingredientProductId)?.costCents || 0);
            const err = form.formState.errors.lines?.[i];
            return (
              <tr key={f.id} className="align-top">
                <td className="py-1 pr-2"><select aria-label="Ingredient" className="w-full rounded-lg border px-2 py-1.5" {...form.register(`lines.${i}.ingredientProductId`, { onChange: (e) => { const p = byId.get(e.target.value); if (p?.unit) form.setValue(`lines.${i}.unit`, p.unit); } })}>
                  <option value="">Pick…</option>{options.map((p) => <option key={p.id} value={p.id}>{p.name}{p.kind === 'MENU_ITEM' ? ' (item)' : ''}</option>)}
                </select>{err?.ingredientProductId && <p className="text-xs text-red-600 dark:text-red-400">{err.ingredientProductId.message}</p>}</td>
                <td className="py-1 pr-2"><input aria-label="Quantity" type="number" step="0.001" className="w-full rounded-lg border px-2 py-1.5" {...form.register(`lines.${i}.quantity`)} />{err?.quantity && <p className="text-xs text-red-600 dark:text-red-400">{err.quantity.message}</p>}</td>
                <td className="py-1 pr-2"><input aria-label="Unit" className="w-full rounded-lg border px-2 py-1.5" {...form.register(`lines.${i}.unit`)} /></td>
                <td className="py-1 pr-2"><input aria-label="Waste percent" type="number" step="0.1" className="w-full rounded-lg border px-2 py-1.5" {...form.register(`lines.${i}.wastePercent`)} /></td>
                <td className="py-1 text-right tabular-nums">{money(Math.round(Number(l.quantity || 0) * (1 + Number(l.wastePercent || 0) / 100) * unit), currency)}</td>
                <td className="py-1 text-right"><button type="button" aria-label="Remove ingredient" className="inline-grid h-7 w-7 place-items-center rounded text-red-600 dark:text-red-400 hover:bg-red-50 dark:hover:bg-red-500/10" onClick={() => lines.remove(i)}><Icon name="x" className="h-4 w-4" /></button></td>
              </tr>
            );
          })}</tbody>
        </table>
        {linesError && <p className="text-xs text-red-600 dark:text-red-400">{linesError}</p>}
        <Button variant="secondary" className="justify-self-start" onClick={() => lines.append({ ingredientProductId: '', quantity: 1, unit: 'each', wastePercent: 0 })}>Add ingredient</Button>
        <label className="block text-sm"><span className="mb-1 block font-medium">Method</span><textarea rows={4} className="w-full rounded-xl border px-3 py-2" {...form.register('instructions')} /></label>
        <p className="text-xs text-slate-500 dark:text-slate-400">Ingredients that have their own recipe and are made to order are broken down when the dish sells; prep items kept in stock are deducted as themselves.</p>
        <ErrorText error={save.error} />
      </div>
    </Modal>
  );
}
