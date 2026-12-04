import { mount } from '../../api/v1/mount.js';
import { registerProvisioningHook } from '../../core/businesses/provisioning.service.js';
import { registerDashboardWidget } from '../../core/dashboard/dashboard.service.js';
import { registerOrderHook } from '../../core/orders/orders.hooks.js';
import { roomRoutes, hotelReservationRoutes, housekeepingRoutes, licenceRoutes, liquorRouteRoutes, deliveryRoutes, exciseRoutes } from './special.routes.js';
import { provisionSpecial } from './special.provisioning.js';
import { SPECIAL_DEMO } from './special.demo.js';
import { assertLicensedSale } from './liquor/licences.service.js';
import { licenceExpiryAlerts } from './liquor/licences.jobs.js';
import { registerJob } from '../../jobs/registry.js';
import { asDate, businessToday } from './hotel/hotel.dates.js';

/** Special engine: Hotel and Liquor wholesaler. */
export const specialEngine = {
  key: 'special',
  mount(v1) {
    mount(v1, '/hotel/rooms', roomRoutes, { modules: ['hotelRooms'] });
    mount(v1, '/hotel/reservations', hotelReservationRoutes, { modules: ['hotelReservations'], sell: true });
    mount(v1, '/hotel/housekeeping', housekeepingRoutes, { modules: ['housekeeping'] });
    mount(v1, '/liquor/licences', licenceRoutes, { modules: ['liquorLicences'] });
    mount(v1, '/liquor/routes', liquorRouteRoutes, { modules: ['liquorRoutes'] });
    mount(v1, '/liquor/deliveries', deliveryRoutes, { modules: ['liquorDeliveries'] });
    mount(v1, '/liquor/excise', exciseRoutes, { modules: ['exciseReports'] });
  },
  register() {
    registerProvisioningHook('special', provisionSpecial);
    registerJob({ name: 'liquor-licence-expiry', everyMinutes: 24 * 60, run: licenceExpiryAlerts });
    // Licence checks on create and again when the sale is paid (the customer may change in between).
    registerOrderHook('beforeCreate', 'special', (tx, ctx, input) => assertLicensedSale(tx, ctx, input.customerId));
    registerOrderHook('afterPaid', 'special', (tx, ctx, order) => assertLicensedSale(tx, ctx, order.customerId));
    registerOrderHook('afterPaid', 'special', async (tx, ctx, order) => {
      if (order.meta?.folioId) await tx.hotelFolio.updateMany({ where: { id: order.meta.folioId, businessId: ctx.businessId }, data: { status: 'settled', balanceCents: 0 } });
    });

    registerDashboardWidget('special', 'occupancy', async (tx, ctx) => {
      if (!ctx.modules.includes('hotelRooms')) return null;
      const rows = await tx.hotelRoom.groupBy({ by: ['status'], where: { businessId: ctx.businessId, isActive: true }, _count: true });
      const counts = Object.fromEntries(rows.map((r) => [r.status, r._count]));
      const total = rows.reduce((a, r) => a + r._count, 0);
      return { ...counts, total, occupancyPercent: total ? Math.round(((counts.OCCUPIED || 0) / total) * 1000) / 10 : 0 };
    });
    registerDashboardWidget('special', 'arrivalsToday', (tx, ctx) => (ctx.modules.includes('hotelReservations') ? tx.hotelReservation.count({ where: { businessId: ctx.businessId, status: 'CONFIRMED', arrival: asDate(businessToday(ctx)) } }) : null));
    registerDashboardWidget('special', 'licencesExpiring30d', (tx, ctx) => (ctx.modules.includes('liquorLicences') ? tx.liquorLicence.count({ where: { businessId: ctx.businessId, status: 'active', expiresOn: { lte: new Date(Date.now() + 30 * 86400000) } } }) : null));
    registerDashboardWidget('special', 'deliveriesToday', (tx, ctx) => (ctx.modules.includes('liquorDeliveries') ? tx.liquorDelivery.count({ where: { businessId: ctx.businessId, scheduledOn: asDate(businessToday(ctx)), status: { in: ['scheduled', 'out_for_delivery'] } } }) : null));
  },
  demo: SPECIAL_DEMO,
};
