/** Copy for the home page. Everything here describes features that are built today (see CHECKLIST.md). */

/** Industries floating around the hero hub (placeholder until assets/home/hero-hub.webp exists). `wide` = hidden on phones. */
export const HERO_ORBIT = [
  { key: 'food', label: 'Restaurants', icon: 'restaurant', image: '/images/Food-drink.webp', x: 19, y: 20 },
  { key: 'retail', label: 'Retail', icon: 'bag', image: '/images/Retail.webp', x: 81, y: 18 },
  { key: 'health', label: 'Healthcare', icon: 'health', image: '/images/Healthcare.webp', x: 13, y: 56, wide: true },
  { key: 'hospitality', label: 'Hotels', icon: 'hotel', image: '/images/Hotels-resorts.webp', x: 87, y: 54, wide: true },
  { key: 'education', label: 'Education', icon: 'education', image: '/images/Education.webp', x: 26, y: 86 },
  { key: 'automotive', label: 'Auto service', icon: 'car', image: '/images/Automotive.webp', x: 74, y: 86 },
];

export const CONNECTED_POINTS = [
  'One sign-in for every business and branch you own',
  'Sales, kitchen tickets and stock update live on every screen',
  'Tills keep selling offline and sync when the internet returns',
  'Works in the browser, on tablets and with the desktop Device Bridge for printers, drawers and scales',
];

/** Key modules: `key` matches FEATURE_GROUPS order and the module-<slot> image name. */
export const HOME_MODULES = [
  { slot: 'module-pos', icon: 'pos', title: 'Point of sale', text: 'Fast tills for counters, lanes and tables.', tint: ['#2F5BEA', '#13307A'] },
  { slot: 'module-kitchen', icon: 'kitchen', title: 'Kitchen & service', text: 'Orders flow from table to kitchen without paper.', tint: ['#FF9F1A', '#F26A0A'] },
  { slot: 'module-inventory', icon: 'inventory', title: 'Inventory & purchasing', text: 'Stock levels, suppliers and reorders.', tint: ['#C08A4E', '#8A5A2B'] },
  { slot: 'module-customers', icon: 'customers', title: 'Customers & loyalty', text: 'Profiles, points, gift cards and accounts.', tint: ['#FF3D7F', '#E0115F'] },
  { slot: 'module-billing', icon: 'money', title: 'Billing, cash & tax', text: 'Invoices, payments, cash-ups and tax.', tint: ['#22C55E', '#15803D'] },
  { slot: 'module-reports', icon: 'reports', title: 'Reports & analytics', text: 'Live dashboards and branch reports.', tint: ['#1EA0F0', '#1572D6'] },
  { slot: 'module-staff', icon: 'staff', title: 'Staff & roles', text: 'Permissions, time clock and shifts.', tint: ['#8B5CF6', '#6D28D9'] },
  { slot: 'module-offline', icon: 'offline', title: 'Offline & hardware', text: 'Printers, drawers, scanners and scales.', tint: ['#64748B', '#334155'] },
];

export const HOME_STEPS = [
  { n: '01', icon: 'store', title: 'Choose your business', text: 'Pick your industry and platform. Abacco switches on the screens, modules and roles made for it.' },
  { n: '02', icon: 'layers', title: 'Set up and customise', text: 'Import products, set taxes and invite staff with the right permissions.' },
  { n: '03', icon: 'rocket', title: 'Go live and grow', text: 'Open the till on any device. Sales, stock and reports update live, even offline.' },
];

/**
 * Customer quotes for the "Customer success" carousel. Add only real, approved quotes:
 *   { quote: '...', name: 'Full name', role: 'Role, Business name', photo: optional image URL }
 * While this list is empty the section shows the commitments below instead, so the site never shows invented reviews.
 */
export const TESTIMONIALS = [];

export const COMMITMENTS = [
  { icon: 'rocket', title: '14-day free trial', text: 'Try a live platform with your own products. No card needed to start.' },
  { icon: 'lock', title: 'Your data stays yours', text: 'Every record is scoped to your account and business, with two-step sign-in and an audit log.' },
  { icon: 'offline', title: 'Selling never stops', text: 'When the internet drops, the till keeps working and catches up on its own.' },
  { icon: 'support', title: 'Real people, 24/7', text: 'Abacco Technology support is available around the clock.' },
];
