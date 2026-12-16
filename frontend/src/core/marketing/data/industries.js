/**
 * Every industry shown on /industries, in page order: the four engine industries first (original order), then the
 * first roadmap batch (`roadmap: true` marks where it starts), then the later additions. Keep new industries at the end.
 * Each one gets a full section (image, description, challenges,
 * platforms) and a chip in the sticky industry bar.
 *
 * Images live in frontend/public/images/ and are served from /images/<file>.webp. A missing image never breaks the
 * page: IndustryImage falls back to a tinted icon panel, so a new PNG appears as soon as it is dropped in the folder.
 *
 * Platforms: an item with `slug` is one of the 15 configured platforms (shared/config/businessTypes.js) and keeps its
 * real status from platforms.js. An item with only `name` is a future platform; its id is made from the name and its
 * status also comes from PLATFORM_STATUS in platforms.js (Coming soon unless set there).
 * Each configured platform appears exactly once. The four engine industries keep their old ids (food, retail, special,
 * health) so existing /industries#<engine> links still work.
 */
import { PLATFORMS, STATUS, platformId, statusOf } from './platforms.js';
import { platformEmoji, platformImage } from './platformMedia.js';
import { ROADMAP_CORE_MODULES, ROADMAP_COPY } from './roadmapCopy.js';

/** Artwork for the four industry engines (also used by the home page tiles). */
export const ENGINE_IMAGE = {
  food: '/images/Food-drink.webp',
  retail: '/images/Retail.webp',
  special: '/images/Hospitality-wholesale.webp',
  health: '/images/Healthcare.webp',
};

const p = (name, icon) => ({ name, icon });

export const INDUSTRIES = [
  {
    key: 'food', title: 'Food & drink', short: 'Food & drink', icon: 'restaurant', image: ENGINE_IMAGE.food, tint: { from: '#FF9F1A', to: '#F26A0A' },
    text: 'Restaurants, pubs, cafés, juice bars and fast food: tables, kitchens, tabs and quick counters.',
    needs: ['Busy service with tables, tabs and takeaway at once', 'Kitchen tickets that never get lost', 'Recipe costs and waste eating into margins'],
    items: [{ slug: 'restaurant' }, { slug: 'pub-bar' }, { slug: 'coffee-shop' }, { slug: 'juice-center' }, { slug: 'fast-food' }],
  },
  {
    key: 'retail', title: 'Retail', short: 'Retail', icon: 'bag', image: ENGINE_IMAGE.retail, tint: { from: '#6BCB1F', to: '#3E9B0E' },
    text: 'Supermarkets and specialist stores: barcodes, scales, sizes, stock, promotions and branches.',
    needs: ['Long queues at the till', 'Weighed goods, variants, deposits and promotions', 'Stock spread across shelves, stores and suppliers'],
    items: [{ slug: 'supermarket' }, { slug: 'hardware-store' }, { slug: 'sports-store' }, { slug: 'fruits-veggies' },
      p('Book store', 'book'), p('Clothing store', 'bag'), p('Furniture store', 'store'), p('Toy store', 'star'), p('Eyewear store', 'eye'), p('Electronics store', 'phoneDevice')],
  },
  {
    key: 'special', title: 'Hospitality & wholesale', short: 'Hospitality & wholesale', icon: 'hotel', image: ENGINE_IMAGE.special, tint: { from: '#1EA0F0', to: '#1572D6' },
    text: 'Hotels, liquor wholesalers and beverage distributors: rooms and folios, licences, routes and deliveries.',
    needs: ['Rooms, folios and housekeeping in sync', 'Licence checks before every sale', 'Delivery routes with proof of delivery'],
    items: [{ slug: 'hotel' }, { slug: 'liquor-wholesaler' }, p('Beverage distributor', 'truck')],
  },
  {
    key: 'health', title: 'Healthcare', short: 'Healthcare', icon: 'health', image: ENGINE_IMAGE.health, tint: { from: '#FF3D7F', to: '#E0115F' },
    text: 'Clinics, hospitals, pharmacies and fitness businesses. Patient data stays in a separate, encrypted health database.',
    needs: ['Patient privacy above everything', 'Appointments and classes without double bookings', 'Clinical notes, prescriptions and billing together'],
    items: [{ slug: 'dental-clinic' }, { slug: 'skin-clinic' }, { slug: 'general-clinic' }, { slug: 'hospital' },
      p('Pharmacy', 'clinic'), p('Fitness center', 'sports'), p('Sports facilities', 'award'), p('Personal trainer', 'users'), p('Hair salon', 'scissors')],
  },
  {
    key: 'transport', roadmap: true, title: 'Transport & logistics', short: 'Transport', icon: 'truck', image: '/images/Transport.webp', tint: { from: '#5B7CFA', to: '#2F4FD6' },
    text: 'Fleet operators, bus and coach companies and freight carriers: trips, fares, fuel and driver settlements.',
    needs: ['Trip and freight billing by distance, weight or load', 'Fuel, toll and driver expense tracking', 'Vehicle-wise revenue and maintenance costs'],
    items: [p('Fleet & logistics billing', 'truck'), p('Bus & coach ticketing', 'bus'), p('Truck freight & lorry receipts', 'route'), p('Taxi & cab fleet', 'pin')],
  },
  {
    key: 'courier', title: 'Courier & parcel', short: 'Courier', icon: 'parcel', image: '/images/Courier.webp', tint: { from: '#F5B800', to: '#D88F00' },
    text: 'Courier counters and delivery companies: bookings, weights, tracking and cash on delivery.',
    needs: ['Booking by weight, zone and service level', 'Airway bills, tracking and proof of delivery', 'Cash-on-delivery collection and reconciliation'],
    items: [p('Courier booking counter', 'parcel'), p('Last-mile delivery', 'bike'), p('Courier franchise', 'store'), p('COD settlement', 'money')],
  },
  {
    key: 'hospitality', title: 'Hotels, resorts & stays', short: 'Resorts & stays', icon: 'resort', image: '/images/Hotels-resorts.webp', tint: { from: '#14B8A6', to: '#0E8C80' },
    text: 'Resorts, guest houses, serviced apartments and event venues, built on the hotel platform.',
    needs: ['Room, villa and package bookings', 'One folio for stay, food, spa and activities', 'Banquets, events and advance deposits'],
    items: [p('Resort', 'resort'), p('Homestay & guest house', 'bed'), p('Serviced apartments', 'building'), p('Banquet & event hall', 'star')],
  },
  {
    key: 'construction', title: 'Construction', short: 'Construction', icon: 'hardhat', image: '/images/Construction.webp', tint: { from: '#F97316', to: '#C2410C' },
    text: 'Contractors, builders and material suppliers: project billing, site stock and equipment hire.',
    needs: ['Progress (running account) bills per project', 'Site-wise material issue and stock', 'Subcontractor and labour payments'],
    items: [p('Contractor & project billing', 'hardhat'), p('Building materials store', 'warehouse'), p('Equipment rental', 'forklift'), p('Ready-mix & aggregates', 'truck')],
  },
  {
    key: 'packaging', title: 'Packaging', short: 'Packaging', icon: 'box', image: '/images/Packaging.webp', tint: { from: '#C08A4E', to: '#93622F' },
    text: 'Packaging makers and suppliers: job orders, materials, print runs and bulk dispatch.',
    needs: ['Job-order costing for boxes, bags and labels', 'Raw material and reel stock by weight', 'Bulk orders, dispatch notes and GST invoices'],
    items: [p('Packaging manufacturer', 'factory'), p('Corrugated box & carton', 'box'), p('Printing & label press', 'printer'), p('Packaging material supplier', 'warehouse')],
  },
  {
    key: 'manufacturing', title: 'Manufacturing', short: 'Manufacturing', icon: 'factory', image: '/images/Manufacturing.webp', tint: { from: '#64748B', to: '#334155' },
    text: 'Textile, metal, furniture and food producers, breweries and gift makers: production, stock and dispatch.',
    needs: ['Bills of materials and production costing', 'Raw material, work-in-progress and finished stock', 'Bulk orders, dispatch notes and tax invoices'],
    items: [p('Textile manufacturing', 'layers'), p('Metal manufacturing', 'hardware'), p('Furniture manufacturing', 'factory'), p('Food manufacturing', 'kitchen'), p('Brewery', 'pub'), p('Corporate gifts', 'award')],
  },
  {
    key: 'real-estate', title: 'Real estate & property', short: 'Real estate', icon: 'building', image: '/images/Real-estate.webp', tint: { from: '#0EA5E9', to: '#0369A1' },
    text: 'Agencies, architects, property managers and owner associations: rent, fees, maintenance and services.',
    needs: ['Rent, deposits and maintenance charges on schedule', 'Commissions and project fees per client', 'Owner and tenant statements without spreadsheets'],
    items: [p('Real estate agency', 'building'), p('Architecture firm', 'layers'), p('Property management', 'dashboard'), p('Gardening services', 'sprout'), p('Property owner association', 'users')],
  },
  {
    key: 'trades', title: 'Trades & services', short: 'Trades & services', icon: 'wrench', image: '/images/Trades-services.webp', tint: { from: '#EAB308', to: '#A16207' },
    text: 'Handymen, IT support, solar, cleaning and HVAC teams: jobs, visits, parts and on-site billing.',
    needs: ['Quotes that turn into jobs and invoices', 'Technician visits, parts used and time on site', 'Service contracts and recurring maintenance'],
    items: [p('Handyman', 'wrench'), p('IT hardware & support', 'pos'), p('Solar energy systems', 'sun'), p('Cleaning services', 'sparkles'), p('HVAC services', 'realtime')],
  },
  {
    key: 'professional', title: 'Professional & consulting', short: 'Professional', icon: 'briefcase', image: '/images/Professional-consulting.webp', tint: { from: '#6366F1', to: '#4338CA' },
    text: 'Accounting, marketing, legal, recruitment and audit firms: time, retainers and client billing.',
    needs: ['Billable hours and retainers per client', 'Milestone and recurring invoices', 'Expenses passed through to clients'],
    items: [p('Accounting firm', 'reports'), p('Marketing agency', 'trend'), p('Law firm', 'book'), p('Talent acquisition', 'users'), p('Audit & certification', 'shield')],
  },
  {
    key: 'other', title: 'Nonprofit & other services', short: 'Nonprofit & other', icon: 'handshake', image: '/images/Nonprofit-other.webp', tint: { from: '#14B8A6', to: '#0F766E' },
    text: 'Nonprofits, environmental agencies, billboard rentals, photographers, bike leasing and software resellers.',
    needs: ['Donations, receipts and grant tracking', 'Recurring rentals and subscriptions', 'Project and service billing for small teams'],
    items: [p('Nonprofit organization', 'handshake'), p('Environmental agency', 'globe'), p('Billboard rental', 'dashboard'), p('Photography', 'eye'), p('Bike leasing', 'bike'), p('Software reseller', 'code')],
  },
  {
    key: 'education', title: 'Education', short: 'Education', icon: 'education', image: '/images/Education.webp', tint: { from: '#3B82F6', to: '#1D4ED8' },
    text: 'Schools, colleges, coaching centers and training institutes: admissions, fees and receipts.',
    needs: ['Fee plans, instalments and late fees', 'Admissions and student records', 'Receipts and dues reports for parents and staff'],
    items: [p('School management', 'education'), p('College management', 'book'), p('Coaching center', 'users'), p('Training institute', 'award')],
  },
  {
    key: 'automotive', title: 'Automotive', short: 'Automotive', icon: 'car', image: '/images/Automotive.webp', tint: { from: '#EF4444', to: '#B91C1C' },
    text: 'Garages, spare parts stores, rentals and dealerships: job cards, parts, bookings and vehicle sales.',
    needs: ['Job cards with labour and parts on one bill', 'Spare parts stock by make and model', 'Rental bookings, deposits and damage charges'],
    items: [p('Auto garage', 'wrench'), p('Spare parts store', 'inventory'), p('Car rental', 'car'), p('Vehicle dealership', 'store')],
  },
  {
    key: 'agriculture', title: 'Agriculture', short: 'Agriculture', icon: 'sprout', image: '/images/Agriculture.webp', tint: { from: '#22C55E', to: '#15803D' },
    text: 'Agri supply stores, farms and fertilizer and seed dealers: seasonal stock, credit and produce sales.',
    needs: ['Seasonal stock with batches and expiry', 'Farmer credit accounts and harvest-time payments', 'Licensed products like fertilizer and pesticides'],
    items: [p('Agricultural supply store', 'store'), p('Farm management', 'sprout'), p('Fertilizer & seeds store', 'produce')],
  },
  {
    key: 'beauty', title: 'Beauty & wellness', short: 'Beauty & wellness', icon: 'scissors', image: '/images/Beauty-wellness.webp', tint: { from: '#E879F9', to: '#A21CAF' },
    text: 'Salons, spas and barber shops: appointments, stylists, services and product sales in one place.',
    needs: ['Appointments and walk-ins on one calendar', 'Stylist commissions and service packages', 'Retail products sold alongside services'],
    items: [p('Beauty salon', 'skin'), p('Spa & wellness', 'sparkles'), p('Barber shop', 'scissors')],
  },
  {
    key: 'events', title: 'Events & entertainment', short: 'Events', icon: 'party', image: '/images/Events-entertainment.webp', tint: { from: '#F43F5E', to: '#BE123C' },
    text: 'Event managers, cinemas, theatres and party rentals: bookings, tickets, deposits and vendors.',
    needs: ['Bookings with advances and balance due', 'Tickets, seats and concessions', 'Rental items out and back on time'],
    items: [p('Event management', 'party'), p('Cinema & theatre', 'star'), p('Party rental', 'box')],
  },
];

const RANK = { [STATUS.LIVE]: 0, [STATUS.DEV]: 1, [STATUS.SOON]: 2 };

/**
 * Resolve INDUSTRIES for display: each item gets { id, name, icon, emoji, image, status, tagline, highlights, modules,
 * modulesPlanned, to } and the industry gets its best status. Roadmap copy comes from roadmapCopy.js.
 */
export function industryList() {
  const bySlug = Object.fromEntries(PLATFORMS.map((x) => [x.slug, x]));
  return INDUSTRIES.map((ind) => {
    const items = ind.items.map((i) => {
      const id = i.slug || platformId(i.name);
      const media = { id, emoji: platformEmoji(id), image: platformImage(id), status: statusOf(id), to: `/services#${id}` };
      if (!i.slug) {
        const r = ROADMAP_COPY[id] || { tagline: '', highlights: [], modules: [] };
        const modules = [...new Set([...ROADMAP_CORE_MODULES, ...r.modules])];
        return { name: i.name, icon: i.icon || ind.icon, tagline: r.tagline, highlights: r.highlights, modules, modulesPlanned: true, ...media };
      }
      const c = bySlug[i.slug];
      return { name: c.name, icon: c.icon, tagline: c.tagline, highlights: c.highlights, modules: c.modules, modulesPlanned: false, ...media };
    });
    const status = items.reduce((best, i) => (RANK[i.status] < RANK[best] ? i.status : best), STATUS.SOON);
    return { ...ind, items, status };
  });
}
