import { z } from 'zod';
import { listQuery } from '../../shared/utils/pagination.js';

export const expenseBody = z.object({
  categoryId: z.string().uuid(), supplierId: z.string().uuid().nullable().optional(), description: z.string().trim().min(2).max(300),
  amountCents: z.number().int().positive().max(1e11), taxCents: z.number().int().min(0).default(0), method: z.enum(['CASH', 'CARD', 'BANK_TRANSFER', 'CHECK', 'UPI', 'OTHER']).default('CASH'),
  spentOn: z.string().date(), recurring: z.enum(['weekly', 'monthly', 'yearly']).nullable().optional(), reference: z.string().max(80).nullable().optional(),
  payFromDrawer: z.boolean().default(false), registerId: z.string().uuid().optional(),
});
export const expenseUpdate = expenseBody.omit({ payFromDrawer: true, registerId: true }).partial();
export const expenseListQuery = listQuery.extend({ from: z.string().date().optional(), to: z.string().date().optional(), categoryId: z.string().uuid().optional(), status: z.enum(['pending', 'approved', 'rejected', 'voided']).optional() });
export const categoryBody = z.object({ name: z.string().trim().min(1).max(60), isActive: z.boolean().default(true) });
export const decisionBody = z.object({ decision: z.enum(['approved', 'rejected']), note: z.string().max(300).optional() });
export const voidBody = z.object({ reason: z.string().trim().min(2).max(200) });
