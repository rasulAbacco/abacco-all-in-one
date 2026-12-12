/**
 * Permission catalogue: <module>.<resource>.<action>. Pure data — synced to the frontend.
 * Roles hold lists of keys (wildcards allowed: "orders.*", "*") plus a level and limits.
 */
export const PERMISSIONS = {
  'dashboard.view': 'View dashboard',
  'catalog.product.view': 'View products', 'catalog.product.manage': 'Create/edit products', 'catalog.category.manage': 'Manage categories', 'catalog.price.change': 'Change prices', 'catalog.availability.toggle': 'Mark items available / 86',
  'inventory.stock.view': 'View stock', 'inventory.stock.adjust': 'Adjust stock', 'inventory.count.manage': 'Stock counts',
  'purchasing.supplier.manage': 'Manage suppliers', 'purchasing.po.view': 'View purchase orders', 'purchasing.po.manage': 'Create/edit purchase orders', 'purchasing.po.approve': 'Approve purchase orders', 'purchasing.receipt.create': 'Receive goods',
  'customers.customer.view': 'View customers', 'customers.customer.manage': 'Manage customers', 'crm.note.manage': 'Customer notes & feedback', 'loyalty.points.adjust': 'Adjust loyalty / dues', 'loyalty.giftcard.manage': 'Issue gift cards',
  'orders.order.view': 'View orders', 'orders.order.create': 'Ring up sales', 'orders.order.edit': 'Edit open orders', 'orders.order.hold': 'Hold / resume bills', 'orders.line.void': 'Void items after sending', 'orders.order.void': 'Void bills', 'orders.discount.apply': 'Apply discounts within limit', 'orders.discount.override': 'Discounts above limit', 'orders.price.override': 'Override prices', 'orders.line.comp': 'Comp items (on the house)', 'orders.refund.create': 'Refunds & returns',
  'payments.payment.take': 'Take payments', 'payments.payment.void': 'Void payments', 'payments.tip.adjust': 'Adjust tips after payment',
  'cash.session.open': 'Open register', 'cash.session.close': 'Close register', 'cash.session.view': 'View register sessions', 'cash.movement.create': 'Cash in / out / drops', 'cash.drawer.open': 'Open drawer (no sale)',
  'tax.rate.manage': 'Manage tax rates',
  'expenses.expense.view': 'View expenses', 'expenses.expense.manage': 'Record expenses', 'expenses.expense.approve': 'Approve expenses',
  'reports.sales.view': 'Sales reports', 'reports.inventory.view': 'Inventory reports', 'reports.staff.view': 'Staff reports', 'reports.finance.view': 'Finance / P&L', 'reports.export': 'Export reports',
  'staff.staff.view': 'View staff', 'staff.staff.manage': 'Manage staff', 'staff.time.clock': 'Clock in/out', 'staff.time.manage': 'Edit time entries', 'staff.shift.manage': 'Manage shifts', 'staff.leave.request': 'Request leave', 'staff.leave.approve': 'Approve leave',
  'users.user.view': 'View users', 'users.user.manage': 'Manage users', 'users.role.manage': 'Manage roles',
  'settings.business.manage': 'Business settings', 'settings.modules.manage': 'Enable modules', 'devices.device.manage': 'Devices & printers', 'integrations.manage': 'Integrations', 'subscription.manage': 'Subscription & billing',
  'audit.log.view': 'View audit log',
  'food.table.view': 'View tables', 'food.table.manage': 'Open/transfer/merge tables', 'food.floor.manage': 'Edit floor plan', 'food.kds.view': 'View kitchen display', 'food.kds.update': 'Bump kitchen tickets', 'food.reservation.manage': 'Reservations', 'food.recipe.manage': 'Recipes', 'food.waste.log': 'Log waste', 'food.delivery.manage': 'Delivery channels', 'food.idcheck.log': 'Age / ID checks', 'food.safety.log': 'Food safety logs', 'food.production.manage': 'Production batches', 'food.menu.manage': 'Menus, dayparts & limited items', 'food.tips.manage': 'Tip pooling & payouts', 'food.reports.view': 'Restaurant reports', 'food.settings.manage': 'Restaurant settings', 'food.happyhour.manage': 'Happy hours', 'food.keg.manage': 'Tap / change kegs', 'food.tab.overlimit': 'Go over a tab limit', 'food.combo.manage': 'Combo deals', 'food.produce.manage': 'Fresh produce & use-by', 'food.pickup.manage': 'Pickup screen: mark ready, call again, hand over',
  'promotions.manage': 'Promotions & coupons', 'retail.label.manage': 'Price changes & labels', 'retail.picking.manage': 'Picking', 'retail.service.manage': 'Service jobs', 'retail.tradein.manage': 'Trade-ins', 'retail.quote.manage': 'Quotes & estimates', 'retail.trade.manage': 'Trade accounts (terms & discounts)', 'retail.produce.log': 'Produce receiving & spoilage',
  'hotel.room.manage': 'Rooms & room types', 'hotel.reservation.manage': 'Room reservations', 'hotel.frontdesk.checkin': 'Check in / out', 'hotel.folio.post': 'Post folio charges', 'hotel.folio.adjust': 'Adjust folios', 'hotel.housekeeping.manage': 'Housekeeping',
  'liquor.licence.manage': 'Licences', 'liquor.route.manage': 'Routes', 'liquor.delivery.manage': 'Deliveries', 'liquor.excise.manage': 'Excise reports',
  'health.patient.view': 'View patient demographics', 'health.patient.manage': 'Register/edit patients', 'health.appointment.manage': 'Appointments', 'health.record.view': 'View clinical records', 'health.record.write': 'Write clinical records', 'health.billing.manage': 'Patient billing', 'health.phi.audit.view': 'PHI access log', 'health.breakglass': 'Break-glass access',
};

export const PERMISSION_KEYS = Object.keys(PERMISSIONS);

/** True if `granted` (list with wildcards) covers `required`. */
export function hasPermission(granted = [], required) {
  if (!required) return true;
  for (const g of granted) {
    if (g === '*' || g === required) return true;
    if (g.endsWith('.*') && required.startsWith(g.slice(0, -1))) return true;
  }
  return false;
}

const CASHIER = ['dashboard.view', 'catalog.product.view', 'orders.order.view', 'orders.order.create', 'orders.order.hold', 'orders.discount.apply', 'payments.payment.take', 'cash.session.open', 'cash.session.close', 'cash.movement.create', 'customers.customer.view', 'customers.customer.manage', 'staff.time.clock', 'staff.leave.request', 'inventory.stock.view', 'retail.quote.manage'];

/** Default roles. Platform roles are created per business from BUSINESS_TYPES[type].roles. */
export const DEFAULT_ROLES = {
  OWNER: { name: 'Owner (Super Admin)', level: 90, permissions: ['*'], limits: { maxDiscountPercent: 100 } },
  ADMIN: { name: 'Admin', level: 80, permissions: ['*'], limits: { maxDiscountPercent: 100 } },
  MANAGER: {
    name: 'Manager', level: 60,
    permissions: ['dashboard.*', 'catalog.*', 'inventory.*', 'purchasing.*', 'customers.*', 'crm.*', 'loyalty.*', 'orders.*', 'payments.*', 'cash.*', 'expenses.*', 'reports.*', 'staff.*', 'users.user.view', 'audit.log.view', 'promotions.*', 'food.*', 'retail.*', 'hotel.*', 'liquor.*', 'devices.device.manage'],
    limits: { maxDiscountPercent: 50 },
  },
  CASHIER: { name: 'Cashier', level: 20, permissions: CASHIER, limits: { maxDiscountPercent: 10 } },
  WAITER: { name: 'Waiter / server', level: 20, permissions: [...CASHIER, 'food.table.view', 'food.table.manage', 'food.kds.view', 'food.reservation.manage'], limits: { maxDiscountPercent: 5 } },
  BARTENDER: { name: 'Bartender', level: 20, permissions: [...CASHIER, 'food.table.view', 'food.table.manage', 'food.kds.view', 'food.kds.update', 'food.idcheck.log', 'food.keg.manage', 'food.waste.log'], limits: { maxDiscountPercent: 5 } },
  JUICER: { name: 'Juice maker', level: 20, permissions: [...CASHIER, 'food.kds.view', 'food.kds.update', 'food.waste.log', 'food.produce.manage'], limits: { maxDiscountPercent: 5 } },
  // Fast food crew: till, kitchen screen (bump), pickup counter (mark ready, call again, hand over) and waste.
  CREW: { name: 'Crew member', level: 20, permissions: [...CASHIER, 'food.kds.view', 'food.kds.update', 'food.pickup.manage', 'food.waste.log'], limits: { maxDiscountPercent: 5 } },
  BARISTA: { name: 'Barista', level: 20, permissions: [...CASHIER, 'food.kds.view', 'food.kds.update', 'food.waste.log'], limits: { maxDiscountPercent: 5 } },
  CHEF: { name: 'Chef / kitchen', level: 30, permissions: ['dashboard.view', 'food.kds.view', 'food.kds.update', 'food.recipe.manage', 'food.waste.log', 'food.safety.log', 'food.production.manage', 'food.menu.manage', 'inventory.stock.view', 'catalog.availability.toggle', 'staff.time.clock'], limits: {} },
  STOCK_CLERK: { name: 'Stock clerk', level: 30, permissions: ['dashboard.view', 'catalog.product.view', 'inventory.*', 'purchasing.po.view', 'purchasing.receipt.create', 'retail.label.manage', 'retail.produce.log', 'retail.picking.manage', 'staff.time.clock'], limits: {} },
  FRONT_DESK: { name: 'Front desk', level: 30, permissions: [...CASHIER, 'hotel.reservation.manage', 'hotel.frontdesk.checkin', 'hotel.folio.post', 'hotel.housekeeping.manage'], limits: { maxDiscountPercent: 10 } },
  HOUSEKEEPER: { name: 'Housekeeper', level: 10, permissions: ['hotel.housekeeping.manage', 'staff.time.clock'], limits: {} },
  SALES_REP: { name: 'Sales rep', level: 30, permissions: [...CASHIER, 'liquor.delivery.manage'], limits: { maxDiscountPercent: 5 } },
  DRIVER: { name: 'Driver', level: 10, permissions: ['liquor.delivery.manage', 'staff.time.clock'], limits: {} },
  PROVIDER: { name: 'Provider (doctor/dentist)', level: 50, permissions: ['dashboard.view', 'health.patient.view', 'health.patient.manage', 'health.appointment.manage', 'health.record.view', 'health.record.write', 'health.breakglass', 'staff.time.clock'], limits: {} },
  NURSE: { name: 'Nurse / assistant', level: 30, permissions: ['dashboard.view', 'health.patient.view', 'health.appointment.manage', 'health.record.view', 'health.record.write', 'staff.time.clock'], limits: {} },
  RECEPTIONIST: { name: 'Receptionist', level: 20, permissions: ['dashboard.view', 'health.patient.view', 'health.patient.manage', 'health.appointment.manage', 'health.billing.manage', 'staff.time.clock'], limits: {} },
  BILLING_CLERK: { name: 'Billing clerk', level: 30, permissions: ['dashboard.view', 'health.patient.view', 'health.billing.manage', 'reports.finance.view', 'staff.time.clock'], limits: {} },
};
