import { z } from 'zod';
import { queryBool } from '../../shared/utils/zod.js';
import { listQuery } from '../../shared/utils/pagination.js';

export const notificationsQuery = listQuery.extend({ unread: queryBool.optional() });
export const markReadBody = z.object({ ids: z.array(z.string().uuid()).max(200).optional() });
