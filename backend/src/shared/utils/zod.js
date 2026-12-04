import { z } from 'zod';

/** Query-string boolean. z.coerce.boolean() would turn "false" into true, so only accept explicit values. */
export const queryBool = z.enum(['true', 'false', '1', '0']).transform((v) => v === 'true' || v === '1');
