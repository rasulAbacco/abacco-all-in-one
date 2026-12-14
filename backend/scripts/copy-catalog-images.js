#!/usr/bin/env node
/**
 * One-off: copy item and category picture links from one Main DB (e.g. local) to another (e.g. hosted Neon).
 *
 * Rows are matched by business (type + name) and then by item / category name (case and spaces ignored), never by id,
 * because the two databases were seeded separately. Only `image_url` is changed, and only where the target row has
 * no picture yet (pass --overwrite to replace existing pictures). Picture files themselves are not copied: the links
 * already point at public addresses (the R2 bucket's public URL, or external image URLs), so both sites can show them.
 *
 * Dry run by default: prints what would change and writes nothing. Add --apply to write, in one transaction.
 *
 *   SOURCE_DATABASE_URL=postgresql://...local... TARGET_DATABASE_URL=postgresql://...neon... \
 *     node scripts/copy-catalog-images.js --business "Demo Restaurant" [--type RESTAURANT] [--overwrite] [--apply]
 */
import { PrismaClient } from '../generated/main/index.js';

const args = process.argv.slice(2);
const flag = (n) => args.includes(`--${n}`);
const opt = (n) => { const i = args.indexOf(`--${n}`); return i >= 0 ? args[i + 1] : undefined; };
const apply = flag('apply');
const overwrite = flag('overwrite');
const businessName = opt('business');
const businessType = opt('type');

const { SOURCE_DATABASE_URL: src, TARGET_DATABASE_URL: dst } = process.env;
if (!src || !dst) { console.error('Set SOURCE_DATABASE_URL and TARGET_DATABASE_URL.'); process.exit(1); }
if (src === dst) { console.error('Source and target are the same database.'); process.exit(1); }
if (!businessName && !businessType) { console.error('Pass --business "<name>" and/or --type <BUSINESS_TYPE>.'); process.exit(1); }

const norm = (s) => String(s || '').trim().replace(/\s+/g, ' ').toLowerCase();
const isPublicUrl = (u) => /^https:\/\//i.test(u || '');

const source = new PrismaClient({ datasourceUrl: src });
const target = new PrismaClient({ datasourceUrl: dst });

/** Read with RLS bypassed (system context), as platform jobs do. */
async function sys(client, fn) {
  return client.$transaction(async (tx) => {
    await tx.$executeRaw`SELECT set_config('app.rls_bypass', 'on', true)`;
    return fn(tx);
  }, { timeout: 60000 });
}

const businessWhere = (alias) => {
  const parts = [`${alias}.deleted_at IS NULL`];
  const params = [];
  if (businessName) { params.push(businessName); parts.push(`lower(${alias}.name) = lower($${params.length})`); }
  if (businessType) { params.push(businessType); parts.push(`${alias}.type::text = $${params.length}`); }
  return { sql: parts.join(' AND '), params };
};

async function loadBusinesses(tx) {
  const w = businessWhere('b');
  return tx.$queryRawUnsafe(`SELECT b.id::text, b.type::text, b.name FROM core.businesses b WHERE ${w.sql} ORDER BY b.name`, ...w.params);
}

const TABLES = [
  { label: 'category', table: 'core.categories' },
  { label: 'item', table: 'core.products' },
];

async function rowsFor(tx, table, businessId) {
  return tx.$queryRawUnsafe(`SELECT id::text, name, image_url FROM ${table} WHERE business_id = $1::uuid AND deleted_at IS NULL`, businessId);
}

async function main() {
  console.log(apply ? 'APPLY: changes will be written to the target.' : 'DRY RUN: nothing will be written. Add --apply to write.');
  const srcBiz = await sys(source, loadBusinesses);
  const dstBiz = await sys(target, loadBusinesses);
  if (!srcBiz.length) throw new Error('No matching business in the source database.');

  const plan = [];
  const report = { matched: 0, skippedHasPicture: 0, skippedNotPublic: 0, noMatch: [], ambiguous: [] };

  for (const sb of srcBiz) {
    const tb = dstBiz.filter((b) => b.type === sb.type && norm(b.name) === norm(sb.name));
    if (tb.length !== 1) { console.warn(`Business "${sb.name}" (${sb.type}): ${tb.length} matches on target, skipped.`); continue; }
    for (const { label, table } of TABLES) {
      const from = (await sys(source, (tx) => rowsFor(tx, table, sb.id))).filter((r) => r.image_url);
      const to = await sys(target, (tx) => rowsFor(tx, table, tb[0].id));
      const byName = new Map();
      for (const r of to) { const k = norm(r.name); byName.set(k, [...(byName.get(k) || []), r]); }
      for (const r of from) {
        if (!isPublicUrl(r.image_url)) { report.skippedNotPublic++; console.warn(`  ${label} "${r.name}": picture is not a public https link (${r.image_url.slice(0, 40)}), skipped.`); continue; }
        const hits = byName.get(norm(r.name)) || [];
        if (!hits.length) { report.noMatch.push(`${sb.name} / ${label} "${r.name}"`); continue; }
        if (hits.length > 1) { report.ambiguous.push(`${sb.name} / ${label} "${r.name}" (${hits.length} on target)`); continue; }
        const t = hits[0];
        if (t.image_url === r.image_url) continue;
        if (t.image_url && !overwrite) { report.skippedHasPicture++; continue; }
        report.matched++;
        plan.push({ table, id: t.id, label, name: t.name, business: sb.name, url: r.image_url });
      }
    }
  }

  for (const p of plan) console.log(`  ${p.business} / ${p.label} "${p.name}" -> ${p.url.slice(0, 70)}${p.url.length > 70 ? '…' : ''}`);
  console.log(`\nTo update: ${plan.length}. Already had a picture (kept): ${report.skippedHasPicture}. Not a public link: ${report.skippedNotPublic}.`);
  if (report.noMatch.length) console.log(`Not found on target (${report.noMatch.length}):\n  ${report.noMatch.join('\n  ')}`);
  if (report.ambiguous.length) console.log(`Same name more than once on target, skipped (${report.ambiguous.length}):\n  ${report.ambiguous.join('\n  ')}`);

  if (!apply || !plan.length) return;
  const updated = await sys(target, async (tx) => {
    let n = 0;
    for (const p of plan) n += await tx.$executeRawUnsafe(`UPDATE ${p.table} SET image_url = $1, updated_at = now() WHERE id = $2::uuid`, p.url, p.id);
    if (n !== plan.length) throw new Error(`Expected ${plan.length} updates, got ${n}; rolled back.`);
    return n;
  });
  console.log(`Updated ${updated} rows on the target.`);
}

main()
  .catch((e) => { console.error(e.message || e); process.exitCode = 1; })
  .finally(() => Promise.all([source.$disconnect(), target.$disconnect()]));
