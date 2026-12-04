/** The paired kiosk's device token, kept on this screen only (a kiosk is a dedicated, locked-down device). */
const KEY = 'abacco.kiosk.device';

export const kioskDevice = {
  get() { try { return JSON.parse(localStorage.getItem(KEY) || 'null'); } catch { return null; } },
  save({ deviceToken, device, business }) { localStorage.setItem(KEY, JSON.stringify({ token: deviceToken, device, business })); },
  renew(token) { const cur = kioskDevice.get(); if (cur) localStorage.setItem(KEY, JSON.stringify({ ...cur, token })); },
  clear() { localStorage.removeItem(KEY); },
};
