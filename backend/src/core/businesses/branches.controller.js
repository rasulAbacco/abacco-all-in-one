import { branchesService } from './branches.service.js';

export const overview = async (req, res) => res.json(await branchesService.overview(req.ctx, req.query));
export const copyCatalog = async (req, res) => res.status(201).json(await branchesService.copyCatalog(req.ctx, req.body));
export const transfer = async (req, res) => res.status(201).json(await branchesService.transfer(req.ctx, req.body));
