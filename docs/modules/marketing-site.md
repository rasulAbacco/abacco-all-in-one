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
