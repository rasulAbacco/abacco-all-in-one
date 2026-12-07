import { kioskService as s } from './kiosk.service.js';

/** HTTP only: public self-order (req.publicClient set by selfOrderAuth) and the back-office QR sheet. */
export const kioskController = {
  session: async (req, res) => res.json(await s.session(req.ctx, req.publicClient)),
  menu: async (req, res) => res.json(await s.menu(req.ctx)),
  placeOrder: async (req, res) => {
    const out = await s.placeOrder(req.ctx, req.publicClient, req.valid.body);
    res.status(out.replay ? 200 : 201).json({ data: out.data });
  },
  orderStatus: async (req, res) => res.json(await s.orderStatus(req.ctx, req.params.orderId, req.get('x-order-token'))),
  startPayment: async (req, res) => res.json(await s.startPayment(req.ctx, req.publicClient, req.params.orderId, req.get('x-order-token'), req.valid.body)),
  paymentStatus: async (req, res) => res.json(await s.paymentStatus(req.ctx, req.publicClient, req.params.orderId, req.get('x-order-token'))),
  cancelPayment: async (req, res) => res.json(await s.cancelPayment(req.ctx, req.publicClient, req.params.orderId, req.get('x-order-token'), req.valid.body)),
  claimUpi: async (req, res) => res.json(await s.claimUpi(req.ctx, req.publicClient, req.params.orderId, req.get('x-order-token'))),
  simulateTap: async (req, res) => res.json(await s.simulateTap(req.ctx, req.publicClient, req.params.orderId, req.get('x-order-token'))),
  tableRequest: async (req, res) => res.json(await s.tableRequest(req.ctx, req.publicClient, req.valid.body)),
  qrCodes: async (req, res) => res.json(await s.qrCodes(req.ctx, req.valid.query)),
  rotateQr: async (req, res) => res.json(await s.rotateQr(req.ctx, req.valid.query)),
};
