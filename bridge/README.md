# Abacco Device Bridge

A small local HTTPS service (Node, optional Electron tray app) that lets the Abacco web POS use store hardware:
ESC/POS receipt and kitchen printers, the cash drawer (kick via the receipt printer) and serial scales.

* Listens on `127.0.0.1:8443` only, with a self-signed certificate generated per install (`src/tls.js`).
* Accepts browser calls only from `BRIDGE_ALLOWED_ORIGINS` and only with the per-pairing `X-Bridge-Key` (stored hashed).
* Pairs with an Abacco business using a one-time code (`POST /api/v1/device/pair`); sends heartbeats; unpairs when Abacco revokes the device.

## Endpoints (local)
`GET /status` · `POST /pair` · `POST /unpair` · `POST /print/receipt` · `POST /print/kitchen` · `POST /drawer/open` · `GET /scale/weight`

## Run
```bash
npm install
cp .env.example .env        # printers, scale, allowed origins, API URL
npm run serve               # headless service (Windows service / systemd)
npm start                   # Electron tray app
npm run dist                # installer (electron-builder; code signing not configured)
npm test && npm run lint    # 9 node:test tests (ESC/POS encoding, scale parsing, server auth/pairing)
```
Printer/scale spec formats and the store install steps: `../docs/runbooks/bridge-install.md`.

## Limits
Tested against a simulated network printer, file printer, console printer and simulated scale, and against the real API (pair, print, heartbeat, revoke). Not tested with physical printers, drawers or scales; installers are unsigned.
