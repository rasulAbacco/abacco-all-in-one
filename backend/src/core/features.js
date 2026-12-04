/** Core business features, registered in mount order. Each tuple: [path, router, { modules, sell, always }]. */
import { taxRoutes } from './tax/tax.routes.js';
import { catalogRoutes } from './catalog/catalog.routes.js';
import { inventoryRoutes } from './inventory/inventory.routes.js';
import { vendorsRoutes } from './vendors/vendors.routes.js';
import { purchasingRoutes } from './purchasing/purchasing.routes.js';
import { customersRoutes } from './customers/customers.routes.js';
import { crmRoutes } from './crm/crm.routes.js';
import { ordersRoutes } from './orders/orders.routes.js';
import { paymentsRoutes } from './payments/payments.routes.js';
import { invoicesRoutes } from './invoices/invoices.routes.js';
import { cashRoutes } from './cash-register/cash.routes.js';
import { expensesRoutes } from './expenses/expenses.routes.js';
import { staffRoutes } from './staff/staff.routes.js';
import { reportsRoutes } from './reports/reports.routes.js';
import { branchesRoutes } from './businesses/branches.routes.js';
import { integrationsRoutes } from '../integrations/integration-hub/integrations.routes.js';
import { dashboardRoutes } from './dashboard/dashboard.routes.js';
import { devicesRoutes } from './devices/devices.routes.js';
import { filesRoutes } from './files/files.routes.js';
import { importExportRoutes } from './import-export/importExport.routes.js';
import { supportRoutes } from './support/support.routes.js';
import { promotionsRoutes } from './billing/promotions.routes.js';

export function coreFeatureMounts() {
  return [
    ['/tax', taxRoutes, { modules: ['tax', 'orders'] }],
    ['/catalog', catalogRoutes, { modules: ['catalog', 'orders'] }],
    ['/inventory', inventoryRoutes, { modules: ['inventory'] }],
    ['/suppliers', vendorsRoutes, { modules: ['purchasing'] }],
    ['/purchasing', purchasingRoutes, { modules: ['purchasing'] }],
    ['/customers', customersRoutes, { modules: ['customers'] }],
    ['/crm', crmRoutes, { modules: ['crm', 'customers'] }],
    ['/orders', ordersRoutes, { modules: ['orders'], sell: true }],
    ['/promotions', promotionsRoutes, { modules: ['promotions'], sell: true }],
    ['/payments', paymentsRoutes, { modules: ['orders', 'payments'], sell: true }],
    ['/invoices', invoicesRoutes, { modules: ['orders', 'billing'] }],
    ['/cash', cashRoutes, { modules: ['cash', 'orders'], sell: true }],
    ['/expenses', expensesRoutes, { modules: ['expenses'] }],
    ['/staff', staffRoutes, { modules: ['staff'], sell: true }],
    ['/reports', reportsRoutes, { modules: ['reports'], always: true }],
    ['/dashboard', dashboardRoutes, { always: true }],
    ['/devices', devicesRoutes, { modules: ['devices'] }],
    ['/files', filesRoutes, { modules: ['files'] }],
    ['/integrations', integrationsRoutes, { modules: ['integrations'] }],
    ['/branches', branchesRoutes, { modules: ['multiBranch'] }],
    ['/import-export', importExportRoutes, { modules: ['importExport'], always: true }],
    ['/support', supportRoutes, { always: true }],
  ];
}
