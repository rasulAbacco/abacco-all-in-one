
## Industry images and future industries (2026-12-07)

- Industry artwork is PNG in `frontend/public/images/`, served as `/images/<file>.png`, mapped in `src/core/marketing/data/industries.js`.
  - Live engines: `Food-drink.png`, `Retail.png`, `Hospitality-wholesale.png`, `Healthcare.png`.
  - Future industries (slots ready): `Transport.png`, `Packaging.png`, `Courier.png`, `Hotels-resorts.png`, `Construction.png`.
- `IndustryImage` shows the PNG, or a tinted icon panel if the file is missing, so a new image appears as soon as it is added.
- `FUTURE_INDUSTRIES` (transport, packaging, courier, hotels/resorts, construction) are marketing-only roadmap entries, always Coming soon and never sold. They are not configured business types.
