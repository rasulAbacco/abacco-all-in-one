/**
 * One-off clean-up: Abacco uses "Tax" wording only (no GST). Existing businesses may still have GST-named tax groups
 * and split CGST + SGST rates (from sign-up or the starter catalog). For every business this:
 *   - renames groups "GST 5%" → "Tax 5%", "GST" → "Tax", "Liquor - state VAT" → "Liquor tax";
 *   - replaces a CGST + SGST pair in a group with one rate "Tax n%" (same total, so bills do not change);
 *   - switches off CGST / SGST rates no group uses any more (kept, not deleted: old bills refer to them).
 * Products keep their group. Open unpaid bills pick the new rate up the next time they change.
 *
 *   npm run tax:wording            (dry run: prints what would change)
 *   npm run tax:wording -- --apply
 * Uses MIGRATION_MAIN_URL (privileged role). Safe to run more than once.
 */
import { PrismaClient } from '../../generated/main/index.js';

const apply = process.argv.includes('--apply');
const SPLIT = /^(C|S|I|UT)GST/i;
const groupName = (n) => (n === 'Liquor - state VAT' ? 'Liquor tax' : n.replace(/\bGST\b/g, 'Tax'));
const fmt = (n) => `${Number(n)}`;

async function main() {
  const db = new PrismaClient({ datasourceUrl: process.env.MIGRATION_MAIN_URL || process.env.MAIN_DATABASE_URL });
  let changes = 0;
  try {
    await db.$transaction(async (tx) => {
      await tx.$executeRaw`SELECT set_config('app.rls_bypass', 'on', true)`;
      const groups = await tx.taxGroup.findMany({ include: { rates: { include: { rate: true } } }, orderBy: { createdAt: 'asc' } });
      for (const g of groups) {
        const name = groupName(g.name);
        if (name !== g.name) { console.log(`  group "${g.name}" → "${name}" (business ${g.businessId})`); changes += 1; if (apply) await tx.taxGroup.update({ where: { id: g.id }, data: { name } }); }
        const split = g.rates.filter((r) => SPLIT.test(r.rate.code));
        if (!split.length) continue;
        const total = split.reduce((s, r) => s + Number(r.rate.rate), 0);
        const code = `TAX${fmt(total).replace('.', '_')}`;
        console.log(`  group "${name}": ${split.map((r) => r.rate.code).join(' + ')} → ${code} ${fmt(total)}%`);
        changes += 1;
        if (!apply) continue;
        const scoped = { accountId: g.accountId, businessId: g.businessId };
        const rate = await tx.taxRate.findUnique({ where: { businessId_code: { businessId: g.businessId, code } } })
          || await tx.taxRate.create({ data: { ...scoped, code, name: `Tax ${fmt(total)}%`, rate: total } });
        await tx.taxGroupRate.deleteMany({ where: { groupId: g.id, rateId: { in: split.map((r) => r.rate.id) } } });
        if (!g.rates.some((r) => r.rate.id === rate.id)) await tx.taxGroupRate.create({ data: { ...scoped, groupId: g.id, rateId: rate.id } });
      }
      if (apply) {
        const used = new Set((await tx.taxGroupRate.findMany({ select: { rateId: true } })).map((r) => r.rateId));
        const old = await tx.taxRate.findMany({ where: { isActive: true } });
        for (const r of old) if (SPLIT.test(r.code) && !used.has(r.id)) await tx.taxRate.update({ where: { id: r.id }, data: { isActive: false } });
      }
    }, { timeout: 120000 });
  } finally {
    await db.$disconnect();
  }
  console.log(changes ? (apply ? `\nDone: ${changes} change(s) applied.` : `\n${changes} change(s). Run again with --apply to make them.`) : '\nNothing to change.');
}

main().catch((err) => { console.error('Tax wording clean-up failed:', err.message); process.exitCode = 1; });
