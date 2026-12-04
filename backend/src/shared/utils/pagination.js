import { z } from 'zod';

export const listQuery = z.object({
  limit: z.coerce.number().int().min(1).max(200).default(50),
  cursor: z.string().uuid().optional(),
  q: z.string().trim().max(100).optional(),
  sort: z.string().max(40).optional(),
});

/** Cursor pagination: returns { data, nextCursor }. Ids are UUID v7 (time-ordered). */
export function paginate(rows, limit) {
  const hasMore = rows.length > limit;
  const data = hasMore ? rows.slice(0, limit) : rows;
  return { data, nextCursor: hasMore ? data[data.length - 1].id : null };
}

export const cursorArgs = ({ limit, cursor }) => ({ take: limit + 1, ...(cursor ? { cursor: { id: cursor }, skip: 1 } : {}) });
