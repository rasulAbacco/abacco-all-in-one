import { withSystem } from '../../shared/db/transaction.js';
import { NotFoundError } from '../../shared/errors/index.js';
import { resetMaintenanceCache } from './maintenance.middleware.js';
import { platformAudit } from '../shared/platformAudit.js';

/** Maintenance mode, feature flags, integration providers and platform settings. Secrets are never stored here. */
export const systemService = {
  maintenance: () => withSystem(async (tx) => ({ data: (await tx.platformSetting.findUnique({ where: { key: 'maintenance' } }))?.value ?? { enabled: false } })),
  setMaintenance: (req, value) => withSystem(async (tx) => {
    const row = await tx.platformSetting.upsert({ where: { key: 'maintenance' }, update: { value }, create: { key: 'maintenance', value } });
    await platformAudit(tx, req, value.enabled ? 'maintenance.enabled' : 'maintenance.disabled', { targetType: 'setting', targetId: 'maintenance', details: value });
    resetMaintenanceCache();
    return { data: row.value };
  }),
  flags: () => withSystem(async (tx) => ({ data: await tx.featureFlag.findMany({ orderBy: { key: 'asc' } }) })),
  setFlag: (req, key, input) => withSystem(async (tx) => {
    const row = await tx.featureFlag.upsert({ where: { key }, update: input, create: { key, ...input } });
    await platformAudit(tx, req, 'flag.updated', { targetType: 'feature_flag', targetId: key, details: input });
    return { data: row };
  }),
  integrations: () => withSystem(async (tx) => ({ data: await tx.integrationProvider.findMany({ orderBy: [{ category: 'asc' }, { key: 'asc' }] }) })),
  setIntegration: (req, key, input) => withSystem(async (tx) => {
    if (!(await tx.integrationProvider.findUnique({ where: { key } }))) throw new NotFoundError('Integration');
    const row = await tx.integrationProvider.update({ where: { key }, data: input });
    await platformAudit(tx, req, 'integration.updated', { targetType: 'integration', targetId: key, details: { status: input.status } });
    return { data: row };
  }),
  settings: () => withSystem(async (tx) => ({ data: await tx.platformSetting.findMany({ orderBy: { key: 'asc' } }) })),
  setSetting: (req, key, value) => withSystem(async (tx) => {
    const row = await tx.platformSetting.upsert({ where: { key }, update: { value }, create: { key, value } });
    await platformAudit(tx, req, 'setting.updated', { targetType: 'setting', targetId: key });
    if (key === 'maintenance') resetMaintenanceCache();
    return { data: row };
  }),
};
