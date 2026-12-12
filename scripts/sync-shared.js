#!/usr/bin/env node
// Copies the shared pricing engine, barcode helpers and platform/module config from the backend (source of truth) to the frontend.
// frontend/src/shared/utils/shared-parity.test.js fails if the copies drift.
import { copyFileSync, readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const pairs = [
  ['backend/src/shared/pricing/pricing.js', 'frontend/src/shared/utils/pricing.js'],
  ['backend/src/shared/pricing/promotions.js', 'frontend/src/shared/utils/promotions.js'],
  ['backend/src/shared/utils/barcode.js', 'frontend/src/shared/utils/barcode.js'],
  ['backend/src/shared/config/businessTypes.js', 'frontend/src/shared/config/businessTypes.js'],
  ['backend/src/shared/config/modules.js', 'frontend/src/shared/config/modules.js'],
  // Seeded plan prices: the marketing pricing page's fallback when the public plan list cannot be loaded.
  ['backend/src/shared/config/plans.js', 'frontend/src/shared/config/plans.js'],
  // Pub & bar: happy-hour windows and prices, bottle / keg measures (till preview and bar stock screens).
  ['backend/src/engines/food/bar/bar.rules.js', 'frontend/src/engines/food/modules/bar/utils/bar.rules.js'],
  // Juice center: use-by / freshness, waste reasons, combo checks and savings (fruit stock, combo builder, waste screens).
  ['backend/src/engines/food/juice/juice.rules.js', 'frontend/src/engines/food/modules/juice/utils/juice.rules.js'],
  // Pickup screen: which orders get a number and show, stage, call-out words, customer columns (pickup screens).
  ['backend/src/engines/food/pickup/pickup.rules.js', 'frontend/src/engines/food/modules/pickup/utils/pickup.rules.js'],
  // Hardware trade counter: cut / weigh quantities, trade prices, account standing and quote status (till, quotes, trade accounts).
  ['backend/src/engines/retail/trade/trade.rules.js', 'frontend/src/engines/retail/modules/trade/utils/trade.rules.js'],
];
// --check: fail (CI) instead of copying when a frontend copy differs from the backend source.
if (process.argv.includes('--check')) {
  const drift = pairs.filter(([from, to]) => readFileSync(join(root, from), 'utf8') !== readFileSync(join(root, to), 'utf8'));
  for (const [, to] of drift) console.error(`out of sync: ${to} (run node scripts/sync-shared.js)`);
  process.exit(drift.length ? 1 : 0);
}
for (const [from, to] of pairs) { copyFileSync(join(root, from), join(root, to)); console.log(`synced ${to}`); }
