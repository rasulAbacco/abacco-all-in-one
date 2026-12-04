import { mainDb } from '../../shared/db/mainClient.js';

/** Maintenance mode (Platform Admin → System). Cached 15 s. Auth stays open so admins can see the banner. */
let cache = { at: 0, value: null };
export async function getMaintenance() {
  if (Date.now() - cache.at < 15000) return cache.value;
  const row = await mainDb.platformSetting.findUnique({ where: { key: 'maintenance' } }).catch(() => null);
  cache = { at: Date.now(), value: row?.value?.enabled ? row.value : null };
  return cache.value;
}
export const resetMaintenanceCache = () => { cache = { at: 0, value: null }; };

export async function maintenanceMode(req, res, next) {
  const m = await getMaintenance();
  if (!m || req.path.startsWith('/auth')) return next();
  res.status(503).json({ error: { code: 'MAINTENANCE', message: m.message || 'Abacco is being updated. Please try again shortly.', requestId: req.id } });
}
