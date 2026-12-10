/**
 * Lifecycle hooks so engines extend sales without core importing engines:
 *  beforeCreate(tx, ctx, input)            — validate (e.g. liquor licence, table state)
 *  afterCreate(tx, ctx, order, input)      — e.g. occupy table
 *  priceLines(tx, ctx, order, builtLines)  — engine price rules on new lines before they are saved (e.g. happy hour):
 *                                            may lower unitPriceCents and set priceNote + regularPriceCents
 *  afterLinesAdded(tx, ctx, order, lines, input) — e.g. kitchen tickets
 *  stockLines(tx, ctx, line) → [{productId, quantity}] | null — recipe explosion (null = deduct the product itself)
 *  afterSend(tx, ctx, order, lines)        — kitchen tickets (KOT)
 *  afterLineVoid(tx, ctx, order, line)     — every voided line (sent or not): cancel on KDS, restore limited counts
 *  afterPaid(tx, ctx, order)               — e.g. free the table
 *  afterMerge(tx, ctx, target, sources)    — free merged tables
 *  afterSplit(tx, ctx, source, child, lineIds) — lines moved to a new bill (e.g. kitchen tickets follow them)
 *  afterVoid(tx, ctx, order)               — order includes its lines as they were before the void
 */
const hooks = { beforeCreate: [], afterCreate: [], priceLines: [], afterLinesAdded: [], afterSend: [], afterLineVoid: [], stockLines: [], afterPaid: [], afterVoid: [], afterMerge: [], afterSplit: [] };

export function registerOrderHook(name, engine, fn) {
  hooks[name].push({ engine, fn });
}

export async function runOrderHooks(name, ctx, ...args) {
  for (const h of hooks[name]) if (!h.engine || h.engine === ctx.engine) await h.fn(...args);
}

export async function resolveStockLines(tx, ctx, line) {
  for (const h of hooks.stockLines) {
    if (h.engine && h.engine !== ctx.engine) continue;
    const res = await h.fn(tx, ctx, line);
    if (res) return res;
  }
  return null;
}
