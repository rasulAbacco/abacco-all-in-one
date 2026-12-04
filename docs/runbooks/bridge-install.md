# Installing the Device Bridge at a store

1. Install the desktop build on the POS PC (`cd bridge && npm run dist` produces the installer with electron-builder; not yet code-signed) or run the headless service: `npm run serve` (`node src/cli.js`).
2. Configure printers and scale (CLI: `bridge/.env`, desktop: settings file in the app data folder):
   * Printers: `network:<ip>:9100` (Ethernet/Wi-Fi ESC/POS), `file:/dev/usb/lp0` or `file:\\host\printer`, `console` (testing), `none`.
   * Scale: `serial:/dev/ttyUSB0@9600` (needs the optional `serialport` package) or `simulated`.
   * `BRIDGE_ALLOWED_ORIGINS` must include the Abacco app URL.
3. In the POS browser open `https://localhost:8443/status` once and trust the per-install certificate.
4. In Abacco: Settings → Devices → "Pair this Bridge". The browser creates the device, gets a one-time pairing code and hands it to the local Bridge, which redeems it with the API and stores the device token (OS-encrypted in the desktop app, file mode 0600 in the CLI). The browser keeps a per-browser Bridge key.
5. Test: print a receipt from a sale, Cash → "Open drawer (no sale)", read a weighed item's scale.
6. Revoke: Settings → Devices → Revoke. The Bridge unpairs itself at its next heartbeat.
