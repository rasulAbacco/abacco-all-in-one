import { withSystem, withTenant } from '../../shared/db/transaction.js';
import { BUSINESS_TYPES } from '../../shared/config/businessTypes.js';
import { NotFoundError } from '../../shared/errors/index.js';
import { logger } from '../../shared/logger/index.js';
import { expandItems, sampleCatalogFor, seedCatalog } from './sampleCatalog.js';

const TIMEOUT = 120000;
const businessRow = (tx, businessId) => tx.business.findUnique({ where: { id: businessId }, select: { id: true, accountId: true, name: true, currency: true, type: true } });

/**
 * Sample menu / product list for a business (public service of the catalog feature). Loading is idempotent:
 * items the business already has (same SKU or name) are skipped, nothing is changed or deleted.
 */
export const catalogSampleService = {
  /** What the "Load sample menu" button offers for the current business. */
  async info(ctx) {
    const data = sampleCatalogFor(ctx.businessType);
    if (!data) return { data: { available: false, platform: BUSINESS_TYPES[ctx.businessType]?.name ?? null, items: 0, loaded: 0 } };
    const loaded = await withTenant(ctx, (tx) => tx.product.count({ where: { businessId: ctx.businessId, deletedAt: null, kind: { not: 'INGREDIENT' }, attributes: { path: ['seed'], equals: data.slug } } }));
    const items = expandItems(data).length;
    return { data: { available: true, platform: data.name, items, ingredients: (data.ingredients || []).length, loaded } };
  },

  /** Loads the sample catalog into the current business (Owner / Manager, catalog.product.manage). */
  async load(ctx) {
    const data = sampleCatalogFor(ctx.businessType);
    if (!data) throw new NotFoundError('Sample menu for this platform');
    const stats = await withTenant(ctx, async (tx) => {
      const business = await businessRow(tx, ctx.businessId);
      return seedCatalog(tx, business, data, { userId: ctx.userId });
    }, { timeout: TIMEOUT });
    return { data: { platform: data.name, ...stats } };
  },

  /**
   * Starter menu for a business that was just created ("Add business"). Runs in its own transaction after the
   * business is committed, so a failure here never blocks creating the business; the owner can retry from the menu.
   */
  async loadForNewBusiness(businessId, { userId = null } = {}) {
    try {
      return await withSystem(async (tx) => {
        const business = await businessRow(tx, businessId);
        const data = business && sampleCatalogFor(business.type);
        return data ? seedCatalog(tx, business, data, { userId }) : null;
      }, { timeout: TIMEOUT });
    } catch (err) {
      logger.warn({ err: { message: err.message, code: err.code }, businessId }, 'sample catalog load failed');
      return null;
    }
  },
};
