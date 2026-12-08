
## Sign in and register redesign, image compression (2026-12-07)

- `/login` (`SignInPage`) and `/register` (`src/pages/auth/Register.jsx`) share `AuthShell` + `AuthShowcase` (`core/marketing/components/AuthShell.jsx`): form on the left, industry artwork on a navy stage on the right (rotates on sign-in; follows the chosen industry on register). Auth logic is unchanged: same `login`, `verifyMfa`, `register` calls, payloads, MFA step and redirects.
- Industry images: `scripts/optimize-images.py` writes compressed copies to `frontend/public/images/web/<Name>.webp` (1200 px, ~12x smaller). `IndustryImage` loads the .webp first, then the .png, then an icon panel. Run the script after adding or replacing a PNG.
