import { PLATFORM_SEEDS } from './prisma/seed/catalog/data/index.js';
import { expandItems } from './prisma/seed/catalog/catalog.seeder.js';
for (const d of Object.values(PLATFORM_SEEDS)) { const it = expandItems(d); console.log(d.slug.padEnd(20), it.length, 'mods', (d.modifierGroups||[]).length, 'imgs', it.filter(i=>i.opts.image).length); }
