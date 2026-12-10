import { Badge } from '../../shared/ui/index.jsx';
import { createElement as h } from 'react';
import { SampleDataButton } from '../../core/catalog/components/SampleDataButton.jsx';

/** Basic CRUD screens for all platforms (Phase 2 "basic" scope), config only. */
const cat = { path: '/catalog/categories' };
const yes = (v) => (v ? 'Yes' : '');
const dateOnly = (v) => (v ? String(v).slice(0, 10) : '');
const statusBadge = (v) => h(Badge, { tone: ['OK', 'active', 'ACTIVE', 'approved', 'delivered', 'paid', 'VACANT_CLEAN'].includes(v) ? 'green' : ['LOW', 'pending', 'scheduled', 'VACANT_DIRTY'].includes(v) ? 'amber' : ['OUT', 'void', 'rejected', 'OUT_OF_ORDER', 'expired'].includes(v) ? 'red' : 'slate' }, v);

export const RESOURCES = {
  products: {
    title: 'Products', singular: 'product', endpoint: '/catalog/products', searchParam: 'q', query: { limit: 200 }, createPerm: 'catalog.product.manage',
    actions: h(SampleDataButton, { reloadOnDone: true }),
    columns: [{ key: 'imageUrl', label: '', image: true }, { key: 'name', label: 'Name' }, { key: 'sku', label: 'SKU' }, { key: 'barcode', label: 'Barcode' }, { key: 'priceCents', label: 'Price', money: true }, { key: 'stock', label: 'Stock', right: true }, { key: 'isQuickKey', label: 'Quick key', render: (r) => yes(r.isQuickKey) }],
    fields: [
      { key: 'name', label: 'Name', required: true, wide: true }, { key: 'imageUrl', label: 'Picture (shown on the till)', type: 'image', entity: 'product-image', wide: true },
      { key: 'categoryId', label: 'Category', type: 'select', optionsFrom: cat },
      { key: 'kind', label: 'Kind', type: 'select', options: ['GOODS', 'MENU_ITEM', 'SERVICE', 'INGREDIENT'].map((v) => ({ value: v, label: v.replace('_', ' ').toLowerCase() })) },
      { key: 'priceCents', label: 'Price', type: 'money', required: true }, { key: 'costCents', label: 'Cost', type: 'money' },
      { key: 'sku', label: 'SKU' }, { key: 'barcode', label: 'Barcode (UPC/EAN)' }, { key: 'plu', label: 'PLU (scale items)' }, { key: 'shortCode', label: 'Short code' },
      { key: 'unit', label: 'Unit', type: 'select', options: ['each', 'kg', 'g', 'lb', 'l', 'm'].map((v) => ({ value: v, label: v })) },
      { key: 'lowStockThreshold', label: 'Low-stock alert at', type: 'number' }, { key: 'openingStock', label: 'Opening stock (new only)', type: 'number' },
      { key: 'soldByWeight', label: 'Sold by weight', type: 'checkbox' }, { key: 'isQuickKey', label: 'Quick key on POS', type: 'checkbox' }, { key: 'trackStock', label: 'Track stock', type: 'checkbox' },
    ],
    defaults: { kind: 'GOODS', unit: 'each', trackStock: true },
    toUpdate: ({ openingStock: _o, ...b }) => b,
    // US grocery details (retail engine, US dollars): benefits eligibility, age limit, deposits, shelf and origin.
    extraFields: (ent) => (ent?.engine === 'retail' && ent?.currency === 'USD' ? [
      { key: 'sec-us', section: 'Grocery details (US)' },
      { key: 'attr-snap', attr: 'snap', label: 'SNAP eligible (EBT food)', type: 'checkbox' }, { key: 'attr-wic', attr: 'wic', label: 'WIC approved', type: 'checkbox' },
      { key: 'ageRestricted', label: 'Minimum age to buy (e.g. 21)', type: 'number' },
      { key: 'attr-dep', attr: 'depositProductId', label: 'Container deposit', type: 'select', placeholder: 'None', optionsFrom: { path: '/catalog/products', query: { limit: 200 }, filter: (x) => x.attributes?.role === 'deposit', label: (x) => `${x.name}` } },
      { key: 'attr-depu', attr: 'depositUnits', label: 'Containers per unit (e.g. 6 for a six-pack)', type: 'number' },
      { key: 'attr-aisle', attr: 'aisle', label: 'Aisle / shelf' }, { key: 'attr-origin', attr: 'origin', label: 'Country of origin (COOL)' },
      { key: 'attr-organic', attr: 'organic', label: 'Organic', type: 'checkbox' }, { key: 'attr-local', attr: 'local', label: 'Local', type: 'checkbox' },
    ] : []),
  },
  categories: {
    title: 'Categories', singular: 'category', endpoint: '/catalog/categories', createPerm: 'catalog.category.manage',
    columns: [{ key: 'name', label: 'Name' }, { key: 'color', label: 'Colour', render: (r) => h('span', { className: 'inline-block h-4 w-8 rounded', style: { background: r.color || '#e2e8f0' } }) }, { key: 'sortOrder', label: 'Order', right: true }, { key: 'isActive', label: 'Active', render: (r) => yes(r.isActive) }],
    fields: [{ key: 'name', label: 'Name', required: true }, { key: 'parentId', label: 'Parent', type: 'select', optionsFrom: cat }, { key: 'color', label: 'Colour (#hex)' }, { key: 'sortOrder', label: 'Sort order', type: 'number' }, { key: 'isActive', label: 'Active', type: 'checkbox' }],
    defaults: { isActive: true, sortOrder: 0 },
  },
  inventory: {
    title: 'Inventory', endpoint: '/inventory/levels', rowKey: 'productId', editable: false,
    columns: [{ key: 'name', label: 'Product' }, { key: 'categoryName', label: 'Category' }, { key: 'quantity', label: 'On hand', right: true }, { key: 'lowStockThreshold', label: 'Alert at', right: true }, { key: 'valueCents', label: 'Value', money: true }, { key: 'status', label: 'Status', render: (r) => statusBadge(r.status) }],
  },
  customers: {
    title: 'Customers', singular: 'customer', endpoint: '/customers', searchParam: 'q', createPerm: 'customers.customer.manage',
    columns: [{ key: 'name', label: 'Name' }, { key: 'phone', label: 'Phone' }, { key: 'email', label: 'Email' }, { key: 'loyaltyPoints', label: 'Points', right: true }, { key: 'houseBalanceCents', label: 'Owes', money: true }],
    rowLink: (r) => `/customers/${r.id}`,
    fields: [{ key: 'name', label: 'Name', required: true }, { key: 'phone', label: 'Phone' }, { key: 'email', label: 'Email', type: 'email' }, { key: 'company', label: 'Company' }, { key: 'creditLimitCents', label: 'House account limit', type: 'money' }, { key: 'marketingConsent', label: 'Marketing consent', type: 'checkbox' }],
  },
  suppliers: {
    title: 'Suppliers', singular: 'supplier', endpoint: '/suppliers', searchParam: 'q', createPerm: 'purchasing.supplier.manage',
    columns: [{ key: 'name', label: 'Name' }, { key: 'contactName', label: 'Contact' }, { key: 'phone', label: 'Phone' }, { key: 'email', label: 'Email' }, { key: 'paymentTerms', label: 'Terms' }],
    fields: [{ key: 'name', label: 'Name', required: true }, { key: 'contactName', label: 'Contact' }, { key: 'phone', label: 'Phone' }, { key: 'email', label: 'Email', type: 'email' }, { key: 'paymentTerms', label: 'Payment terms' }, { key: 'taxId', label: 'Tax ID' }, { key: 'address', label: 'Address', wide: true }],
  },
  purchasing: {
    title: 'Purchase orders', endpoint: '/purchasing/orders', editable: false,
    columns: [{ key: 'number', label: 'PO' }, { key: 'status', label: 'Status', render: (r) => statusBadge(r.status) }, { key: 'totalCents', label: 'Total', money: true }, { key: 'expectedAt', label: 'Expected', render: (r) => dateOnly(r.expectedAt) }],
  },
  expenses: {
    title: 'Expenses', singular: 'expense', endpoint: '/expenses', createPerm: 'expenses.expense.manage', editable: false,
    columns: [{ key: 'spentOn', label: 'Date', render: (r) => dateOnly(r.spentOn) }, { key: 'description', label: 'Description' }, { key: 'method', label: 'Method' }, { key: 'amountCents', label: 'Amount', money: true }, { key: 'status', label: 'Status', render: (r) => statusBadge(r.status) }],
    fields: [{ key: 'categoryId', label: 'Category', type: 'select', required: true, optionsFrom: { path: '/expenses/categories' } }, { key: 'description', label: 'Description', required: true }, { key: 'amountCents', label: 'Amount', type: 'money', required: true }, { key: 'spentOn', label: 'Date', type: 'date', required: true },
      { key: 'method', label: 'Paid by', type: 'select', options: ['CASH', 'CARD', 'BANK_TRANSFER', 'CHECK', 'OTHER'].map((v) => ({ value: v, label: v.replace('_', ' ').toLowerCase() })) }, { key: 'reference', label: 'Reference' }],
    defaults: { method: 'CASH', spentOn: new Date().toISOString().slice(0, 10) },
  },
  users: {
    title: 'Users & roles', singular: 'user', endpoint: '/users', createPerm: 'users.user.manage', editable: false,
    columns: [{ key: 'name', label: 'Name' }, { key: 'email', label: 'Email' }, { key: 'role', label: 'Role', render: (r) => r.role?.name }, { key: 'hasPin', label: 'POS PIN', render: (r) => yes(r.hasPin) }, { key: 'accessActive', label: 'Active', render: (r) => yes(r.accessActive) }],
    fields: [{ key: 'name', label: 'Name', required: true }, { key: 'email', label: 'Email', type: 'email', required: true }, { key: 'password', label: 'Temporary password', type: 'password', required: true }, { key: 'roleId', label: 'Role', type: 'select', required: true, optionsFrom: { path: '/roles' } }, { key: 'pin', label: 'POS PIN (4–8 digits)' }],
  },
  // ── engine basics ──
  hotelRooms: {
    title: 'Rooms', singular: 'room', endpoint: '/hotel/rooms', createPerm: 'hotel.room.manage',
    columns: [{ key: 'number', label: 'Room' }, { key: 'floor', label: 'Floor' }, { key: 'roomType', label: 'Type', render: (r) => r.roomType?.name }, { key: 'status', label: 'Status', render: (r) => statusBadge(r.status) }],
    fields: [{ key: 'number', label: 'Room number', required: true }, { key: 'floor', label: 'Floor' }, { key: 'roomTypeId', label: 'Room type', type: 'select', required: true, optionsFrom: { path: '/hotel/rooms/types' } }],
    editFields: [{ key: 'status', label: 'Status', type: 'select', options: ['VACANT_CLEAN', 'VACANT_DIRTY', 'INSPECTED', 'OUT_OF_ORDER'].map((v) => ({ value: v, label: v.replace('_', ' ').toLowerCase() })) }],
  },
  liquorLicences: {
    title: 'Licences', singular: 'licence', endpoint: '/liquor/licences', createPerm: 'liquor.licence.manage',
    columns: [{ key: 'holderType', label: 'Holder' }, { key: 'number', label: 'Number' }, { key: 'licenceType', label: 'Type' }, { key: 'expiresOn', label: 'Expires', render: (r) => dateOnly(r.expiresOn) }, { key: 'daysToExpiry', label: 'Days left', right: true }, { key: 'isValid', label: 'Valid', render: (r) => statusBadge(r.isValid ? 'active' : 'expired') }],
    fields: [{ key: 'holderType', label: 'Holder', type: 'select', required: true, options: [{ value: 'business', label: 'This business' }, { value: 'customer', label: 'Customer' }] }, { key: 'customerId', label: 'Customer', type: 'select', optionsFrom: { path: '/customers', query: { limit: 200 } } }, { key: 'number', label: 'Licence number', required: true }, { key: 'licenceType', label: 'Licence type', required: true }, { key: 'state', label: 'State' }, { key: 'expiresOn', label: 'Expires on', type: 'date', required: true }],
    editFields: [{ key: 'expiresOn', label: 'Expires on', type: 'date' }, { key: 'status', label: 'Status', type: 'select', options: ['active', 'suspended', 'revoked'].map((v) => ({ value: v, label: v })) }],
    toForm: (r) => ({ ...r, expiresOn: dateOnly(r.expiresOn) }),
  },
  liquorDeliveries: {
    title: 'Deliveries', endpoint: '/liquor/deliveries', editable: false,
    columns: [{ key: 'number', label: 'Delivery' }, { key: 'scheduledOn', label: 'Date', render: (r) => dateOnly(r.scheduledOn) }, { key: 'route', label: 'Route', render: (r) => r.route?.name }, { key: 'status', label: 'Status', render: (r) => statusBadge(r.status) }],
  },
  liquorExcise: {
    title: 'Excise reports', endpoint: '/liquor/excise', editable: false,
    columns: [{ key: 'period', label: 'Period' }, { key: 'state', label: 'State' }, { key: 'status', label: 'Status', render: (r) => statusBadge(r.status) }, { key: 'classes', label: 'Proof gallons (spirits)', render: (r) => r.totals?.classes?.find((c) => c.exciseClass === 'spirits')?.proofGallons ?? '—' }],
    fields: [{ key: 'period', label: 'Period (YYYY-MM)', required: true }, { key: 'state', label: 'State' }], newLabel: 'Generate',
  },
  serviceJobs: {
    title: 'Service jobs', singular: 'service job', endpoint: '/retail/service-jobs', createPerm: 'retail.service.manage',
    columns: [{ key: 'number', label: 'Job' }, { key: 'title', label: 'Work' }, { key: 'customerName', label: 'Customer' }, { key: 'quoteCents', label: 'Quote', money: true }, { key: 'status', label: 'Status', render: (r) => statusBadge(r.status) }],
    fields: [{ key: 'title', label: 'Work to do', required: true, wide: true }, { key: 'customerName', label: 'Customer name' }, { key: 'quoteCents', label: 'Quote', type: 'money' }, { key: 'description', label: 'Notes', type: 'textarea' }],
    editFields: [{ key: 'status', label: 'Status', type: 'select', options: ['in_progress', 'waiting_parts', 'ready', 'cancelled'].map((v) => ({ value: v, label: v.replace('_', ' ') })) }, { key: 'quoteCents', label: 'Quote', type: 'money' }],
  },
  tradeIns: {
    title: 'Trade-ins', singular: 'trade-in', endpoint: '/retail/trade-ins', createPerm: 'retail.tradein.manage', editable: false,
    columns: [{ key: 'number', label: 'Trade-in' }, { key: 'itemDescription', label: 'Item' }, { key: 'condition', label: 'Condition' }, { key: 'creditCents', label: 'Credit', money: true }],
    fields: [{ key: 'itemDescription', label: 'Item', required: true, wide: true }, { key: 'condition', label: 'Condition', type: 'select', required: true, options: ['new', 'like_new', 'good', 'fair', 'poor'].map((v) => ({ value: v, label: v.replace('_', ' ') })) }, { key: 'creditCents', label: 'Store credit', type: 'money', required: true }, { key: 'resalePriceCents', label: 'Resale price (adds to stock)', type: 'money' }],
  },
  produce: {
    title: 'Produce log', endpoint: '/retail/produce', editable: false,
    columns: [{ key: 'createdAt', label: 'When', render: (r) => dateOnly(r.createdAt) }, { key: 'kind', label: 'Type' }, { key: 'quantity', label: 'Qty', right: true }, { key: 'reason', label: 'Reason' }],
  },
  priceChanges: {
    title: 'Price changes', endpoint: '/retail/price-changes', editable: false,
    columns: [{ key: 'number', label: 'Batch' }, { key: 'status', label: 'Status', render: (r) => statusBadge(r.status) }, { key: 'effectiveAt', label: 'Effective', render: (r) => dateOnly(r.effectiveAt) }],
  },
  housekeeping: {
    title: 'Housekeeping', endpoint: '/hotel/housekeeping', editable: false,
    columns: [{ key: 'room', label: 'Room', render: (r) => r.room?.number }, { key: 'kind', label: 'Task' }, { key: 'status', label: 'Status', render: (r) => statusBadge(r.status) }, { key: 'notes', label: 'Notes' }],
  },
};
