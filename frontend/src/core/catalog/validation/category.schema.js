import { z } from 'zod';
import { normalizeHex } from '../../../shared/utils/color.js';

export const categorySchema = z.object({
  name: z.string().trim().min(1, 'Name is required').max(80),
  parentId: z.string().optional().default(''),
  color: z.string().trim().refine((v) => v === '' || !!normalizeHex(v), 'Use a colour like #16A34A').default(''),
  imageUrl: z.string().nullable().optional().default(null),
  sortOrder: z.coerce.number().int('Whole number').min(0).max(9999).default(0),
  isActive: z.boolean().default(true),
});

export const toCategoryBody = (v) => ({ name: v.name, parentId: v.parentId || null, color: v.color ? normalizeHex(v.color) : null, imageUrl: v.imageUrl || null, sortOrder: v.sortOrder, isActive: v.isActive });
export const toCategoryForm = (c, nextOrder = 0) => ({ name: c?.name || '', parentId: c?.parentId || '', color: c?.color || '', imageUrl: c?.imageUrl || null, sortOrder: c?.sortOrder ?? nextOrder, isActive: c ? c.isActive : true });
