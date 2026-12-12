/**
 * Sidebar menu generated from the business's enabled modules and the user's permissions (config-driven:
 * one app, 15 platforms). `any` = shown if any module is enabled; `perm` = any of these permissions;
 * `engines` = only for these engines; `counter` = only for platforms whose config has that counterService feature;
 * `bar` = only for platforms whose config has that barService feature (Pub & bar);
 * `juice` = only for platforms whose config has that juiceService feature (Juice center).
 * `pickup` = only for platforms with a pickup screen (config pickupScreen, or the counter pickup board);
 * `combos` = only for platforms whose config has comboDeals (Juice center, Fast food).
 * `icon` is a key of shared/ui/icons.jsx (react-icons), so this file stays plain data.
 * Labels can be renamed per platform with typeConfig.labels (e.g. Products → Menu, Customers → Guests).
 */
export const NAV = [
  { section: 'Sell' },
  { to: '/pos', label: 'POS', icon: 'receipt', any: ['orders'], perm: ['orders.order.create'], posModes: ['retail', 'counter', 'restaurant'] },
  { to: '/tables', label: 'Tables', icon: 'tables', any: ['tables'], perm: ['food.table.view'] },
  { to: '/kitchen', label: 'Kitchen display', icon: 'chef', any: ['kds'], perm: ['food.kds.view'] },
  // Pickup screen (Fast food, Coffee shop, Juice center, Restaurant and Pub & bar takeaway): the staff pickup counter and
  // the customer order-status TV (Preparing → Ready, chime + spoken number); shown only when the platform config has it.
  { to: '/pickup/counter', label: 'Pickup counter', icon: 'handover', any: ['orders'], perm: ['food.pickup.manage', 'food.kds.update', 'orders.order.create'], engines: ['food'], pickup: true },
  { to: '/pickup', label: 'Pickup screen (TV)', icon: 'monitor', any: ['orders'], perm: ['orders.order.view', 'food.kds.view', 'food.pickup.manage'], engines: ['food'], pickup: true },
  { to: '/billing', label: 'Billing', icon: 'card', any: ['tables', 'tabs'], perm: ['payments.payment.take'], engines: ['food'] },
  { to: '/reservations', label: 'Reservations', icon: 'calendarDays', any: ['reservations'], perm: ['food.reservation.manage'] },
  { to: '/hotel/front-desk', label: 'Front desk', icon: 'bell', any: ['hotelReservations'], perm: ['hotel.frontdesk.checkin', 'hotel.reservation.manage'] },
  { to: '/hotel/rooms', label: 'Rooms', icon: 'bed', any: ['hotelRooms'], perm: ['hotel.room.manage', 'hotel.frontdesk.checkin', 'hotel.housekeeping.manage'] },
  { to: '/hotel/housekeeping', label: 'Housekeeping', icon: 'sparkles', any: ['housekeeping'], perm: ['hotel.housekeeping.manage'] },
  { to: '/health/schedule', label: 'Schedule', icon: 'calendarDays', any: ['appointments'], perm: ['health.appointment.manage'] },
  { to: '/health/patients', label: 'Patients', icon: 'stethoscope', any: ['patients'], perm: ['health.patient.view'] },
  { to: '/health/beds', label: 'Beds', icon: 'bed', any: ['admissions'], perm: ['health.record.view'] },
  { to: '/health/billing', label: 'Patient billing', icon: 'card', any: ['healthBilling'], perm: ['health.billing.manage'] },
  { to: '/orders', label: 'Sales & returns', icon: 'file', any: ['orders'], perm: ['orders.order.view'] },
  { to: '/cash', label: 'Cash register', icon: 'cash', any: ['cash'], perm: ['cash.session.open'] },
  { to: '/liquor/deliveries', label: 'Deliveries', icon: 'truck', any: ['liquorDeliveries'], perm: ['liquor.delivery.manage'] },
  { to: '/retail/picking', label: 'Online orders', icon: 'basket', any: ['picking'], perm: ['retail.picking.manage'] },
  // Trade counter (Hardware store): quotes → invoices.
  { to: '/retail/quotes', label: 'Quotes', icon: 'clipboard', any: ['quotes'], perm: ['retail.quote.manage'] },
  { to: '/retail/service-jobs', label: 'Service jobs', icon: 'wrench', any: ['serviceJobs'], perm: ['retail.service.manage'] },
  { to: '/retail/trade-ins', label: 'Trade-ins', icon: 'repeat', any: ['tradeIns'], perm: ['retail.tradein.manage'] },
  { section: 'Manage' },
  { to: '/products', label: 'Products', labelKey: 'products', icon: 'package', any: ['catalog'], perm: ['catalog.product.view'], hideFor: ['health'] },
  { to: '/categories', label: 'Categories', icon: 'folders', any: ['catalog'], perm: ['catalog.category.manage', 'catalog.product.manage'], hideFor: ['health'] },
  { to: '/inventory', label: 'Inventory', icon: 'chart', any: ['inventory'], perm: ['inventory.stock.view'] },
  { to: '/suppliers', label: 'Suppliers', icon: 'factory', any: ['purchasing'], perm: ['purchasing.po.view', 'purchasing.supplier.manage'] },
  { to: '/purchasing', label: 'Purchase orders', icon: 'clipboard', any: ['purchasing'], perm: ['purchasing.po.view'] },
  { to: '/customers', label: 'Customers', labelKey: 'customers', icon: 'users', any: ['customers'], perm: ['customers.customer.view'], hideFor: ['health'] },
  { to: '/loyalty', label: 'Loyalty & gift cards', icon: 'gift', any: ['loyalty'], perm: ['loyalty.giftcard.manage', 'loyalty.points.adjust'] },
  { to: '/house-accounts', label: 'House accounts', icon: 'wallet', any: ['houseAccounts'], perm: ['customers.customer.view'] },
  { to: '/retail/trade-accounts', label: 'Trade accounts', icon: 'building', any: ['tradeAccounts'], perm: ['customers.customer.view'] },
  { to: '/liquor/licences', label: 'Licences', icon: 'scroll', any: ['liquorLicences'], perm: ['liquor.licence.manage'] },
  { to: '/liquor/excise', label: 'Excise reports', icon: 'calculator', any: ['exciseReports'], perm: ['liquor.excise.manage'] },
  { to: '/retail/produce', label: 'Produce', icon: 'produce', any: ['produce'], perm: ['retail.produce.log'] },
  { to: '/retail/price-changes', label: 'Price changes', icon: 'tag', any: ['priceLabels'], perm: ['retail.label.manage'] },
  { to: '/promotions', label: 'Promotions & coupons', icon: 'percent', any: ['promotions'], perm: ['promotions.manage'] },
  { to: '/food/menus', label: 'Menu & availability', icon: 'book', any: ['catalog'], perm: ['food.menu.manage', 'catalog.availability.toggle'], engines: ['food'] },
  // Bar service (Pub & bar): happy-hour prices and stock by measure (bottles / kegs in ml, kegs on tap, shelf counts).
  { to: '/food/happy-hours', label: 'Happy hours', icon: 'clock', any: ['orders'], perm: ['food.happyhour.manage', 'reports.sales.view'], engines: ['food'], bar: 'happyHour' },
  { to: '/food/bar-stock', label: 'Bar stock', icon: 'beer', any: ['inventory'], perm: ['inventory.stock.view', 'food.keg.manage'], engines: ['food'], bar: 'measures' },
  // Juice service (Juice center): fresh produce by weight with use-by dates and waste. Combo / meal deals: comboDeals.
  { to: '/food/produce', label: 'Fruit stock', icon: 'produce', any: ['inventory'], perm: ['inventory.stock.view', 'food.produce.manage'], engines: ['food'], juice: 'produce' },
  { to: '/food/combos', label: 'Combo deals', icon: 'gift', any: ['catalog'], perm: ['food.combo.manage'], engines: ['food'], combos: true },
  { to: '/food/recipes', label: 'Recipes & costing', icon: 'notebook', any: ['recipes'], perm: ['food.recipe.manage'] },
  { to: '/food/waste', label: 'Waste log', icon: 'trash', any: ['waste'], perm: ['food.waste.log', 'reports.inventory.view'] },
  { to: '/food/safety', label: 'Food safety', icon: 'thermometer', any: ['foodSafety'], perm: ['food.safety.log'] },
  { to: '/food/delivery', label: 'Delivery channels', icon: 'bike', any: ['delivery'], perm: ['food.delivery.manage', 'reports.sales.view'] },
  { to: '/food/tips', label: 'Tips', icon: 'coins', any: ['staff'], perm: ['food.tips.manage', 'reports.staff.view'], engines: ['food'] },
  { to: '/retail/lanes', label: 'Lanes & cashiers', icon: 'gauge', any: ['reports'], perm: ['reports.staff.view', 'reports.sales.view'], engines: ['retail'] },
  { to: '/expenses', label: 'Expenses', icon: 'wallet', any: ['expenses'], perm: ['expenses.expense.manage', 'expenses.expense.view'] },
  { to: '/staff', label: 'Staff & time', icon: 'timer', any: ['staff'], perm: ['staff.time.clock'] },
  { to: '/staff/shifts', label: 'Shifts & leave', icon: 'calendarDays', any: ['shifts'], perm: ['staff.shift.manage', 'staff.leave.request', 'staff.leave.approve'] },
  { section: 'Insights' },
  { to: '/reports', label: 'Reports', icon: 'trending', any: ['reports'], perm: ['reports.sales.view', 'reports.finance.view'] },
  { to: '/analytics', label: 'Advanced analytics', icon: 'chartPie', any: ['advancedReports'], perm: ['reports.sales.view'] },
  { to: '/food/juice-reports', label: 'Juice reports', icon: 'produce', any: ['reports'], perm: ['food.reports.view', 'reports.inventory.view'], engines: ['food'], juice: 'produce' },
  { to: '/food/cafe-reports', label: 'Café reports', labelKey: 'counterReports', icon: 'coffee', any: ['reports'], perm: ['food.reports.view', 'reports.sales.view'], engines: ['food'], counter: 'callNumbers' },
  { to: '/food/reports', label: 'Restaurant reports', labelKey: 'foodReports', icon: 'utensils', any: ['reports'], perm: ['food.reports.view'], engines: ['food'] },
  { to: '/health/compliance', label: 'PHI access log', icon: 'shield', any: ['healthCompliance'], perm: ['health.phi.audit.view'] },
  { section: 'Admin' },
  { to: '/users', label: 'Users & roles', icon: 'key', perm: ['users.user.manage', 'users.user.view'] },
  { to: '/settings', label: 'Settings', icon: 'settings', perm: ['settings.business.manage', 'tax.rate.manage'] },
  { to: '/integrations', label: 'Integrations', icon: 'plug', any: ['integrations'], perm: ['integrations.manage', 'settings.business.manage'] },
  { to: '/branches', label: 'Branches', icon: 'network', any: ['multiBranch'], perm: ['reports.sales.view'] },
  { to: '/subscription', label: 'Plan & billing', icon: 'card', perm: ['subscription.manage'] },
  { to: '/food/settings', label: 'Restaurant settings', labelKey: 'foodSettings', icon: 'utensils', any: ['orders'], perm: ['food.settings.manage'], engines: ['food'] },
  { to: '/food/kitchen-setup', label: 'Kitchen setup', icon: 'flame', any: ['kds'], perm: ['food.floor.manage'] },
  { to: '/food/kiosk', label: 'Kiosk & QR ordering', icon: 'scan', any: ['kiosk'], perm: ['food.settings.manage'], engines: ['food'] },
];

export function navFor(ent, can) {
  if (!ent) return [];
  const mods = new Set(ent.modules || []);
  const posMode = ent.typeConfig?.posMode;
  const items = NAV.filter((n) => n.section || ((!n.any || n.any.some((m) => mods.has(m)))
    && (!n.perm || n.perm.some(can))
    && (!n.posModes || n.posModes.includes(posMode))
    && (!n.hideFor || !n.hideFor.includes(ent.engine))
    && (!n.engines || n.engines.includes(ent.engine))
    && (!n.counter || !!ent.typeConfig?.counterService?.[n.counter])
    && (!n.bar || !!ent.typeConfig?.barService?.[n.bar])
    && (!n.juice || !!ent.typeConfig?.juiceService?.[n.juice])
    && (!n.pickup || !!(ent.typeConfig?.pickupScreen || ent.typeConfig?.counterService?.pickupBoard))
    && (!n.combos || !!(ent.typeConfig?.comboDeals || ent.typeConfig?.juiceService?.combos))))
    .map((n) => (n.labelKey && ent.labels?.[n.labelKey] ? { ...n, label: ent.labels[n.labelKey] } : n));
  // drop empty sections
  return items.filter((n, i) => !n.section || (items[i + 1] && !items[i + 1].section));
}
