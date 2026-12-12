import { mount } from '../../api/v1/mount.js';
import { registerProvisioningHook } from '../../core/businesses/provisioning.service.js';
import { registerDashboardWidget } from '../../core/dashboard/dashboard.service.js';
import { priceLabelRoutes, pickingRoutes, marketplaceRoutes, serviceJobRoutes, tradeInRoutes, produceRoutes, retailReportRoutes } from './retail.routes.js';
import { provisionRetail } from './retail.provisioning.js';
import { RETAIL_DEMO } from './retail.demo.js';
import { quoteRoutes, tradeAccountRoutes } from './trade/trade.routes.js';
import { registerTradeHooks } from './trade/trade.hooks.js';

/** Retail engine: Supermarket, Hardware, Sports, Fruits & Vegetables. Core POS (scan, scale, hold, returns) lives in core. */
export const retailEngine = {
  key: 'retail',
  mount(v1) {
    mount(v1, '/retail/price-changes', priceLabelRoutes, { modules: ['priceLabels'] });
    mount(v1, '/retail/picking', pickingRoutes, { modules: ['picking'], sell: true });
    mount(v1, '/retail/marketplace', marketplaceRoutes, { modules: ['picking'] });
    mount(v1, '/retail/service-jobs', serviceJobRoutes, { modules: ['serviceJobs'], sell: true });
    mount(v1, '/retail/trade-ins', tradeInRoutes, { modules: ['tradeIns'], sell: true });
    mount(v1, '/retail/produce', produceRoutes, { modules: ['produce'] });
    mount(v1, '/retail/reports', retailReportRoutes, { modules: ['reports'], always: true });
    // Hardware trade counter: contractor accounts (terms, credit, statements) and quotes that turn into invoices.
    mount(v1, '/retail/trade-accounts', tradeAccountRoutes, { modules: ['tradeAccounts'] });
    mount(v1, '/retail/quotes', quoteRoutes, { modules: ['quotes'], sell: true });
  },
  register() {
    registerProvisioningHook('retail', provisionRetail);
    registerTradeHooks();
    registerDashboardWidget('retail', 'heldBills', (tx, ctx) => tx.order.count({ where: { businessId: ctx.businessId, status: 'HELD' } }));
    registerDashboardWidget('retail', 'expiringBatches', (tx, ctx) => (ctx.modules.includes('batches') ? tx.batch.count({ where: { businessId: ctx.businessId, remainingQty: { gt: 0 }, expiresAt: { lte: new Date(Date.now() + 7 * 86400000) } } }) : null));
    registerDashboardWidget('retail', 'openQuotes', (tx, ctx) => (ctx.modules.includes('quotes') ? tx.retailQuote.count({ where: { businessId: ctx.businessId, status: { in: ['draft', 'sent', 'accepted'] } } }) : null));
    registerDashboardWidget('retail', 'openServiceJobs', (tx, ctx) => (ctx.modules.includes('serviceJobs') ? tx.retailServiceJob.count({ where: { businessId: ctx.businessId, status: { notIn: ['collected', 'cancelled'] } } }) : null));
  },
  demo: RETAIL_DEMO,
};
