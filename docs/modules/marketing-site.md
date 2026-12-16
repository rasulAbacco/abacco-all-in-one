# Public marketing website

Added 2026-12-07. One app: the public website and the signed-in Abacco app share the same React/Vite build, router, theme and AuthContext.

## Routes

| Path | Page | Session |
|---|---|---|
| `/` | Home | public |
| `/about` | About us (company info from abaccotech.com) | public |
| `/services` | Services / platforms (all 14, with status) | public |
| `/industries` | Industries (4 engines) | public |
| `/features` | Features | public |
| `/help` | Help & support, FAQ, contact | public |
| `/pricing` | Pricing (live plans from `GET /api/v1/public/plans`) | public |
| `/why-choose-us` | Why choose us | public |
| `/login` | Sign In (existing AuthContext: login, MFA, refresh cookie) | public; redirects to the app when signed in |

All other app paths (`/dashboard`, `/pos`, `/orders`, …) are unchanged and still require a session. The app shell is now a
pathless layout route, so `/` is the public home page instead of a redirect to `/dashboard`. The PWA `start_url` is
`/dashboard`, so an installed till still opens the app.

## Code

- `frontend/src/layouts/PublicLayout.jsx`: header, mobile menu, footer, theme toggle, skip link.
- `frontend/src/core/marketing/`: `pages/`, `components/`, `data/` (company, platforms, features), `api/`, `hooks/`,
  `marketing.routes.jsx` (lazy chunks), `marketing.css` (motion, 3D stage, reduced-motion fallbacks), `marketing.test.jsx`.
- Theme: the shared `abacco.shell.theme` setting (same toggle as the back office); `.pos-dark` turns on `dark:` styles.

## Platform status

`frontend/src/core/marketing/data/platforms.js` sets Live / In development / Coming soon per platform (names, engines and
modules come from `shared/config/businessTypes.js`). Today: Live = Restaurant, Supermarket; In development = Pub & bar,
Coffee shop, Juice center, Hardware, Sports, Fruits & veggies; Coming soon = Hotel, Liquor wholesaler, all healthcare.
Only Live platforms show sign-up buttons. Pricing sells only engines with a live platform (Food, Retail).

## Pricing data

`GET /api/v1/public/plans` (no sign-in) returns public, non-archived plans with visitor-safe fields only
(`subscriptionsService.publicCatalog`). If it cannot be reached, the page uses `shared/config/plans.js`, a synced copy of
the backend seed (`node scripts/sync-shared.js`; parity test enforces it).

## 3D redesign (2026-12-07)

- Design system: `core/marketing/components/ui.js` (navy #0A1A3F / #13307A, white, silver #C5CCD8, soft blue #2F5BEA; logo
  tile colours per engine in `ENGINE_TINT`) and `marketing.css` (aurora + grid backgrounds, gradient accent text, page
  transition, reveals, 3D stage, reduced-motion fallbacks).
- Brand: `frontend/public/brand/abacco-mark.webp` (header, footer, sign in) and `abacco-logo-full.webp` (About), made
  from the supplied logo with a transparent background.
- 3D and motion: `Stage3D` (perspective, mouse tilt via `hooks/useTilt.js`, scroll parallax, `.mk-z1..3` depth layers);
  software mockups in `components/mockups/` (billing dashboard, restaurant POS, supermarket POS, kitchen display,
  inventory, reports, offline sync), all illustrations with sample data. `NetworkGlobe` is the only WebGL scene
  (`three`, lazy chunk `GlobeScene`, loaded only on desktop with WebGL and motion allowed; SVG fallback otherwise).
- Interactive: product tour tabs (Home), core-to-engines diagram (Why us), build-stage timeline (About), FAQ search (Help).
- `components/DashboardMockup.jsx` is no longer used and can be deleted.

## Industry images and future industries (2026-12-07)

- Industry artwork is PNG in `frontend/public/images/`, served as `/images/<file>.png`, mapped in `src/core/marketing/data/industries.js`.
  - Live engines: `Food-drink.png`, `Retail.png`, `Hospitality-wholesale.png`, `Healthcare.png`.
  - Future industries (slots ready): `Transport.png`, `Packaging.png`, `Courier.png`, `Hotels-resorts.png`, `Construction.png`.
- `IndustryImage` shows the PNG, or a tinted icon panel if the file is missing, so a new image appears as soon as it is added.
- `FUTURE_INDUSTRIES` (transport, packaging, courier, hotels/resorts, construction) are marketing-only roadmap entries, always Coming soon and never sold. They are not configured business types.
- Industry catalogue (`IndustryCatalogue`, data `CATALOGUE` in `data/industries.js`): 18 industry groups, 91 platforms, searchable. Configured platforms keep their real status and link to /services; every other platform is Coming soon. New image slots in `frontend/public/images/`: `Beauty-wellness.png`, `Manufacturing.png`, `Real-estate.png`, `Trades-services.png`, `Professional-consulting.png`, `Automotive.png`, `Education.png`, `Agriculture.png`, `Events-entertainment.png`, `Nonprofit-other.png`.
- Update (later, 2026-12-07): the catalogue grid was replaced. `/industries` now gives every industry in `INDUSTRIES` (`data/industries.js`, 19 industries, 91 platforms) a full section, with a sticky `IndustryNav` chip bar under the header that scrolls to each one and highlights the section in view. The engine sections keep their ids (`food`, `retail`, `special`, `health`).

## Sign in and register redesign, image compression (2026-12-07)

- `/login` (`SignInPage`) and `/register` (`src/pages/auth/Register.jsx`) share `AuthShell` + `AuthShowcase` (`core/marketing/components/AuthShell.jsx`): form on the left, industry artwork on a navy stage on the right (rotates on sign-in; follows the chosen industry on register). Auth logic is unchanged: same `login`, `verifyMfa`, `register` calls, payloads, MFA step and redirects.
- Industry images: `scripts/optimize-images.py` writes compressed copies to `frontend/public/images/web/<Name>.webp` (1200 px, ~12x smaller). `IndustryImage` loads the .webp first, then the .png, then an icon panel. Run the script after adding or replacing a PNG.

## WebP images (2026-12-16)

- All site artwork is now WebP: `/images/<Name>.webp`, `assets/platforms/<id>.webp`, `assets/home/<slot>.webp`. This replaces the PNG notes above; `frontend/public/images/web/`, `webSrc` and `scripts/optimize-images.py` are gone.
- After adding a PNG or JPG, run `npm install` once, then `npm run images` in the repo root (`scripts/optimize-images.cjs`; `-- --dry-run` previews). It backs up to `.pre-webp-images-<date-time>.tgz` (gitignored), resizes, converts, updates references and removes the original. Size limits per folder are in `FOLDERS` at the top of the script.
- The favicon stays PNG because Safari does not reliably show WebP favicons.
- Images below the fold use `loading="lazy"`; the home hero loads first (`priority` on `HomeArt`).
