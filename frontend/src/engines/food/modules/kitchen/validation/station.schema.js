import { z } from 'zod';

export const STATION_KINDS = ['kitchen', 'bar', 'grill', 'cold', 'dessert', 'barista', 'juice', 'expo'];
export const stationFormSchema = z.object({
  name: z.string().trim().min(1, 'Name the station').max(40),
  kind: z.enum(STATION_KINDS),
  targetMinutes: z.coerce.number().int().min(1).max(240),
  printerKey: z.string().max(40).optional(),
});
