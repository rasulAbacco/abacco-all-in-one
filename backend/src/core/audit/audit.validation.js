import { z } from 'zod';
import { listQuery } from '../../shared/utils/pagination.js';

export const auditListQuery = listQuery.extend({ entity: z.string().max(40).optional(), userId: z.string().uuid().optional(), action: z.string().max(60).optional() });
