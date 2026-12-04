import { restaurantReportsService as s } from './restaurantReports.service.js';

export const restaurantReportsController = {
  summary: async (req, res) => res.json(await s.summary(req.ctx, req.valid.query)),
  menuEngineering: async (req, res) => res.json(await s.menuEngineering(req.ctx, req.valid.query)),
  foodCost: async (req, res) => res.json(await s.foodCost(req.ctx, req.valid.query)),
};
