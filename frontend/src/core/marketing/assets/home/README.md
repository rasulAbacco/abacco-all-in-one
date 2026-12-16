# Home page 3D images

**After adding PNGs, run `npm run images` in the repo root.** It turns them into small `.webp` files and removes the
large originals (a backup is kept). Name new files as below, with `.png`; they end up as `.webp`.

Drop an image here named after its slot (for example `hero-hub.png`) and the home page shows it in place of the
built-in placeholder. `.webp`, `.jpg` and `.jpeg` work too, and a `.webp` copy wins over the `.png`. No code change is
needed: Vite picks files up by name (instantly in dev, on the next build in production).

Style: the same isometric, soft-lit 3D look as the industry images in `frontend/public/images/`, on a transparent
background, Abacco navy/blue accents, no text other than the Abacco name where noted.

| File | Size (px) | Where it appears | What it should show |
| --- | --- | --- | --- |
| `hero-hub.png` | 1600 x 1430 | Hero, right side | An isometric "Abacco city": a central glass building or platform with the Abacco logo, linked by glowing lines to small businesses around it (restaurant, retail store, clinic, hotel, school, auto garage). |
| `connected-platform.png` | 1600 x 1000 | "One connected platform" | A laptop, tablet and phone on a white podium showing a sales dashboard with charts, with small floating icons (chart, calendar, users, receipt) and a couple of plants. |
| `module-pos.png` | 800 x 600 | Key modules: Point of sale | A POS terminal with touchscreen, receipt printer and card reader. |
| `module-kitchen.png` | 800 x 600 | Key modules: Kitchen & service | A kitchen display screen with order tickets and a chef's hat or serving bell. |
| `module-inventory.png` | 800 x 600 | Key modules: Inventory & purchasing | Warehouse shelving with stacked boxes and a barcode scanner. |
| `module-customers.png` | 800 x 600 | Key modules: Customers & loyalty | A loyalty card, gift card and a heart or star badge. |
| `module-billing.png` | 800 x 600 | Key modules: Billing, cash & tax | Stacks of gold coins, a calculator and a printed invoice. |
| `module-reports.png` | 800 x 600 | Key modules: Reports & analytics | A monitor with rising bar and line charts. |
| `module-staff.png` | 800 x 600 | Key modules: Staff & roles | Three staff figures with ID badges and a time-clock. |
| `module-offline.png` | 800 x 600 | Key modules: Offline & hardware | A cash drawer, barcode scanner, weighing scale and a "no Wi-Fi" cloud badge. |
| `how-it-works.png` | 1600 x 1000 | "How it works" | A modern storefront building with "ABACCO" signage, glass front and trees, opening for business. |
| `why-abacco.png` | 1000 x 750 | "Why Abacco" | A cloud with the Abacco logo over a small secure server stack and a shield. |
| `customer-success.png` | 1600 x 1000 | "Our promise / Customer success" | A busy hospital or multi-business street scene with happy customers (no real people or brands). |
| `cta-city.png` | 1600 x 900 | Blue "Ready to transform" banner | A compact cluster of small business buildings around an Abacco tower, lit to sit on a dark blue background. |
