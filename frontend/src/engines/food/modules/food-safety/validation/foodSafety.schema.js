import { z } from 'zod';

export const CHECK_KINDS = [
  { value: 'fridge', label: 'Fridge temperature' }, { value: 'freezer', label: 'Freezer temperature' },
  { value: 'hot_holding', label: 'Hot holding' }, { value: 'cooking', label: 'Cooking core temp' },
  { value: 'cooling', label: 'Cooling' }, { value: 'cleaning', label: 'Cleaning / sanitising' },
  { value: 'delivery', label: 'Delivery check' }, { value: 'other', label: 'Other' },
];
export const TEMP_KINDS = ['fridge', 'freezer', 'hot_holding', 'cooking', 'cooling'];

/** Out-of-range readings need a corrective action (the API enforces the same rule). */
export const safetySchema = z.object({
  kind: z.enum(CHECK_KINDS.map((k) => k.value)),
  subject: z.string().trim().min(1, 'What was checked?').max(120),
  reading: z.union([z.literal(''), z.coerce.number().min(-100).max(1000)]),
  result: z.enum(['auto', 'pass', 'fail']),
  correctiveAction: z.string().trim().max(300).optional(),
}).refine((v) => v.result !== 'fail' || (v.correctiveAction && v.correctiveAction.length > 1), { path: ['correctiveAction'], message: 'Record what was done about it.' });

/** Same pass/fail rule as the API, so the form can ask for the corrective action before submitting. */
export const inRange = (ranges, kind, reading) => {
  const r = ranges?.[kind];
  if (!r || reading === '' || reading === undefined || reading === null) return true;
  return Number(reading) >= r[0] && Number(reading) <= r[1];
};
