import { kitchenService as s } from './kitchen.service.js';

export const kitchenController = {
  stations: async (req, res) => res.json(await s.stations(req.ctx)),
  createStation: async (req, res) => res.status(201).json(await s.createStation(req.ctx, req.valid.body)),
  updateStation: async (req, res) => res.json(await s.updateStation(req.ctx, req.params.id, req.valid.body)),
  routes: async (req, res) => res.json(await s.routes(req.ctx)),
  saveRoutes: async (req, res) => res.json(await s.saveRoutes(req.ctx, req.valid.body)),
  findTickets: async (req, res) => res.json(await s.findTickets(req.ctx, req.valid.query)),
  board: async (req, res) => res.json(await s.board(req.ctx, req.valid.query)),
  allDay: async (req, res) => res.json(await s.allDay(req.ctx, req.valid.query)),
  expo: async (req, res) => res.json(await s.expo(req.ctx)),
  serveOrder: async (req, res) => res.json(await s.serveOrder(req.ctx, req.params.orderId)),
  setStatus: async (req, res) => res.json(await s.setStatus(req.ctx, req.params.id, req.valid.body)),
  setItemStatus: async (req, res) => res.json(await s.setItemStatus(req.ctx, req.params.id, req.params.itemId, req.valid.body)),
  setPriority: async (req, res) => res.json(await s.setPriority(req.ctx, req.params.id, req.valid.body)),
  remake: async (req, res) => res.status(201).json(await s.remake(req.ctx, req.params.id, req.valid.body)),
  recipes: async (req, res) => res.json(await s.recipes(req.ctx, req.params.id)),
  print: async (req, res) => res.json(await s.print(req.ctx, req.params.id)),
};
