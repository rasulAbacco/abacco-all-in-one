import { api } from '../../../../../shared/api/client.js';

/** Back office: kiosk settings live in the restaurant settings; kiosks are devices of kind "kiosk"; table QR sheet. */
export const kioskApi = {
  settings: () => api.get('/food/settings').then((r) => r.data),
  saveSettings: (kiosk) => api.put('/food/settings', { kiosk }).then((r) => r.data),
  devices: () => api.get('/devices').then((r) => r.data.filter((d) => d.kind === 'kiosk')),
  addKiosk: (name) => api.post('/devices', { name, kind: 'kiosk' }).then((r) => r.data),
  newPairingCode: (id) => api.post(`/devices/${id}/pairing-code`).then((r) => r.data),
  setReader: (id, stripeReaderId) => api.patch(`/devices/${id}`, { settings: { stripeReaderId } }).then((r) => r.data),
  removeKiosk: (id) => api.patch(`/devices/${id}`, { isActive: false }).then((r) => r.data),
  qrCodes: () => api.get('/food/kiosk/qr-codes', { query: { origin: window.location.origin } }).then((r) => r.data),
  rotateQr: () => api.post(`/food/kiosk/qr-codes/rotate?origin=${encodeURIComponent(window.location.origin)}`).then((r) => r.data),
};
