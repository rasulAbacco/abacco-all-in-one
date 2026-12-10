import { hash } from '@node-rs/argon2';
import { BUSINESS_TYPES } from '../../src/shared/config/businessTypes.js';
import { provisionBusiness } from '../../src/core/businesses/provisioning.service.js';
import { registerEngineProvisioning } from '../../src/engines/provisioning.js';
import { DEMO_SEEDERS } from '../../src/engines/demoData.js';
import { sampleCatalogFor, seedCatalog } from '../../src/core/catalog/sampleCatalog.js';

const ARGON = { memoryCost: 19456, timeCost: 2, parallelism: 1, algorithm: 2 };
export const DEMO = {
  platformEmail: process.env.PLATFORM_ADMIN_EMAIL || 'admin@abacco.test',
  platformPassword: process.env.PLATFORM_ADMIN_PASSWORD || 'Admin@12345',
  ownerEmail: 'owner@demo.abacco.test',
  ownerPassword: 'Demo@12345',
  staffPassword: 'Staff@12345',
  pin: '1234',
};

export async function seedPlatformAdmin(db) {
  const pw = process.env.PLATFORM_ADMIN_PASSWORD || '';
  if (process.env.NODE_ENV === 'production' && (!process.env.PLATFORM_ADMIN_EMAIL || pw.length < 14 || /CHANGE_ME/i.test(pw))) {
    console.log('  (production: set PLATFORM_ADMIN_EMAIL and a PLATFORM_ADMIN_PASSWORD of 14+ characters to create the first platform admin)');
    return;
  }
  const exists = await db.platformUser.findUnique({ where: { email: DEMO.platformEmail } });
  if (exists) return;
  await db.platformUser.create({ data: { email: DEMO.platformEmail, name: 'Abacco Super Admin', passwordHash: await hash(DEMO.platformPassword, ARGON), role: 'SUPER_ADMIN', permissions: ['*'] } });
}

async function bypass(db, fn) {
  return db.$transaction(async (tx) => {
    await tx.$executeRaw`SELECT set_config('app.rls_bypass', 'on', true)`;
    return fn(tx);
  }, { timeout: 120000, maxWait: 10000 });
}

/** One demo account owning all 14 platforms, with staff per role and sample data per engine. */
export async function seedDemo(db, health) {
  registerEngineProvisioning();
  const existing = await db.user.findUnique({ where: { email: DEMO.ownerEmail } });
  if (existing) return 'demo already present';
  const ownerHash = await hash(DEMO.ownerPassword, ARGON);
  const staffHash = await hash(DEMO.staffPassword, ARGON);
  const pinHash = await hash(DEMO.pin, ARGON);
  const created = [];
  await bypass(db, async (tx) => {
    const account = await tx.account.create({ data: { name: 'Abacco Demo Holdings', email: DEMO.ownerEmail, country: 'US', currency: 'USD' } });
    const owner = await tx.user.create({ data: { accountId: account.id, email: DEMO.ownerEmail, name: 'Dana Owner', passwordHash: ownerHash, isOwner: true } });
    for (const type of Object.values(BUSINESS_TYPES)) {
      const { business, roles } = await provisionBusiness(tx, { accountId: account.id, ownerUserId: owner.id, type: type.key, name: `Demo ${type.name}`, country: 'US', currency: 'USD', timezone: 'America/New_York', email: `${type.slug}@demo.abacco.test`, planKey: type.engine === 'food' ? 'food-premium' : type.engine === 'retail' ? 'retail-premium' : 'trial' });
      await tx.userBusinessAccess.update({ where: { userId_businessId: { userId: owner.id, businessId: business.id } }, data: { pinHash } });
      // One staff user per non-owner role: <role>.<slug>@demo.abacco.test
      for (const [key, role] of Object.entries(roles)) {
        if (key === 'OWNER') continue;
        const u = await tx.user.create({ data: { accountId: account.id, email: `${key.toLowerCase()}.${type.slug}@demo.abacco.test`, name: `${role.name} (${type.name})`, passwordHash: staffHash } });
        await tx.userBusinessAccess.create({ data: { accountId: account.id, businessId: business.id, userId: u.id, roleId: role.id, pinHash } });
        await tx.staffProfile.create({ data: { accountId: account.id, businessId: business.id, userId: u.id, name: u.name, email: u.email, position: role.name, hourlyRateCents: 1800 } });
      }
      const seeder = DEMO_SEEDERS[type.key];
      if (seeder) await seeder(tx, { accountId: account.id, businessId: business.id, userId: owner.id, business, health });
      created.push({ key: type.key, business });
    }
  });
  // On top of each engine's demo, the platform's full sample menu / product list (50+ items), one business per transaction.
  let sampleItems = 0;
  for (const { key, business } of created) {
    const data = sampleCatalogFor(key);
    if (!data) continue;
    const stats = await bypass(db, (tx) => seedCatalog(tx, business, data));
    sampleItems += stats.products;
  }
  return { businesses: created.length, sampleItems, owner: DEMO.ownerEmail };
}
