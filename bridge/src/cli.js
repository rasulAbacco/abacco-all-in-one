#!/usr/bin/env node
/** Headless Bridge for development and kiosk Linux boxes: `npm run serve` (reads .env if present). */
import { homedir } from 'node:os';
import { join } from 'node:path';
import { loadConfig, loadDevices } from './config.js';
import { createBridge } from './server.js';
import { createStore } from './store.js';
import { ensureCertificate } from './tls.js';

try { process.loadEnvFile?.('.env'); } catch { /* optional */ }
const log = (m) => console.log(`[bridge] ${m}`);
const config = loadConfig();
const dataDir = process.env.BRIDGE_DATA_DIR || join(homedir(), '.abacco-bridge');
const store = createStore(join(dataDir, 'pairing.json'));
log('development mode: pairing is stored in a 0600 file, not the OS keychain (use the desktop app in production)');
const devices = await loadDevices(config, log);
const bridge = createBridge({ config, store, ...devices, log });
const tls = process.env.BRIDGE_INSECURE_HTTP === '1' ? {} : ensureCertificate(dataDir);
await bridge.listen({ port: config.port, ...tls });
log(`listening on ${tls.cert ? 'https' : 'http'}://127.0.0.1:${config.port} · API ${config.apiUrl} · origins ${config.allowedOrigins.join(', ')}`);
setInterval(() => bridge.heartbeat().catch((e) => log(`heartbeat failed: ${e.message}`)), 60_000).unref();
