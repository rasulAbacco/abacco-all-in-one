/**
 * Catalog starter seeds: add 50+ common items to an existing business.
 *
 *   npm run seed:restaurant  -- --business <businessId>
 *   npm run seed:supermarket -- --all                      (every supermarket business)
 *   npm run seed:catalog     -- --platform coffee-shop --business <id>
 *   npm run seed:catalog     -- --platform all --all       (every business of every supported platform)
 *   npm run seed:catalog     -- --platform restaurant      (no target: lists the businesses you can pick)
 *
 * Options: --business <id>[,<id>...]  --account <accountId>  --all  --any-currency  --list
 * Safe to run more than once (existing items are skipped). Uses MIGRATION_MAIN_URL (privileged role).
 */
import { PrismaClient } from '../../../generated/main/index.js';
import { seedCatalog, expandItems } from './catalog.seeder.js';
import { PLATFORM_SEEDS } from './data/index.js';

function parseArgs(argv) {
  const a = { business: [], all: false, anyCurrency: false, list: false };
  for (let i = 0; i < argv.length; i += 1) {
    const k = argv[i];
    const next = () => { const v = argv[i + 1]; i += 1; if (!v || v.startsWith('--')) throw new Error(`${k} needs a value`); return v; };
    if (k === '--platform' || k === '-p') a.platform = next();
    else if (k === '--business' || k === '-b') a.business.push(...next().split(',').map((x) => x.trim()).filter(Boolean));
    else if (k === '--account') a.account = next();
    else if (k === '--all') a.all = true;
    else if (k === '--any-currency') a.anyCurrency = true;
    else if (k === '--list') a.list = true;
    else if (k === '--help' || k === '-h') a.help = true;
    else throw new Error(`Unknown option ${k}`);
  }
  return a;
}

const help = () => console.log(`Usage: npm run seed:catalog -- --platform <${Object.keys(PLATFORM_SEEDS).join('|')}|all> (--business <id> | --all) [--account <id>] [--any-currency]`);

async function main() {
  const args = parseArgs(process.argv.slice(2));
  if (args.help || !args.platform) { help(); if (!args.platform) process.exitCode = args.help ? 0 : 1; return; }
  const platforms = args.platform === 'all' ? Object.values(PLATFORM_SEEDS) : [PLATFORM_SEEDS[args.platform]];
  if (!platforms[0]) throw new Error(`Unknown platform "${args.platform}". Choose one of: ${Object.keys(PLATFORM_SEEDS).join(', ')}, all`);
  for (const d of platforms) expandItems(d); // validate data before touching the database

  const db = new PrismaClient({ datasourceUrl: process.env.MIGRATION_MAIN_URL || process.env.MAIN_DATABASE_URL });
  try {
    for (const data of platforms) {
      const where = { type: data.key, deletedAt: null, ...(args.account ? { accountId: args.account } : {}), ...(args.business.length ? { id: { in: args.business } } : {}) };
      const businesses = await db.$transaction(async (tx) => {
        await tx.$executeRaw`SELECT set_config('app.rls_bypass', 'on', true)`;
        return tx.business.findMany({ where, select: { id: true, accountId: true, name: true, currency: true, type: true }, orderBy: { createdAt: 'asc' } });
      });
      const count = expandItems(data).length;
      console.log(`\n${data.name}: ${count} items in the seed`);
      if (!args.business.length && !args.all || args.list) {
        if (!businesses.length) console.log('  No businesses of this type yet. Create one in the app first.');
        for (const b of businesses) console.log(`  ${b.id}  ${b.name} (${b.currency})`);
        if (!args.list) console.log(`  Pick one with --business <id>, or seed them all with --all.`);
        continue;
      }
      if (args.business.length && args.platform !== 'all') {
        const found = new Set(businesses.map((b) => b.id));
        for (const id of args.business) if (!found.has(id)) console.log(`  ! ${id}: not found or not a ${data.name} business, skipped`);
      }
      for (const b of businesses) {
        if (b.currency !== 'INR' && !args.anyCurrency) {
          console.log(`  - ${b.name} (${b.id}) uses ${b.currency}; seed prices are in INR. Skipped (pass --any-currency to load the same numbers anyway).`);
          continue;
        }
        await db.$transaction(async (tx) => {
          await tx.$executeRaw`SELECT set_config('app.rls_bypass', 'on', true)`;
          await seedCatalog(tx, b, data, { log: console.log });
        }, { timeout: 180000, maxWait: 10000 });
      }
    }
  } finally {
    await db.$disconnect();
  }
}

main().catch((err) => {
  console.error('Catalog seed failed:', err.message);
  process.exitCode = 1;
});
