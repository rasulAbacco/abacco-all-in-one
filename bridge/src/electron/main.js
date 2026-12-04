/**
 * Electron shell: tray icon, small status window, starts the Bridge service on login.
 * The pairing (device token) is encrypted with safeStorage (Keychain on macOS, DPAPI on Windows, libsecret on Linux).
 */
import { app, Menu, Tray, nativeImage, safeStorage, shell } from 'electron';
import { join } from 'node:path';
import { readFileSync, existsSync, writeFileSync } from 'node:fs';
import { loadConfig, loadDevices } from '../config.js';
import { createBridge } from '../server.js';
import { createStore } from '../store.js';
import { ensureCertificate } from '../tls.js';

let tray;
const log = (m) => console.log(`[bridge] ${m}`);

if (!app.requestSingleInstanceLock()) app.quit();

app.whenReady().then(async () => {
  const dataDir = app.getPath('userData');
  const settingsFile = join(dataDir, 'settings.json');
  if (!existsSync(settingsFile)) writeFileSync(settingsFile, JSON.stringify({ BRIDGE_API_URL: 'https://api.abacco.app', BRIDGE_ALLOWED_ORIGINS: 'https://app.abacco.app', BRIDGE_RECEIPT_PRINTER: 'console', BRIDGE_SCALE: 'none' }, null, 2));
  const config = loadConfig(JSON.parse(readFileSync(settingsFile, 'utf8')));
  if (!safeStorage.isEncryptionAvailable()) log('OS encryption unavailable: refusing to store a device token');
  const store = createStore(join(dataDir, 'pairing.bin'), {
    protect: (s) => { if (!safeStorage.isEncryptionAvailable()) throw new Error('OS keychain unavailable'); return safeStorage.encryptString(s); },
    unprotect: (b) => safeStorage.decryptString(b),
  });
  const devices = await loadDevices(config, log);
  const bridge = createBridge({ config, store, ...devices, log });
  await bridge.listen({ port: config.port, ...ensureCertificate(dataDir) });
  setInterval(() => bridge.heartbeat().catch((e) => log(`heartbeat failed: ${e.message}`)), 60_000);
  app.setLoginItemSettings({ openAtLogin: true });

  const status = () => {
    const p = store.get('pairing');
    return p ? `Paired: ${p.device.name} · ${p.business.name}` : 'Not paired. In Abacco open Settings › Devices › Pair Bridge.';
  };
  tray = new Tray(nativeImage.createEmpty());
  tray.setToolTip('Abacco Bridge');
  const menu = () => Menu.buildFromTemplate([
    { label: status(), enabled: false },
    { label: `Local address: https://localhost:${config.port}`, enabled: false },
    { type: 'separator' },
    { label: 'Open settings file', click: () => shell.openPath(settingsFile) },
    { label: 'Trust certificate (open status page)', click: () => shell.openExternal(`https://localhost:${config.port}/status`) },
    { label: 'Unpair', click: async () => { await store.set('pairing', null); tray.setContextMenu(menu()); } },
    { type: 'separator' },
    { label: 'Quit', click: () => app.quit() },
  ]);
  tray.setContextMenu(menu());
  setInterval(() => tray.setContextMenu(menu()), 30_000);
});
app.on('window-all-closed', (e) => e.preventDefault());
