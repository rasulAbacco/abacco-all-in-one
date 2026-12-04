import { z } from 'zod';

export const TABLE_SHAPES = ['square', 'round', 'rect', 'booth', 'bar'];
export const tableFormSchema = z.object({
  name: z.string().trim().min(1, 'Name the table').max(30),
  capacity: z.coerce.number().int().min(1).max(50),
  shape: z.enum(TABLE_SHAPES),
  areaId: z.string().uuid('Pick an area'),
});
export const areaFormSchema = z.object({ name: z.string().trim().min(1, 'Name the area').max(60) });
export const seatFormSchema = z.object({ guests: z.coerce.number().int().min(1, 'At least 1 guest').max(100) });
