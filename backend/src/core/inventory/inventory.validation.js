import { z } from 'zod';
import { queryBool } from '../../shared/utils/zod.js';
import { listQuery } from '../../shared/utils/pagination.js';

export const adjustBody = z.object({ productId: z.string().uuid(), quantity: z.number().min(-1e9).max(1e9), mode: z.enum(['delta', 'set', 'waste']).default('delta'), reason: z.string().trim().min(2).max(200), unitCostCents: z.number().int().min(0).optional() });
export const movementsQuery = listQuery.extend({ productId: z.string().uuid().optional(), type: z.string().max(30).optional() });
export const levelsQuery = z.object({ lowOnly: queryBool.optional() });
export const countBody = z.object({ note: z.string().max(300).optional(), lines: z.array(z.object({ productId: z.string().uuid(), countedQty: z.number().min(0) })).min(1).max(2000) });
export const batchesQuery = z.object({ productId: z.string().uuid().optional() });
