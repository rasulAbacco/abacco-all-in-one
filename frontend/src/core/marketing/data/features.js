/** Feature groups shown on Home and Features. Every item is built and tested (see CHECKLIST.md); nothing here is roadmap. */
export const FEATURE_GROUPS = [
  { icon: 'pos', title: 'Point of sale', text: 'Fast tills for counters, lanes and tables.', items: ['Restaurant and retail POS layouts', 'Barcode, quick keys and keyboard shortcuts', 'Split tender: card, cash and more', 'Discounts, voids and manager override', 'Printed and on-screen receipts'] },
  { icon: 'kitchen', title: 'Kitchen & service', text: 'Orders flow from table to kitchen without paper.', items: ['Kitchen order tickets and KDS stations', 'Tables, floor plan and table shapes', 'Split bills by item, seat or equal shares', 'Self-order kiosk and table QR'] },
  { icon: 'inventory', title: 'Inventory & purchasing', text: 'Know what you have and what to reorder.', items: ['Products, categories, variants and pictures', 'Stock levels, counts and adjustments', 'Suppliers, purchase orders and receiving', 'Batches, expiry and shelf labels'] },
  { icon: 'customers', title: 'Customers & loyalty', text: 'Keep regulars coming back.', items: ['Customer profiles and lookup', 'Loyalty points and gift cards', 'House accounts with limits', 'Promotions and coupons'] },
  { icon: 'money', title: 'Billing, cash & tax', text: 'Every cent counted, every day closed cleanly.', items: ['Cash register open, close and counts', 'Tax rules per country (Tax or GST)', 'Invoices and expenses', 'Daily sales journal for QuickBooks / Xero'] },
  { icon: 'reports', title: 'Reports & analytics', text: 'See the business at a glance.', items: ['Live dashboard widgets', 'Sales, items and staff reports', 'Advanced analytics', 'Multi-branch side by side'] },
  { icon: 'staff', title: 'Staff & roles', text: 'The right screens for the right people.', items: ['Roles and permissions per business', 'Time clock and timesheets', 'Shifts and leave', 'Audit log of sensitive actions'] },
  { icon: 'offline', title: 'Offline & hardware', text: 'Keep selling when the internet drops.', items: ['Installable web app (PWA)', 'Sales queue on the device and sync on reconnect', 'Receipt printers, cash drawers, scanners and scales', 'Desktop Bridge for local devices'] },
];

/** Platform-wide strengths, shown on Home, Why choose us and Features. */
export const PILLARS = [
  { icon: 'layers', title: 'One platform, every business', text: '14 business types run on 4 industry engines and one shared core, so every improvement reaches every business.' },
  { icon: 'offline', title: 'Works offline', text: 'Tills keep selling without internet and sync automatically when the connection returns.' },
  { icon: 'shield', title: 'Secure by design', text: 'Every record is scoped to your account and business, sign-in supports two-step verification, and sensitive actions are audited.' },
  { icon: 'realtime', title: 'Real-time everywhere', text: 'Orders, kitchen tickets and stock update live across every screen and device.' },
  { icon: 'branches', title: 'Grows with you', text: 'Add businesses and branches under one account and move stock between stores.' },
  { icon: 'support', title: 'Real people, 24/7', text: 'Abacco Technology support is available around the clock.' },
];
