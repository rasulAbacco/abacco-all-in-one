/**
 * 3D artwork for the home page.
 *
 * Drop `<slot>.png` (or .webp / .jpg / .jpeg) in frontend/src/core/marketing/assets/home/ and the home page shows it
 * in that slot instead of the built-in placeholder; no code change needed. Then run `npm run images` in the repo root
 * to turn it into a small .webp. A .webp copy wins over the .png.
 * The slot names and what each image should show are listed in assets/home/README.md (and HOME_SLOTS below).
 */
const files = import.meta.glob('../assets/home/*.{png,webp,jpg,jpeg}', { eager: true, import: 'default' });

const IMAGES = {};
for (const [path, url] of Object.entries(files)) {
  const id = path.split('/').pop().replace(/\.(png|webp|jpe?g)$/i, '');
  if (!IMAGES[id] || /\.webp$/i.test(path)) IMAGES[id] = url;
}

/** Every slot the home page reads, in page order. */
export const HOME_SLOTS = [
  'hero-hub', 'connected-platform',
  'module-pos', 'module-kitchen', 'module-inventory', 'module-customers', 'module-billing', 'module-reports', 'module-staff', 'module-offline',
  'how-it-works', 'why-abacco', 'customer-success', 'cta-city',
];

/** URL of the slot's 3D image, or null when it has not been added yet (the page then shows its placeholder). */
export const homeImage = (slot) => IMAGES[slot] || null;
