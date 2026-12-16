/**
 * Platform artwork for the Platforms page (/services).
 *
 * 3D images: put `<platform-id>.png` (or .webp / .jpg / .jpeg) in
 *   frontend/src/core/marketing/assets/platforms/
 * Vite picks every file in that folder up by name, so a new image replaces the platform's emoji automatically
 * (instantly in dev, on the next build in production). Until then the emoji below is shown.
 * Then run `npm run images` in the repo root to turn the PNG into a small .webp.
 */
const files = import.meta.glob('../assets/platforms/*.{png,webp,jpg,jpeg}', { eager: true, import: 'default' });

const IMAGES = {};
for (const [path, url] of Object.entries(files)) {
  const id = path.split('/').pop().replace(/\.(png|webp|jpe?g)$/i, '');
  if (!IMAGES[id] || /\.webp$/i.test(path)) IMAGES[id] = url; // a .webp copy wins over the .png
}

/** URL of the platform's 3D image, or null when none has been added yet. */
export const platformImage = (id) => IMAGES[id] || null;

/** Placeholder emoji per platform id, shown until its 3D image exists. */
export const PLATFORM_EMOJI = {
  restaurant: '🍽️', 'pub-bar': '🍺', 'coffee-shop': '☕', 'juice-center': '🧃', 'fast-food': '🍔',
  supermarket: '🛒', 'hardware-store': '🔨', 'sports-store': '⚽', 'fruits-veggies': '🥕',
  'book-store': '📚', 'clothing-store': '👕', 'furniture-store': '🛋️', 'toy-store': '🧸', 'eyewear-store': '👓', 'electronics-store': '📱',
  hotel: '🏨', 'liquor-wholesaler': '🍷', 'beverage-distributor': '🚚',
  'dental-clinic': '🦷', 'skin-clinic': '✨', 'general-clinic': '🩺', hospital: '🏥',
  pharmacy: '💊', 'fitness-center': '🏋️', 'sports-facilities': '🏟️', 'personal-trainer': '🤸', 'hair-salon': '💇',
  'fleet-logistics-billing': '🚛', 'bus-coach-ticketing': '🚌', 'truck-freight-lorry-receipts': '🚚', 'taxi-cab-fleet': '🚕',
  'courier-booking-counter': '📦', 'last-mile-delivery': '🛵', 'courier-franchise': '🏪', 'cod-settlement': '💵',
  resort: '🏝️', 'homestay-guest-house': '🏡', 'serviced-apartments': '🏢', 'banquet-event-hall': '🎊',
  'contractor-project-billing': '👷', 'building-materials-store': '🧱', 'equipment-rental': '🚜', 'ready-mix-aggregates': '🏗️',
  'packaging-manufacturer': '🏭', 'corrugated-box-carton': '📦', 'printing-label-press': '🖨️', 'packaging-material-supplier': '🎁',
  'textile-manufacturing': '🧵', 'metal-manufacturing': '⚙️', 'furniture-manufacturing': '🪑', 'food-manufacturing': '🥫', brewery: '🍻', 'corporate-gifts': '🎁',
  'real-estate-agency': '🏘️', 'architecture-firm': '📐', 'property-management': '🔑', 'gardening-services': '🌿', 'property-owner-association': '🤝',
  handyman: '🔧', 'it-hardware-support': '💻', 'solar-energy-systems': '☀️', 'cleaning-services': '🧽', 'hvac-services': '❄️',
  'accounting-firm': '🧮', 'marketing-agency': '📣', 'law-firm': '⚖️', 'talent-acquisition': '🧑‍💼', 'audit-certification': '✅',
  'nonprofit-organization': '💚', 'environmental-agency': '🌍', 'billboard-rental': '🪧', photography: '📷', 'bike-leasing': '🚲', 'software-reseller': '💿',
  'school-management': '🏫', 'college-management': '🎓', 'coaching-center': '📝', 'training-institute': '🧑‍🏫',
  'auto-garage': '🔧', 'spare-parts-store': '🔩', 'car-rental': '🚗', 'vehicle-dealership': '🚘',
  'agricultural-supply-store': '🌾', 'farm-management': '🚜', 'fertilizer-seeds-store': '🌱',
  'beauty-salon': '💅', 'spa-wellness': '🧖', 'barber-shop': '💈',
  'event-management': '🎉', 'cinema-theatre': '🎬', 'party-rental': '🎈',
};

export const platformEmoji = (id) => PLATFORM_EMOJI[id] || '🏷️';
